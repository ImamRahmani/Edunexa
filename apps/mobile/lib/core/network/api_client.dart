import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/auth/data/auth_storage.dart';
import '../../features/auth/domain/auth_models.dart';
import '../config/app_config.dart';

/// Stream event global untuk forced kick-out (403 ACCOUNT_DEACTIVATED / 401 SESSION_EXPIRED).
final forcedKickOutControllerProvider = Provider<StreamController<ForcedKickOutReason>>((ref) {
  final controller = StreamController<ForcedKickOutReason>.broadcast();
  ref.onDispose(controller.close);
  return controller;
});

Dio createBaseDio() {
  return Dio(
    BaseOptions(
      baseUrl: AppConfig.apiBaseUrl,
      connectTimeout: AppConfig.connectTimeout,
      receiveTimeout: AppConfig.receiveTimeout,
      headers: const {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    ),
  );
}

/// Interceptor autentikasi JWT, auto-refresh single-flight, dan forced kick-out (AC-004).
class AuthDioInterceptor extends QueuedInterceptor {
  AuthDioInterceptor({
    required this.dio,
    required this.refreshDio,
    required this.storage,
    required this.onForcedKickOut,
  });

  final Dio dio;
  final Dio refreshDio;
  final AuthStorage storage;
  final void Function(ForcedKickOutReason reason) onForcedKickOut;

  static const _publicAuthPaths = [
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/programs',
  ];

  bool _isPublicAuthRequest(String path) {
    return _publicAuthPaths.any((segment) => path.endsWith(segment));
  }

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (!_isPublicAuthRequest(options.path)) {
      final token = await storage.getAccessToken();
      if (token != null && token.isNotEmpty) {
        options.headers['Authorization'] = 'Bearer $token';
      }
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final statusCode = err.response?.statusCode;
    final data = err.response?.data;
    final errorCode = data is Map<String, dynamic> ? data['errorCode'] as String? : null;
    final reqOptions = err.requestOptions;

    // AC-004: Forced kick-out instan saat akun dinonaktifkan oleh Admin
    if (statusCode == 403 &&
        errorCode == 'ACCOUNT_DEACTIVATED' &&
        !_isPublicAuthRequest(reqOptions.path)) {
      await storage.clearTokens();
      onForcedKickOut(ForcedKickOutReason.accountDeactivated);
      handler.next(err);
      return;
    }

    final alreadyRetried = reqOptions.extra['_retried'] == true;
    if (statusCode == 401 && !alreadyRetried && !_isPublicAuthRequest(reqOptions.path)) {
      final refreshToken = await storage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        await storage.clearTokens();
        onForcedKickOut(ForcedKickOutReason.sessionExpired);
        handler.next(err);
        return;
      }

      try {
        final refreshRes = await refreshDio.post<Map<String, dynamic>>(
          '/auth/refresh',
          data: {'refreshToken': refreshToken},
        );
        final resData = refreshRes.data;
        final nextAccess = resData?['accessToken'] as String?;
        final nextRefresh = resData?['refreshToken'] as String?;

        if (nextAccess == null || nextRefresh == null) {
          throw Exception('Token baru tidak ditemukan pada respons refresh.');
        }

        await storage.saveTokens(
          accessToken: nextAccess,
          refreshToken: nextRefresh,
        );

        final retryOptions = reqOptions.copyWith(
          headers: {
            ...reqOptions.headers,
            'Authorization': 'Bearer $nextAccess',
          },
          extra: {
            ...reqOptions.extra,
            '_retried': true,
          },
        );
        final retriedResponse = await dio.fetch<dynamic>(retryOptions);
        handler.resolve(retriedResponse);
        return;
      } on DioException catch (refreshErr) {
        final refreshStatus = refreshErr.response?.statusCode;
        final refreshData = refreshErr.response?.data;
        final refreshCode =
            refreshData is Map<String, dynamic> ? refreshData['errorCode'] as String? : null;

        await storage.clearTokens();
        if (refreshStatus == 403 && refreshCode == 'ACCOUNT_DEACTIVATED') {
          onForcedKickOut(ForcedKickOutReason.accountDeactivated);
        } else {
          onForcedKickOut(ForcedKickOutReason.sessionExpired);
        }
        handler.next(refreshErr);
        return;
      } catch (_) {
        await storage.clearTokens();
        onForcedKickOut(ForcedKickOutReason.sessionExpired);
        handler.next(err);
        return;
      }
    }

    handler.next(err);
  }
}

/// Provider Dio terpusat dengan interceptor JWT, auto-refresh, dan forced kick-out.
final dioProvider = Provider<Dio>((ref) {
  final dio = createBaseDio();
  final refreshDio = createBaseDio();
  final storage = ref.watch(authStorageProvider);
  final kickOutController = ref.watch(forcedKickOutControllerProvider);

  dio.interceptors.add(
    AuthDioInterceptor(
      dio: dio,
      refreshDio: refreshDio,
      storage: storage,
      onForcedKickOut: (reason) {
        if (!kickOutController.isClosed) {
          kickOutController.add(reason);
        }
      },
    ),
  );

  return dio;
});
