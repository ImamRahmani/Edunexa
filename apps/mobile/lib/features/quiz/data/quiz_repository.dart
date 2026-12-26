import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../domain/quiz_models.dart';

abstract class QuizRepository {
  Future<StudentQuizListResponse> listPackages({String? programId});

  Future<StudentQuizDetailResponse> getPackageDetail(String packageId);

  Future<QuizStartResponse> startOrResumeQuiz(String packageId);

  Future<SaveAnswersResponse> saveAnswers({
    required String attemptId,
    required Map<String, String?> answers,
  });

  Future<QuizResultData> submitAttempt(String attemptId);

  Future<QuizAttemptHistoryResponse> getAttemptHistory();

  Future<QuizResultData> getAttemptResult(String attemptId);

  Future<Uint8List> fetchMediaImageBytes(String imagePath);
}

class DioQuizRepository implements QuizRepository {
  DioQuizRepository(this._dio);

  final Dio _dio;
  final Map<String, Uint8List> _imageCache = {};

  @override
  Future<StudentQuizListResponse> listPackages({String? programId}) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/quizzes',
        queryParameters: programId != null && programId.isNotEmpty
            ? {'programId': programId}
            : null,
      );
      return StudentQuizListResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<StudentQuizDetailResponse> getPackageDetail(String packageId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/quizzes/$packageId',
      );
      return StudentQuizDetailResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<QuizStartResponse> startOrResumeQuiz(String packageId) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/student/quizzes/$packageId/start',
      );
      return QuizStartResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<SaveAnswersResponse> saveAnswers({
    required String attemptId,
    required Map<String, String?> answers,
  }) async {
    if (answers.isEmpty) {
      return SaveAnswersResponse(
        attemptId: attemptId,
        savedCount: 0,
        serverTimeWita: '',
      );
    }

    try {
      final Map<String, dynamic> payload;
      if (answers.length == 1) {
        final single = answers.entries.first;
        payload = {
          'questionId': single.key,
          'selectedOption': single.value,
        };
      } else {
        payload = {
          'answers': answers.entries
              .map(
                (entry) => {
                  'questionId': entry.key,
                  'selectedOption': entry.value,
                },
              )
              .toList(growable: false),
        };
      }

      final res = await _dio.put<Map<String, dynamic>>(
        '/student/attempts/$attemptId/answers',
        data: payload,
      );
      return SaveAnswersResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<QuizResultData> submitAttempt(String attemptId) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/student/attempts/$attemptId/submit',
      );
      final data = res.data ?? const {};
      final rawResult = data['result'];
      if (rawResult is Map<String, dynamic>) {
        return QuizResultData.fromJson(rawResult);
      }
      return QuizResultData.fromJson(data);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<QuizAttemptHistoryResponse> getAttemptHistory() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/attempts/history',
      );
      return QuizAttemptHistoryResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<QuizResultData> getAttemptResult(String attemptId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/attempts/$attemptId/result',
      );
      final data = res.data ?? const {};
      final rawResult = data['result'];
      if (rawResult is Map<String, dynamic>) {
        return QuizResultData.fromJson(rawResult);
      }
      return QuizResultData.fromJson(data);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<Uint8List> fetchMediaImageBytes(String imagePath) async {
    final normalizedPath =
        imagePath.startsWith('/') ? imagePath : '/$imagePath';
    final cached = _imageCache[normalizedPath];
    if (cached != null) {
      return cached;
    }

    try {
      final res = await _dio.get<List<int>>(
        normalizedPath,
        options: Options(
          responseType: ResponseType.bytes,
          headers: const {'Accept': 'image/*'},
        ),
      );
      final data = res.data;
      if (data == null || data.isEmpty) {
        throw const ApiException(
          statusCode: 500,
          errorCode: 'EMPTY_IMAGE_STREAM',
          message: 'Gambar tidak dapat dimuat dari server.',
        );
      }
      final bytes = Uint8List.fromList(data);
      // Cache memori ringan maksimal 40 gambar per sesi agar hemat RAM
      if (_imageCache.length >= 40) {
        _imageCache.remove(_imageCache.keys.first);
      }
      _imageCache[normalizedPath] = bytes;
      return bytes;
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}

final quizRepositoryProvider = Provider<QuizRepository>((ref) {
  return DioQuizRepository(ref.watch(dioProvider));
});
