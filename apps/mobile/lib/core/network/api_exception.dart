import 'package:dio/dio.dart';

/// Standar exception API selaras dengan kontrak backend `{ errorCode, message, fieldErrors }`.
class ApiException implements Exception {
  const ApiException({
    required this.statusCode,
    required this.errorCode,
    required this.message,
    this.fieldErrors = const {},
  });

  final int statusCode;
  final String errorCode;
  final String message;
  final Map<String, String> fieldErrors;

  factory ApiException.fromDioException(DioException error) {
    final statusCode = error.response?.statusCode ?? 0;
    final data = error.response?.data;

    if (data is Map<String, dynamic>) {
      final rawCode = data['errorCode'];
      final rawMessage = data['message'];
      final rawFields = data['fieldErrors'];

      final errorCode = rawCode is String && rawCode.trim().isNotEmpty
          ? rawCode
          : (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'HTTP_ERROR');

      final message = rawMessage is String && rawMessage.trim().isNotEmpty
          ? rawMessage
          : 'Permintaan tidak dapat diproses. Silakan coba lagi.';

      final fieldErrors = <String, String>{};
      if (rawFields is Map) {
        rawFields.forEach((key, value) {
          if (key != null && value != null) {
            fieldErrors[key.toString()] = value.toString();
          }
        });
      }

      return ApiException(
        statusCode: statusCode,
        errorCode: errorCode,
        message: message,
        fieldErrors: fieldErrors,
      );
    }

    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout) {
      return const ApiException(
        statusCode: 0,
        errorCode: 'REQUEST_TIMEOUT',
        message: 'Waktu koneksi habis. Periksa jaringan Anda lalu coba lagi.',
      );
    }

    if (error.type == DioExceptionType.connectionError) {
      return const ApiException(
        statusCode: 0,
        errorCode: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
      );
    }

    return const ApiException(
      statusCode: 0,
      errorCode: 'UNKNOWN_ERROR',
      message: 'Terjadi kesalahan tak terduga. Silakan coba beberapa saat lagi.',
    );
  }

  @override
  String toString() => 'ApiException($statusCode, $errorCode): $message';
}
