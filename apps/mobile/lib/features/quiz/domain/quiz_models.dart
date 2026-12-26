import '../../auth/domain/auth_models.dart';

class QuizOptionItem {
  const QuizOptionItem({
    required this.label,
    required this.text,
  });

  final String label;
  final String text;

  factory QuizOptionItem.fromJson(Map<String, dynamic> json) {
    return QuizOptionItem(
      label: (json['label'] as String? ?? '').trim().toUpperCase(),
      text: json['text'] as String? ?? '',
    );
  }
}

class QuizQuotaInfo {
  const QuizQuotaInfo({
    required this.dailyQuotaLimit,
    required this.usedQuotaToday,
    required this.remainingQuotaToday,
    required this.witaDate,
    required this.quotaResetLabel,
  });

  final int dailyQuotaLimit;
  final int usedQuotaToday;
  final int remainingQuotaToday;
  final String witaDate;
  final String quotaResetLabel;

  factory QuizQuotaInfo.fromJson(Map<String, dynamic> json) {
    return QuizQuotaInfo(
      dailyQuotaLimit: (json['dailyQuotaLimit'] as num?)?.toInt() ?? 3,
      usedQuotaToday: (json['usedQuotaToday'] as num?)?.toInt() ?? 0,
      remainingQuotaToday: (json['remainingQuotaToday'] as num?)?.toInt() ?? 0,
      witaDate: json['witaDate'] as String? ?? '',
      quotaResetLabel: json['quotaResetLabel'] as String? ?? '00:00 WITA',
    );
  }
}

class StudentQuizListItem {
  const StudentQuizListItem({
    required this.id,
    required this.title,
    this.description,
    required this.program,
    required this.questionCount,
    this.durationMinutes,
    required this.dailyQuotaLimit,
    required this.usedQuotaToday,
    required this.remainingQuotaToday,
    required this.quotaResetLabel,
    required this.hasInProgress,
    this.inProgressAttemptId,
    required this.inProgressAnsweredCount,
    this.inProgressExpiresAt,
    required this.canStart,
  });

  final String id;
  final String title;
  final String? description;
  final ProgramItem program;
  final int questionCount;
  final int? durationMinutes;
  final int dailyQuotaLimit;
  final int usedQuotaToday;
  final int remainingQuotaToday;
  final String quotaResetLabel;
  final bool hasInProgress;
  final String? inProgressAttemptId;
  final int inProgressAnsweredCount;
  final DateTime? inProgressExpiresAt;
  final bool canStart;

  factory StudentQuizListItem.fromJson(Map<String, dynamic> json) {
    return StudentQuizListItem(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      description: json['description'] as String?,
      program: ProgramItem.fromJson(
        (json['program'] as Map<String, dynamic>?) ?? const {},
      ),
      questionCount: (json['questionCount'] as num?)?.toInt() ?? 0,
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
      dailyQuotaLimit: (json['dailyQuotaLimit'] as num?)?.toInt() ?? 3,
      usedQuotaToday: (json['usedQuotaToday'] as num?)?.toInt() ?? 0,
      remainingQuotaToday: (json['remainingQuotaToday'] as num?)?.toInt() ?? 0,
      quotaResetLabel: json['quotaResetLabel'] as String? ?? '00:00 WITA',
      hasInProgress: json['hasInProgress'] as bool? ?? false,
      inProgressAttemptId: json['inProgressAttemptId'] as String?,
      inProgressAnsweredCount:
          (json['inProgressAnsweredCount'] as num?)?.toInt() ?? 0,
      inProgressExpiresAt: _parseDateTime(json['inProgressExpiresAt']),
      canStart: json['canStart'] as bool? ?? false,
    );
  }
}

class StudentQuizListResponse {
  const StudentQuizListResponse({
    required this.serverTimeWita,
    required this.witaDate,
    required this.quizzes,
  });

  final String serverTimeWita;
  final String witaDate;
  final List<StudentQuizListItem> quizzes;

  factory StudentQuizListResponse.fromJson(Map<String, dynamic> json) {
    final rawQuizzes = (json['quizzes'] as List<dynamic>?) ?? const [];
    return StudentQuizListResponse(
      serverTimeWita: json['serverTimeWita'] as String? ?? '',
      witaDate: json['witaDate'] as String? ?? '',
      quizzes: rawQuizzes
          .whereType<Map<String, dynamic>>()
          .map(StudentQuizListItem.fromJson)
          .toList(growable: false),
    );
  }
}

class QuizTopicBreakdownItem {
  const QuizTopicBreakdownItem({
    required this.topicId,
    required this.topicTitle,
    required this.questionCount,
  });

  final String topicId;
  final String topicTitle;
  final int questionCount;

  factory QuizTopicBreakdownItem.fromJson(Map<String, dynamic> json) {
    return QuizTopicBreakdownItem(
      topicId: json['topicId'] as String? ?? '',
      topicTitle: json['topicTitle'] as String? ?? '',
      questionCount: (json['questionCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class StudentQuizDetailInfo {
  const StudentQuizDetailInfo({
    required this.id,
    required this.title,
    this.description,
    required this.program,
    required this.questionCount,
    this.durationMinutes,
    required this.topics,
  });

  final String id;
  final String title;
  final String? description;
  final ProgramItem program;
  final int questionCount;
  final int? durationMinutes;
  final List<QuizTopicBreakdownItem> topics;

  factory StudentQuizDetailInfo.fromJson(Map<String, dynamic> json) {
    final rawTopics = (json['topics'] as List<dynamic>?) ?? const [];
    return StudentQuizDetailInfo(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      description: json['description'] as String?,
      program: ProgramItem.fromJson(
        (json['program'] as Map<String, dynamic>?) ?? const {},
      ),
      questionCount: (json['questionCount'] as num?)?.toInt() ?? 0,
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
      topics: rawTopics
          .whereType<Map<String, dynamic>>()
          .map(QuizTopicBreakdownItem.fromJson)
          .toList(growable: false),
    );
  }
}

class InProgressAttemptSummary {
  const InProgressAttemptSummary({
    required this.attemptId,
    required this.startedAt,
    this.expiresAt,
    this.remainingSeconds,
    required this.answeredCount,
  });

  final String attemptId;
  final DateTime? startedAt;
  final DateTime? expiresAt;
  final int? remainingSeconds;
  final int answeredCount;

  factory InProgressAttemptSummary.fromJson(Map<String, dynamic> json) {
    return InProgressAttemptSummary(
      attemptId: json['attemptId'] as String? ?? '',
      startedAt: _parseDateTime(json['startedAt']),
      expiresAt: _parseDateTime(json['expiresAt']),
      remainingSeconds: (json['remainingSeconds'] as num?)?.toInt(),
      answeredCount: (json['answeredCount'] as num?)?.toInt() ?? 0,
    );
  }
}

enum QuizCtaState { start, resume, quotaExceeded }

class StudentQuizDetailResponse {
  const StudentQuizDetailResponse({
    required this.serverTimeWita,
    required this.quiz,
    required this.quota,
    this.inProgressAttempt,
    this.autoSubmittedAttemptId,
    required this.canStart,
    required this.ctaState,
  });

  final String serverTimeWita;
  final StudentQuizDetailInfo quiz;
  final QuizQuotaInfo quota;
  final InProgressAttemptSummary? inProgressAttempt;
  final String? autoSubmittedAttemptId;
  final bool canStart;
  final QuizCtaState ctaState;

  factory StudentQuizDetailResponse.fromJson(Map<String, dynamic> json) {
    final rawCta = (json['ctaState'] as String? ?? 'START').toUpperCase();
    final ctaState = switch (rawCta) {
      'RESUME' => QuizCtaState.resume,
      'QUOTA_EXCEEDED' => QuizCtaState.quotaExceeded,
      _ => QuizCtaState.start,
    };

    return StudentQuizDetailResponse(
      serverTimeWita: json['serverTimeWita'] as String? ?? '',
      quiz: StudentQuizDetailInfo.fromJson(
        (json['quiz'] as Map<String, dynamic>?) ?? const {},
      ),
      quota: QuizQuotaInfo.fromJson(
        (json['quota'] as Map<String, dynamic>?) ?? const {},
      ),
      inProgressAttempt: json['inProgressAttempt'] is Map<String, dynamic>
          ? InProgressAttemptSummary.fromJson(
              json['inProgressAttempt'] as Map<String, dynamic>,
            )
          : null,
      autoSubmittedAttemptId: json['autoSubmittedAttemptId'] as String?,
      canStart: json['canStart'] as bool? ?? false,
      ctaState: ctaState,
    );
  }
}

class QuizTakingAttemptInfo {
  const QuizTakingAttemptInfo({
    required this.id,
    required this.packageId,
    required this.packageTitle,
    required this.programName,
    this.durationMinutes,
    this.startedAt,
    this.expiresAt,
    this.remainingSeconds,
    required this.serverTimeWita,
  });

  final String id;
  final String packageId;
  final String packageTitle;
  final String programName;
  final int? durationMinutes;
  final DateTime? startedAt;
  final DateTime? expiresAt;
  final int? remainingSeconds;
  final String serverTimeWita;

  factory QuizTakingAttemptInfo.fromJson(Map<String, dynamic> json) {
    return QuizTakingAttemptInfo(
      id: json['id'] as String? ?? '',
      packageId: json['packageId'] as String? ?? '',
      packageTitle: json['packageTitle'] as String? ?? '',
      programName: json['programName'] as String? ?? '',
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
      startedAt: _parseDateTime(json['startedAt']),
      expiresAt: _parseDateTime(json['expiresAt']),
      remainingSeconds: (json['remainingSeconds'] as num?)?.toInt(),
      serverTimeWita: json['serverTimeWita'] as String? ?? '',
    );
  }
}

class QuizTakingQuestion {
  const QuizTakingQuestion({
    required this.number,
    required this.questionId,
    required this.topicId,
    required this.topicTitle,
    this.passageText,
    required this.questionText,
    this.questionImagePath,
    required this.options,
  });

  final int number;
  final String questionId;
  final String topicId;
  final String topicTitle;
  final String? passageText;
  final String questionText;
  final String? questionImagePath;
  final List<QuizOptionItem> options;

  factory QuizTakingQuestion.fromJson(Map<String, dynamic> json) {
    final rawOptions = (json['options'] as List<dynamic>?) ?? const [];
    return QuizTakingQuestion(
      number: (json['number'] as num?)?.toInt() ?? 0,
      questionId: json['questionId'] as String? ?? '',
      topicId: json['topicId'] as String? ?? '',
      topicTitle: json['topicTitle'] as String? ?? '',
      passageText: json['passageText'] as String?,
      questionText: json['questionText'] as String? ?? '',
      questionImagePath: json['questionImagePath'] as String?,
      options: rawOptions
          .whereType<Map<String, dynamic>>()
          .map(QuizOptionItem.fromJson)
          .toList(growable: false),
    );
  }
}

class QuizStartResponse {
  const QuizStartResponse({
    required this.status,
    required this.resumed,
    required this.autoSubmitted,
    this.attemptId,
    this.attempt,
    this.questions = const [],
    this.savedAnswers = const {},
    this.result,
  });

  final String status; // IN_PROGRESS | AUTO_SUBMITTED
  final bool resumed;
  final bool autoSubmitted;
  final String? attemptId;
  final QuizTakingAttemptInfo? attempt;
  final List<QuizTakingQuestion> questions;
  final Map<String, String?> savedAnswers;
  final QuizResultData? result;

  bool get isAutoSubmitted => status == 'AUTO_SUBMITTED' || autoSubmitted;

  factory QuizStartResponse.fromJson(Map<String, dynamic> json) {
    final rawQuestions = (json['questions'] as List<dynamic>?) ?? const [];
    final rawSaved = json['savedAnswers'] as Map<String, dynamic>?;
    final savedAnswers = <String, String?>{};
    if (rawSaved != null) {
      for (final entry in rawSaved.entries) {
        savedAnswers[entry.key] = entry.value is String
            ? (entry.value as String).trim().toUpperCase()
            : null;
      }
    }

    return QuizStartResponse(
      status: (json['status'] as String? ?? 'IN_PROGRESS').toUpperCase(),
      resumed: json['resumed'] as bool? ?? false,
      autoSubmitted: json['autoSubmitted'] as bool? ?? false,
      attemptId: json['attemptId'] as String?,
      attempt: json['attempt'] is Map<String, dynamic>
          ? QuizTakingAttemptInfo.fromJson(
              json['attempt'] as Map<String, dynamic>,
            )
          : null,
      questions: rawQuestions
          .whereType<Map<String, dynamic>>()
          .map(QuizTakingQuestion.fromJson)
          .toList(growable: false),
      savedAnswers: savedAnswers,
      result: json['result'] is Map<String, dynamic>
          ? QuizResultData.fromJson(json['result'] as Map<String, dynamic>)
          : null,
    );
  }
}

class SaveAnswersResponse {
  const SaveAnswersResponse({
    required this.attemptId,
    required this.savedCount,
    required this.serverTimeWita,
    this.remainingSeconds,
  });

  final String attemptId;
  final int savedCount;
  final String serverTimeWita;
  final int? remainingSeconds;

  factory SaveAnswersResponse.fromJson(Map<String, dynamic> json) {
    return SaveAnswersResponse(
      attemptId: json['attemptId'] as String? ?? '',
      savedCount: (json['savedCount'] as num?)?.toInt() ?? 0,
      serverTimeWita: json['serverTimeWita'] as String? ?? '',
      remainingSeconds: (json['remainingSeconds'] as num?)?.toInt(),
    );
  }
}

class QuizAttemptHistoryItem {
  const QuizAttemptHistoryItem({
    required this.attemptId,
    required this.packageId,
    required this.packageTitle,
    required this.programId,
    required this.programName,
    this.submittedAt,
    required this.submittedAtWita,
    required this.witaDate,
    required this.totalScore,
    required this.autoSubmitted,
    required this.hasWeakTopics,
    required this.statusLabel,
    required this.packageAvailable,
  });

  final String attemptId;
  final String packageId;
  final String packageTitle;
  final String programId;
  final String programName;
  final DateTime? submittedAt;
  final String submittedAtWita;
  final String witaDate;
  final int totalScore;
  final bool autoSubmitted;
  final bool hasWeakTopics;
  final String statusLabel;
  final bool packageAvailable;

  factory QuizAttemptHistoryItem.fromJson(Map<String, dynamic> json) {
    return QuizAttemptHistoryItem(
      attemptId: json['attemptId'] as String? ?? '',
      packageId: json['packageId'] as String? ?? '',
      packageTitle: json['packageTitle'] as String? ?? '',
      programId: json['programId'] as String? ?? '',
      programName: json['programName'] as String? ?? '',
      submittedAt: _parseDateTime(json['submittedAt']),
      submittedAtWita: json['submittedAtWita'] as String? ?? '',
      witaDate: json['witaDate'] as String? ?? '',
      totalScore: (json['totalScore'] as num?)?.toInt() ?? 0,
      autoSubmitted: json['autoSubmitted'] as bool? ?? false,
      hasWeakTopics: json['hasWeakTopics'] as bool? ?? false,
      statusLabel: json['statusLabel'] as String? ?? 'Lulus',
      packageAvailable: json['packageAvailable'] as bool? ?? false,
    );
  }
}

class QuizAttemptHistoryResponse {
  const QuizAttemptHistoryResponse({
    required this.serverTimeWita,
    required this.history,
  });

  final String serverTimeWita;
  final List<QuizAttemptHistoryItem> history;

  factory QuizAttemptHistoryResponse.fromJson(Map<String, dynamic> json) {
    final rawHistory = (json['history'] as List<dynamic>?) ?? const [];
    return QuizAttemptHistoryResponse(
      serverTimeWita: json['serverTimeWita'] as String? ?? '',
      history: rawHistory
          .whereType<Map<String, dynamic>>()
          .map(QuizAttemptHistoryItem.fromJson)
          .toList(growable: false),
    );
  }
}

class QuizResultSummary {
  const QuizResultSummary({
    required this.totalQuestions,
    required this.correctCount,
    required this.wrongCount,
    required this.unansweredCount,
    required this.totalScore,
  });

  final int totalQuestions;
  final int correctCount;
  final int wrongCount;
  final int unansweredCount;
  final int totalScore;

  factory QuizResultSummary.fromJson(Map<String, dynamic> json) {
    return QuizResultSummary(
      totalQuestions: (json['totalQuestions'] as num?)?.toInt() ?? 0,
      correctCount: (json['correctCount'] as num?)?.toInt() ?? 0,
      wrongCount: (json['wrongCount'] as num?)?.toInt() ?? 0,
      unansweredCount: (json['unansweredCount'] as num?)?.toInt() ?? 0,
      totalScore: (json['totalScore'] as num?)?.toInt() ?? 0,
    );
  }
}

class QuizTopicScoreItem {
  const QuizTopicScoreItem({
    required this.topicId,
    required this.topicTitle,
    required this.subjectName,
    required this.correctCount,
    required this.totalCount,
    required this.score,
    required this.isWeak,
    required this.statusLabel,
  });

  final String topicId;
  final String topicTitle;
  final String subjectName;
  final int correctCount;
  final int totalCount;
  final int score;
  final bool isWeak;
  final String statusLabel;

  factory QuizTopicScoreItem.fromJson(Map<String, dynamic> json) {
    final score = (json['score'] as num?)?.toInt() ?? 0;
    final isWeak = json['isWeak'] as bool? ?? score < 60;
    return QuizTopicScoreItem(
      topicId: json['topicId'] as String? ?? '',
      topicTitle: json['topicTitle'] as String? ?? '',
      subjectName: json['subjectName'] as String? ?? '',
      correctCount: (json['correctCount'] as num?)?.toInt() ?? 0,
      totalCount: (json['totalCount'] as num?)?.toInt() ?? 0,
      score: score,
      isWeak: isWeak,
      statusLabel: json['statusLabel'] as String? ?? (isWeak ? 'Lemah' : 'Lulus'),
    );
  }
}

class RemediationVideoItem {
  const RemediationVideoItem({
    required this.id,
    required this.title,
    required this.youtubeUrl,
    required this.youtubeVideoId,
    required this.displayOrder,
  });

  final String id;
  final String title;
  final String youtubeUrl;
  final String youtubeVideoId;
  final int displayOrder;

  factory RemediationVideoItem.fromJson(Map<String, dynamic> json) {
    return RemediationVideoItem(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      youtubeUrl: json['youtubeUrl'] as String? ?? '',
      youtubeVideoId: json['youtubeVideoId'] as String? ?? '',
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
    );
  }
}

class RemediationPdfItem {
  const RemediationPdfItem({
    required this.id,
    required this.title,
    required this.originalFilename,
    required this.fileSizeBytes,
    required this.streamPath,
    required this.displayOrder,
  });

  final String id;
  final String title;
  final String originalFilename;
  final int fileSizeBytes;
  final String streamPath;
  final int displayOrder;

  factory RemediationPdfItem.fromJson(Map<String, dynamic> json) {
    final id = json['id'] as String? ?? '';
    return RemediationPdfItem(
      id: id,
      title: json['title'] as String? ?? '',
      originalFilename: json['originalFilename'] as String? ?? 'modul.pdf',
      fileSizeBytes: (json['fileSizeBytes'] as num?)?.toInt() ?? 0,
      streamPath: json['streamPath'] as String? ?? '/media/pdfs/$id/stream',
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
    );
  }
}

class RemediationTopicBlock {
  const RemediationTopicBlock({
    required this.topicId,
    required this.topicTitle,
    required this.subjectName,
    required this.score,
    required this.correctCount,
    required this.totalCount,
    required this.hasVideos,
    this.fallbackMessage,
    required this.videos,
    required this.pdfModules,
  });

  final String topicId;
  final String topicTitle;
  final String subjectName;
  final int score;
  final int correctCount;
  final int totalCount;
  final bool hasVideos;
  final String? fallbackMessage;
  final List<RemediationVideoItem> videos;
  final List<RemediationPdfItem> pdfModules;

  factory RemediationTopicBlock.fromJson(Map<String, dynamic> json) {
    final rawVideos = (json['videos'] as List<dynamic>?) ?? const [];
    final rawPdfs = (json['pdfModules'] as List<dynamic>?) ?? const [];
    return RemediationTopicBlock(
      topicId: json['topicId'] as String? ?? '',
      topicTitle: json['topicTitle'] as String? ?? '',
      subjectName: json['subjectName'] as String? ?? '',
      score: (json['score'] as num?)?.toInt() ?? 0,
      correctCount: (json['correctCount'] as num?)?.toInt() ?? 0,
      totalCount: (json['totalCount'] as num?)?.toInt() ?? 0,
      hasVideos: json['hasVideos'] as bool? ?? false,
      fallbackMessage: json['fallbackMessage'] as String?,
      videos: rawVideos
          .whereType<Map<String, dynamic>>()
          .map(RemediationVideoItem.fromJson)
          .toList(growable: false),
      pdfModules: rawPdfs
          .whereType<Map<String, dynamic>>()
          .map(RemediationPdfItem.fromJson)
          .toList(growable: false),
    );
  }
}

class QuizReviewItem {
  const QuizReviewItem({
    required this.number,
    required this.questionId,
    required this.topicId,
    required this.topicTitle,
    this.passageText,
    required this.questionText,
    this.questionImagePath,
    required this.options,
    this.selectedOption,
    required this.correctOption,
    required this.isCorrect,
    required this.isUnanswered,
    required this.explanationText,
    this.explanationImagePath,
  });

  final int number;
  final String questionId;
  final String topicId;
  final String topicTitle;
  final String? passageText;
  final String questionText;
  final String? questionImagePath;
  final List<QuizOptionItem> options;
  final String? selectedOption;
  final String correctOption;
  final bool isCorrect;
  final bool isUnanswered;
  final String explanationText;
  final String? explanationImagePath;

  factory QuizReviewItem.fromJson(Map<String, dynamic> json) {
    final rawOptions = (json['options'] as List<dynamic>?) ?? const [];
    final rawSelected = json['selectedOption'] as String?;
    return QuizReviewItem(
      number: (json['number'] as num?)?.toInt() ?? 0,
      questionId: json['questionId'] as String? ?? '',
      topicId: json['topicId'] as String? ?? '',
      topicTitle: json['topicTitle'] as String? ?? '',
      passageText: json['passageText'] as String?,
      questionText: json['questionText'] as String? ?? '',
      questionImagePath: json['questionImagePath'] as String?,
      options: rawOptions
          .whereType<Map<String, dynamic>>()
          .map(QuizOptionItem.fromJson)
          .toList(growable: false),
      selectedOption: rawSelected?.trim().toUpperCase(),
      correctOption: (json['correctOption'] as String? ?? '').trim().toUpperCase(),
      isCorrect: json['isCorrect'] as bool? ?? false,
      isUnanswered: json['isUnanswered'] as bool? ?? (rawSelected == null),
      explanationText: json['explanationText'] as String? ?? '',
      explanationImagePath: json['explanationImagePath'] as String?,
    );
  }
}

class QuizResultData {
  const QuizResultData({
    required this.attemptId,
    required this.packageId,
    required this.packageTitle,
    required this.programId,
    required this.programName,
    this.startedAt,
    this.submittedAt,
    required this.submittedAtWita,
    required this.witaDate,
    required this.serverTimeWita,
    required this.autoSubmitted,
    this.autoSubmittedBanner,
    required this.summary,
    required this.topicScores,
    required this.allTopicsPassed,
    this.appreciationMessage,
    required this.remediation,
    required this.reviewItems,
    required this.quota,
    required this.canRetry,
    this.retryBlockedReason,
  });

  final String attemptId;
  final String packageId;
  final String packageTitle;
  final String programId;
  final String programName;
  final DateTime? startedAt;
  final DateTime? submittedAt;
  final String submittedAtWita;
  final String witaDate;
  final String serverTimeWita;
  final bool autoSubmitted;
  final String? autoSubmittedBanner;
  final QuizResultSummary summary;
  final List<QuizTopicScoreItem> topicScores;
  final bool allTopicsPassed;
  final String? appreciationMessage;
  final List<RemediationTopicBlock> remediation;
  final List<QuizReviewItem> reviewItems;
  final QuizQuotaInfo quota;
  final bool canRetry;
  final String? retryBlockedReason;

  factory QuizResultData.fromJson(Map<String, dynamic> json) {
    final rawTopicScores = (json['topicScores'] as List<dynamic>?) ?? const [];
    final rawRemediation = (json['remediation'] as List<dynamic>?) ?? const [];
    final rawReviewItems = (json['reviewItems'] as List<dynamic>?) ?? const [];

    return QuizResultData(
      attemptId: json['attemptId'] as String? ?? '',
      packageId: json['packageId'] as String? ?? '',
      packageTitle: json['packageTitle'] as String? ?? '',
      programId: json['programId'] as String? ?? '',
      programName: json['programName'] as String? ?? '',
      startedAt: _parseDateTime(json['startedAt']),
      submittedAt: _parseDateTime(json['submittedAt']),
      submittedAtWita: json['submittedAtWita'] as String? ?? '',
      witaDate: json['witaDate'] as String? ?? '',
      serverTimeWita: json['serverTimeWita'] as String? ?? '',
      autoSubmitted: json['autoSubmitted'] as bool? ?? false,
      autoSubmittedBanner: json['autoSubmittedBanner'] as String?,
      summary: QuizResultSummary.fromJson(
        (json['summary'] as Map<String, dynamic>?) ?? const {},
      ),
      topicScores: rawTopicScores
          .whereType<Map<String, dynamic>>()
          .map(QuizTopicScoreItem.fromJson)
          .toList(growable: false),
      allTopicsPassed: json['allTopicsPassed'] as bool? ?? false,
      appreciationMessage: json['appreciationMessage'] as String?,
      remediation: rawRemediation
          .whereType<Map<String, dynamic>>()
          .map(RemediationTopicBlock.fromJson)
          .toList(growable: false),
      reviewItems: rawReviewItems
          .whereType<Map<String, dynamic>>()
          .map(QuizReviewItem.fromJson)
          .toList(growable: false),
      quota: QuizQuotaInfo.fromJson(
        (json['quota'] as Map<String, dynamic>?) ?? const {},
      ),
      canRetry: json['canRetry'] as bool? ?? false,
      retryBlockedReason: json['retryBlockedReason'] as String?,
    );
  }
}

class QuizTakingRouteArgs {
  const QuizTakingRouteArgs({
    required this.packageId,
    this.initialSession,
  });

  final String packageId;
  final QuizStartResponse? initialSession;
}

class QuizResultRouteArgs {
  const QuizResultRouteArgs({
    required this.attemptId,
    this.initialResult,
  });

  final String attemptId;
  final QuizResultData? initialResult;
}

class QuizReviewRouteArgs {
  const QuizReviewRouteArgs({
    required this.attemptId,
    this.initialResult,
    this.initialQuestionIndex = 0,
  });

  final String attemptId;
  final QuizResultData? initialResult;
  final int initialQuestionIndex;
}

DateTime? _parseDateTime(dynamic raw) {
  if (raw is String && raw.isNotEmpty) {
    return DateTime.tryParse(raw);
  }
  return null;
}

String formatDurationLabel(int? durationMinutes) {
  if (durationMinutes == null || durationMinutes <= 0) {
    return 'Tanpa timer';
  }
  return '$durationMinutes menit';
}

String formatCountdown(int totalSeconds) {
  final safe = totalSeconds < 0 ? 0 : totalSeconds;
  final hours = safe ~/ 3600;
  final minutes = (safe % 3600) ~/ 60;
  final seconds = safe % 60;
  final mm = minutes.toString().padLeft(2, '0');
  final ss = seconds.toString().padLeft(2, '0');
  if (hours > 0) {
    final hh = hours.toString().padLeft(2, '0');
    return '$hh:$mm:$ss';
  }
  return '$mm:$ss';
}
