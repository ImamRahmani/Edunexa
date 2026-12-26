import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../domain/live_class_models.dart';

typedef ExternalZoomLauncher = Future<bool> Function(Uri uri);

final zoomLauncherProvider = Provider<ExternalZoomLauncher>((ref) {
  return (Uri uri) => launchUrl(uri, mode: LaunchMode.externalApplication);
});

abstract class LiveClassRepository {
  Future<StudentLiveClassListResponse> listLiveClasses({String? programId});

  Future<StudentHomeSummary> getHomeSummary();
}

class DioLiveClassRepository implements LiveClassRepository {
  DioLiveClassRepository(this._dio);

  final Dio _dio;

  @override
  Future<StudentLiveClassListResponse> listLiveClasses({String? programId}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/student/live-classes',
        queryParameters:
            programId != null && programId.isNotEmpty ? {'programId': programId} : null,
      );
      return StudentLiveClassListResponse.fromJson(
        response.data ?? const <String, dynamic>{},
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<StudentHomeSummary> getHomeSummary() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/student/home');
      return StudentHomeSummary.fromJson(
        response.data ?? const <String, dynamic>{},
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}

final liveClassRepositoryProvider = Provider<LiveClassRepository>((ref) {
  return DioLiveClassRepository(ref.watch(dioProvider));
});
