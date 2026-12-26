import '../../auth/domain/auth_models.dart';

class CatalogSubjectItem {
  const CatalogSubjectItem({
    required this.id,
    required this.programId,
    required this.name,
    this.description,
    required this.displayOrder,
    required this.program,
    required this.topicCount,
  });

  final String id;
  final String programId;
  final String name;
  final String? description;
  final int displayOrder;
  final ProgramItem program;
  final int topicCount;

  factory CatalogSubjectItem.fromJson(Map<String, dynamic> json) {
    return CatalogSubjectItem(
      id: json['id'] as String? ?? '',
      programId: json['programId'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      program: ProgramItem.fromJson(
        (json['program'] as Map<String, dynamic>?) ?? const {},
      ),
      topicCount: (json['topicCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class CatalogSubjectsResponse {
  const CatalogSubjectsResponse({
    required this.activePrograms,
    required this.subjects,
  });

  final List<ProgramItem> activePrograms;
  final List<CatalogSubjectItem> subjects;

  factory CatalogSubjectsResponse.fromJson(Map<String, dynamic> json) {
    final rawPrograms = (json['activePrograms'] as List<dynamic>?) ?? const [];
    final rawSubjects = (json['subjects'] as List<dynamic>?) ?? const [];

    return CatalogSubjectsResponse(
      activePrograms: rawPrograms
          .whereType<Map<String, dynamic>>()
          .map(ProgramItem.fromJson)
          .toList(growable: false),
      subjects: rawSubjects
          .whereType<Map<String, dynamic>>()
          .map(CatalogSubjectItem.fromJson)
          .toList(growable: false),
    );
  }
}

class CatalogSubjectSummary {
  const CatalogSubjectSummary({
    required this.id,
    required this.programId,
    required this.name,
    this.description,
    required this.program,
  });

  final String id;
  final String programId;
  final String name;
  final String? description;
  final ProgramItem program;

  factory CatalogSubjectSummary.fromJson(Map<String, dynamic> json) {
    return CatalogSubjectSummary(
      id: json['id'] as String? ?? '',
      programId: json['programId'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      program: ProgramItem.fromJson(
        (json['program'] as Map<String, dynamic>?) ?? const {},
      ),
    );
  }
}

class CatalogTopicItem {
  const CatalogTopicItem({
    required this.id,
    required this.subjectId,
    required this.title,
    this.description,
    required this.displayOrder,
    required this.publishedVideoCount,
    required this.publishedPdfCount,
  });

  final String id;
  final String subjectId;
  final String title;
  final String? description;
  final int displayOrder;
  final int publishedVideoCount;
  final int publishedPdfCount;

  factory CatalogTopicItem.fromJson(Map<String, dynamic> json) {
    return CatalogTopicItem(
      id: json['id'] as String? ?? '',
      subjectId: json['subjectId'] as String? ?? '',
      title: json['title'] as String? ?? '',
      description: json['description'] as String?,
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      publishedVideoCount: (json['publishedVideoCount'] as num?)?.toInt() ?? 0,
      publishedPdfCount: (json['publishedPdfCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class CatalogTopicsResponse {
  const CatalogTopicsResponse({
    required this.subject,
    required this.topics,
  });

  final CatalogSubjectSummary subject;
  final List<CatalogTopicItem> topics;

  factory CatalogTopicsResponse.fromJson(Map<String, dynamic> json) {
    final rawTopics = (json['topics'] as List<dynamic>?) ?? const [];
    return CatalogTopicsResponse(
      subject: CatalogSubjectSummary.fromJson(
        (json['subject'] as Map<String, dynamic>?) ?? const {},
      ),
      topics: rawTopics
          .whereType<Map<String, dynamic>>()
          .map(CatalogTopicItem.fromJson)
          .toList(growable: false),
    );
  }
}

class CatalogVideoItem {
  const CatalogVideoItem({
    required this.id,
    required this.topicId,
    required this.title,
    required this.youtubeUrl,
    required this.youtubeVideoId,
    required this.thumbnailUrl,
    required this.displayOrder,
  });

  final String id;
  final String topicId;
  final String title;
  final String youtubeUrl;
  final String youtubeVideoId;
  final String thumbnailUrl;
  final int displayOrder;

  factory CatalogVideoItem.fromJson(Map<String, dynamic> json) {
    final videoId = json['youtubeVideoId'] as String? ?? '';
    return CatalogVideoItem(
      id: json['id'] as String? ?? '',
      topicId: json['topicId'] as String? ?? '',
      title: json['title'] as String? ?? '',
      youtubeUrl: json['youtubeUrl'] as String? ?? '',
      youtubeVideoId: videoId,
      thumbnailUrl: json['thumbnailUrl'] as String? ??
          'https://img.youtube.com/vi/$videoId/hqdefault.jpg',
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
    );
  }
}

class CatalogPdfItem {
  const CatalogPdfItem({
    required this.id,
    required this.topicId,
    required this.title,
    required this.originalFilename,
    required this.fileSizeBytes,
    required this.displayOrder,
    required this.streamPath,
  });

  final String id;
  final String topicId;
  final String title;
  final String originalFilename;
  final int fileSizeBytes;
  final int displayOrder;
  final String streamPath;

  factory CatalogPdfItem.fromJson(Map<String, dynamic> json) {
    final id = json['id'] as String? ?? '';
    return CatalogPdfItem(
      id: id,
      topicId: json['topicId'] as String? ?? '',
      title: json['title'] as String? ?? '',
      originalFilename: json['originalFilename'] as String? ?? 'modul.pdf',
      fileSizeBytes: (json['fileSizeBytes'] as num?)?.toInt() ?? 0,
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      streamPath: json['streamPath'] as String? ?? '/media/pdfs/$id/stream',
    );
  }
}

class CatalogTopicDetail {
  const CatalogTopicDetail({
    required this.id,
    required this.subjectId,
    required this.title,
    this.description,
    required this.subject,
  });

  final String id;
  final String subjectId;
  final String title;
  final String? description;
  final CatalogSubjectSummary subject;

  factory CatalogTopicDetail.fromJson(Map<String, dynamic> json) {
    return CatalogTopicDetail(
      id: json['id'] as String? ?? '',
      subjectId: json['subjectId'] as String? ?? '',
      title: json['title'] as String? ?? '',
      description: json['description'] as String?,
      subject: CatalogSubjectSummary.fromJson(
        (json['subject'] as Map<String, dynamic>?) ?? const {},
      ),
    );
  }
}

class CatalogTopicMaterialsResponse {
  const CatalogTopicMaterialsResponse({
    required this.topic,
    required this.videos,
    required this.pdfModules,
  });

  final CatalogTopicDetail topic;
  final List<CatalogVideoItem> videos;
  final List<CatalogPdfItem> pdfModules;

  factory CatalogTopicMaterialsResponse.fromJson(Map<String, dynamic> json) {
    final rawVideos = (json['videos'] as List<dynamic>?) ?? const [];
    final rawPdfs = (json['pdfModules'] as List<dynamic>?) ?? const [];

    return CatalogTopicMaterialsResponse(
      topic: CatalogTopicDetail.fromJson(
        (json['topic'] as Map<String, dynamic>?) ?? const {},
      ),
      videos: rawVideos
          .whereType<Map<String, dynamic>>()
          .map(CatalogVideoItem.fromJson)
          .toList(growable: false),
      pdfModules: rawPdfs
          .whereType<Map<String, dynamic>>()
          .map(CatalogPdfItem.fromJson)
          .toList(growable: false),
    );
  }
}

class VideoPlayerRouteArgs {
  const VideoPlayerRouteArgs({
    required this.video,
    required this.topicTitle,
    this.siblingVideos = const [],
    this.fromRemediation = false,
  });

  final CatalogVideoItem video;
  final String topicTitle;
  final List<CatalogVideoItem> siblingVideos;
  final bool fromRemediation;
}

class PdfViewerRouteArgs {
  const PdfViewerRouteArgs({
    required this.pdf,
    required this.topicTitle,
    this.fromRemediation = false,
  });

  final CatalogPdfItem pdf;
  final String topicTitle;
  final bool fromRemediation;
}

final RegExp _youtubeIdRegex = RegExp(r'^[A-Za-z0-9_-]{11}$');

bool isValidYoutubeVideoId(String id) => _youtubeIdRegex.hasMatch(id.trim());

String formatPdfFileSize(int bytes) {
  if (bytes < 0) return '0 B';
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
  return '${(bytes / (1024 * 1024)).toStringAsFixed(2)} MB';
}
