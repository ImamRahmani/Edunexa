import 'package:dio/dio.dart';
import 'package:edunexa_mobile/core/network/api_exception.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ApiException.fromDioException', () {
    test('mem-parsing respons error standar backend { errorCode, message, fieldErrors }', () {
      final requestOptions = RequestOptions(path: '/auth/register');
      final dioErr = DioException(
        requestOptions: requestOptions,
        type: DioExceptionType.badResponse,
        response: Response<dynamic>(
          requestOptions: requestOptions,
          statusCode: 400,
          data: {
            'errorCode': 'VALIDATION_ERROR',
            'message': 'Data yang dikirim tidak valid.',
            'fieldErrors': {'email': 'Format email tidak valid.'},
          },
        ),
      );

      final parsed = ApiException.fromDioException(dioErr);
      expect(parsed.statusCode, 400);
      expect(parsed.errorCode, 'VALIDATION_ERROR');
      expect(parsed.message, 'Data yang dikirim tidak valid.');
      expect(parsed.fieldErrors['email'], 'Format email tidak valid.');
    });

    test('mengembalikan pesan Bahasa Indonesia untuk error koneksi jaringan', () {
      final dioErr = DioException(
        requestOptions: RequestOptions(path: '/health'),
        type: DioExceptionType.connectionError,
      );

      final parsed = ApiException.fromDioException(dioErr);
      expect(parsed.errorCode, 'NETWORK_ERROR');
      expect(parsed.message, contains('Tidak dapat terhubung ke server'));
    });
  });
}
