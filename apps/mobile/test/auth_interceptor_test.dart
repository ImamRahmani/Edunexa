import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:edunexa_mobile/core/network/api_client.dart';
import 'package:edunexa_mobile/features/auth/data/auth_storage.dart';
import 'package:edunexa_mobile/features/auth/domain/auth_models.dart';
import 'package:flutter_test/flutter_test.dart';

class _TestAuthStorage implements AuthStorage {
  String? accessToken;
  String? refreshToken;
  String? adminWa;

  @override
  Future<void> clearTokens() async {
    accessToken = null;
    refreshToken = null;
  }

  @override
  Future<String?> getAccessToken() async => accessToken;

  @override
  Future<String?> getAdminWhatsappNumber() async => adminWa;

  @override
  Future<String?> getRefreshToken() async => refreshToken;

  @override
  Future<void> saveAdminWhatsappNumber(String number) async {
    adminWa = number;
  }

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }
}

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.handler);

  final ResponseBody Function(RequestOptions options) handler;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody _jsonBody(Map<String, dynamic> data, int statusCode) {
  return ResponseBody.fromString(
    jsonEncode(data),
    statusCode,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  test('AuthDioInterceptor langsung memicu forced kick-out pada 403 ACCOUNT_DEACTIVATED', () async {
    final storage = _TestAuthStorage()
      ..accessToken = 'old-access'
      ..refreshToken = 'old-refresh';
    final kickOutEvents = <ForcedKickOutReason>[];

    final dio = Dio(BaseOptions(baseUrl: 'http://test.local/api/v1'));
    final refreshDio = Dio(BaseOptions(baseUrl: 'http://test.local/api/v1'));

    dio.httpClientAdapter = _StubAdapter((options) {
      expect(options.headers['Authorization'], 'Bearer old-access');
      return _jsonBody(
        {
          'errorCode': 'ACCOUNT_DEACTIVATED',
          'message': 'Akun dinonaktifkan.',
          'fieldErrors': <String, String>{},
        },
        403,
      );
    });

    dio.interceptors.add(
      AuthDioInterceptor(
        dio: dio,
        refreshDio: refreshDio,
        storage: storage,
        onForcedKickOut: kickOutEvents.add,
      ),
    );

    await expectLater(dio.get<dynamic>('/auth/me'), throwsA(isA<DioException>()));
    expect(storage.accessToken, isNull);
    expect(storage.refreshToken, isNull);
    expect(kickOutEvents, [ForcedKickOutReason.accountDeactivated]);
  });

  test('AuthDioInterceptor melakukan auto-refresh pada 401 dan mengulang request otomatis', () async {
    final storage = _TestAuthStorage()
      ..accessToken = 'expired-access'
      ..refreshToken = 'valid-refresh';
    final kickOutEvents = <ForcedKickOutReason>[];

    final dio = Dio(BaseOptions(baseUrl: 'http://test.local/api/v1'));
    final refreshDio = Dio(BaseOptions(baseUrl: 'http://test.local/api/v1'));

    dio.httpClientAdapter = _StubAdapter((options) {
      if (options.headers['Authorization'] == 'Bearer expired-access') {
        return _jsonBody({'errorCode': 'SESSION_EXPIRED', 'message': 'Expired'}, 401);
      }
      if (options.headers['Authorization'] == 'Bearer fresh-access') {
        return _jsonBody({'ok': true}, 200);
      }
      return _jsonBody({'errorCode': 'UNAUTHORIZED'}, 401);
    });

    refreshDio.httpClientAdapter = _StubAdapter((options) {
      expect(options.path, '/auth/refresh');
      return _jsonBody(
        {'accessToken': 'fresh-access', 'refreshToken': 'fresh-refresh'},
        200,
      );
    });

    dio.interceptors.add(
      AuthDioInterceptor(
        dio: dio,
        refreshDio: refreshDio,
        storage: storage,
        onForcedKickOut: kickOutEvents.add,
      ),
    );

    final res = await dio.get<Map<String, dynamic>>('/auth/me');
    expect(res.statusCode, 200);
    expect(res.data?['ok'], true);
    expect(storage.accessToken, 'fresh-access');
    expect(storage.refreshToken, 'fresh-refresh');
    expect(kickOutEvents, isEmpty);
  });
}
