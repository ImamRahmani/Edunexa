import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../domain/catalog_models.dart';

abstract class CatalogRepository {
  Future<CatalogSubjectsResponse> getSubjects({String? programId});
  Future<CatalogTopicsResponse> getTopicsBySubject(String subjectId);
  Future<CatalogTopicMaterialsResponse> getTopicMaterials(String topicId);
  Future<Uint8List> fetchPdfBytes(String pdfId, {bool download = false});
}

class DioCatalogRepository implements CatalogRepository {
  DioCatalogRepository(this._dio);

  final Dio _dio;

  @override
  Future<CatalogSubjectsResponse> getSubjects({String? programId}) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/catalog/subjects',
        queryParameters:
            programId != null && programId.isNotEmpty ? {'programId': programId} : null,
      );
      return CatalogSubjectsResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<CatalogTopicsResponse> getTopicsBySubject(String subjectId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/catalog/topics/$subjectId',
      );
      return CatalogTopicsResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<CatalogTopicMaterialsResponse> getTopicMaterials(String topicId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/student/catalog/topics/$topicId/materials',
      );
      return CatalogTopicMaterialsResponse.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<Uint8List> fetchPdfBytes(String pdfId, {bool download = false}) async {
    try {
      final res = await _dio.get<List<int>>(
        '/media/pdfs/$pdfId/stream',
        queryParameters: download ? {'download': 'true'} : null,
        options: Options(
          responseType: ResponseType.bytes,
          headers: const {'Accept': 'application/pdf'},
        ),
      );
      final data = res.data;
      if (data == null || data.isEmpty) {
        throw const ApiException(
          statusCode: 500,
          errorCode: 'EMPTY_PDF_STREAM',
          message: 'Berkas PDF tidak dapat dimuat dari server.',
        );
      }
      return Uint8List.fromList(data);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}

final catalogRepositoryProvider = Provider<CatalogRepository>((ref) {
  return DioCatalogRepository(ref.watch(dioProvider));
});
