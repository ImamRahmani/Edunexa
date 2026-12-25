import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../domain/auth_models.dart';

abstract class AuthRepository {
  Future<List<ProgramItem>> getPublicPrograms();
  Future<AuthRegisterResult> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String requestedProgramId,
  });
  Future<AuthLoginResult> login({
    required String email,
    required String password,
  });
  Future<AuthMeResult> getMe();
  Future<void> logout();
}

class DioAuthRepository implements AuthRepository {
  DioAuthRepository(this._dio);

  final Dio _dio;

  @override
  Future<List<ProgramItem>> getPublicPrograms() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/auth/programs');
      final items = res.data?['items'];
      if (items is List) {
        return items
            .whereType<Map<String, dynamic>>()
            .map(ProgramItem.fromJson)
            .toList();
      }
      return const [];
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<AuthRegisterResult> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String requestedProgramId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/register',
        data: {
          'fullName': fullName.trim(),
          'email': email.trim().toLowerCase(),
          'phone': phone.trim(),
          'password': password,
          'requestedProgramId': requestedProgramId,
        },
      );
      return AuthRegisterResult.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<AuthLoginResult> login({
    required String email,
    required String password,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/login',
        data: {
          'email': email.trim().toLowerCase(),
          'password': password,
        },
      );
      return AuthLoginResult.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<AuthMeResult> getMe() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/auth/me');
      return AuthMeResult.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<void> logout() async {
    try {
      await _dio.post<void>('/auth/logout');
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final dio = ref.watch(dioProvider);
  return DioAuthRepository(dio);
});
