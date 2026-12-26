import '../../auth/domain/auth_models.dart';

enum LiveClassStatus { upcoming, joinable, live, archived }

LiveClassStatus parseLiveClassStatus(String? raw) {
  switch (raw?.toUpperCase()) {
    case 'JOINABLE':
      return LiveClassStatus.joinable;
    case 'LIVE':
      return LiveClassStatus.live;
    case 'ARCHIVED':
      return LiveClassStatus.archived;
    case 'UPCOMING':
    default:
      return LiveClassStatus.upcoming;
  }
}

enum HomeHeroPriority { resumeQuiz, liveClass, defaultHero }

HomeHeroPriority parseHomeHeroPriority(String? raw) {
  switch (raw?.toUpperCase()) {
    case 'RESUME_QUIZ':
      return HomeHeroPriority.resumeQuiz;
    case 'LIVE_CLASS':
      return HomeHeroPriority.liveClass;
    case 'DEFAULT':
    default:
      return HomeHeroPriority.defaultHero;
  }
}

class StudentLiveClassItem {
  const StudentLiveClassItem({
    required this.id,
    required this.programId,
    required this.programName,
    required this.title,
    required this.instructorName,
    required this.dateWita,
    required this.dateDisplayWita,
    required this.startTimeWita,
    required this.endTimeWita,
    required this.timeRangeWita,
    required this.scheduleDisplayWita,
    required this.status,
    required this.statusLabel,
    required this.canJoin,
    this.disabledReason,
    required this.joinOpensAtWita,
    this.zoomUrl,
    this.meetingId,
    this.passcode,
  });

  final String id;
  final String programId;
  final String programName;
  final String title;
  final String instructorName;
  final String dateWita;
  final String dateDisplayWita;
  final String startTimeWita;
  final String endTimeWita;
  final String timeRangeWita;
  final String scheduleDisplayWita;
  final LiveClassStatus status;
  final String statusLabel;
  final bool canJoin;
  final String? disabledReason;
  final String joinOpensAtWita;
  final String? zoomUrl;
  final String? meetingId;
  final String? passcode;

  factory StudentLiveClassItem.fromJson(Map<String, dynamic> json) {
    return StudentLiveClassItem(
      id: (json['id'] as String?) ?? '',
      programId: (json['programId'] as String?) ?? '',
      programName: (json['programName'] as String?) ?? '',
      title: (json['title'] as String?) ?? '',
      instructorName: (json['instructorName'] as String?) ?? '',
      dateWita: (json['dateWita'] as String?) ?? '',
      dateDisplayWita: (json['dateDisplayWita'] as String?) ?? '',
      startTimeWita: (json['startTimeWita'] as String?) ?? '',
      endTimeWita: (json['endTimeWita'] as String?) ?? '',
      timeRangeWita: (json['timeRangeWita'] as String?) ?? '',
      scheduleDisplayWita: (json['scheduleDisplayWita'] as String?) ?? '',
      status: parseLiveClassStatus(json['status'] as String?),
      statusLabel: (json['statusLabel'] as String?) ?? 'Akan Datang',
      canJoin: (json['canJoin'] as bool?) ?? false,
      disabledReason: json['disabledReason'] as String?,
      joinOpensAtWita: (json['joinOpensAtWita'] as String?) ?? '',
      zoomUrl: json['zoomUrl'] as String?,
      meetingId: json['meetingId'] as String?,
      passcode: json['passcode'] as String?,
    );
  }
}

class StudentLiveClassListResponse {
  const StudentLiveClassListResponse({
    required this.serverTimeWita,
    required this.witaDate,
    required this.upcoming,
    required this.archived,
  });

  final String serverTimeWita;
  final String witaDate;
  final List<StudentLiveClassItem> upcoming;
  final List<StudentLiveClassItem> archived;

  factory StudentLiveClassListResponse.fromJson(Map<String, dynamic> json) {
    final upcomingRaw = (json['upcoming'] as List<dynamic>?) ?? const [];
    final archivedRaw = (json['archived'] as List<dynamic>?) ?? const [];
    return StudentLiveClassListResponse(
      serverTimeWita: (json['serverTimeWita'] as String?) ?? '',
      witaDate: (json['witaDate'] as String?) ?? '',
      upcoming: upcomingRaw
          .whereType<Map<String, dynamic>>()
          .map(StudentLiveClassItem.fromJson)
          .toList(),
      archived: archivedRaw
          .whereType<Map<String, dynamic>>()
          .map(StudentLiveClassItem.fromJson)
          .toList(),
    );
  }
}

class HomeInProgressAttempt {
  const HomeInProgressAttempt({
    required this.attemptId,
    required this.packageId,
    required this.packageTitle,
    required this.programId,
    required this.programName,
    required this.questionCount,
    required this.answeredCount,
    this.durationMinutes,
    this.remainingSeconds,
  });

  final String attemptId;
  final String packageId;
  final String packageTitle;
  final String programId;
  final String programName;
  final int questionCount;
  final int answeredCount;
  final int? durationMinutes;
  final int? remainingSeconds;

  factory HomeInProgressAttempt.fromJson(Map<String, dynamic> json) {
    return HomeInProgressAttempt(
      attemptId: (json['attemptId'] as String?) ?? '',
      packageId: (json['packageId'] as String?) ?? '',
      packageTitle: (json['packageTitle'] as String?) ?? '',
      programId: (json['programId'] as String?) ?? '',
      programName: (json['programName'] as String?) ?? '',
      questionCount: (json['questionCount'] as num?)?.toInt() ?? 0,
      answeredCount: (json['answeredCount'] as num?)?.toInt() ?? 0,
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
      remainingSeconds: (json['remainingSeconds'] as num?)?.toInt(),
    );
  }
}

class HomeQuizPackageCard {
  const HomeQuizPackageCard({
    required this.id,
    required this.programId,
    required this.programName,
    required this.title,
    required this.questionCount,
    this.durationMinutes,
    required this.dailyQuotaLimit,
    required this.usedQuotaToday,
    required this.remainingQuotaToday,
    required this.quotaResetLabel,
    required this.hasInProgressAttempt,
    this.inProgressAttemptId,
  });

  final String id;
  final String programId;
  final String programName;
  final String title;
  final int questionCount;
  final int? durationMinutes;
  final int dailyQuotaLimit;
  final int usedQuotaToday;
  final int remainingQuotaToday;
  final String quotaResetLabel;
  final bool hasInProgressAttempt;
  final String? inProgressAttemptId;

  factory HomeQuizPackageCard.fromJson(Map<String, dynamic> json) {
    return HomeQuizPackageCard(
      id: (json['id'] as String?) ?? '',
      programId: (json['programId'] as String?) ?? '',
      programName: (json['programName'] as String?) ?? '',
      title: (json['title'] as String?) ?? '',
      questionCount: (json['questionCount'] as num?)?.toInt() ?? 0,
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
      dailyQuotaLimit: (json['dailyQuotaLimit'] as num?)?.toInt() ?? 3,
      usedQuotaToday: (json['usedQuotaToday'] as num?)?.toInt() ?? 0,
      remainingQuotaToday: (json['remainingQuotaToday'] as num?)?.toInt() ?? 3,
      quotaResetLabel: (json['quotaResetLabel'] as String?) ?? 'Reset pukul 00:00 WITA',
      hasInProgressAttempt: (json['hasInProgressAttempt'] as bool?) ?? false,
      inProgressAttemptId: json['inProgressAttemptId'] as String?,
    );
  }
}

class StudentHomeSummary {
  const StudentHomeSummary({
    required this.serverTimeWita,
    required this.witaDate,
    required this.studentName,
    required this.activePrograms,
    required this.heroPriority,
    this.inProgressAttempt,
    this.activeLiveClass,
    this.nearestLiveClass,
    required this.latestQuizPackages,
    this.autoSubmittedCount = 0,
  });

  final String serverTimeWita;
  final String witaDate;
  final String studentName;
  final List<ProgramItem> activePrograms;
  final HomeHeroPriority heroPriority;
  final HomeInProgressAttempt? inProgressAttempt;
  final StudentLiveClassItem? activeLiveClass;
  final StudentLiveClassItem? nearestLiveClass;
  final List<HomeQuizPackageCard> latestQuizPackages;
  final int autoSubmittedCount;

  factory StudentHomeSummary.fromJson(Map<String, dynamic> json) {
    final studentMap = json['student'] as Map<String, dynamic>?;
    final programsRaw = (json['activePrograms'] as List<dynamic>?) ?? const [];
    final packagesRaw = (json['latestQuizPackages'] as List<dynamic>?) ?? const [];

    return StudentHomeSummary(
      serverTimeWita: (json['serverTimeWita'] as String?) ?? '',
      witaDate: (json['witaDate'] as String?) ?? '',
      studentName: (studentMap?['fullName'] as String?) ?? '',
      activePrograms: programsRaw
          .whereType<Map<String, dynamic>>()
          .map(ProgramItem.fromJson)
          .toList(),
      heroPriority: parseHomeHeroPriority(json['heroPriority'] as String?),
      inProgressAttempt: json['inProgressAttempt'] is Map<String, dynamic>
          ? HomeInProgressAttempt.fromJson(
              json['inProgressAttempt'] as Map<String, dynamic>,
            )
          : null,
      activeLiveClass: json['activeLiveClass'] is Map<String, dynamic>
          ? StudentLiveClassItem.fromJson(
              json['activeLiveClass'] as Map<String, dynamic>,
            )
          : null,
      nearestLiveClass: json['nearestLiveClass'] is Map<String, dynamic>
          ? StudentLiveClassItem.fromJson(
              json['nearestLiveClass'] as Map<String, dynamic>,
            )
          : null,
      latestQuizPackages: packagesRaw
          .whereType<Map<String, dynamic>>()
          .map(HomeQuizPackageCard.fromJson)
          .toList(),
      autoSubmittedCount: (json['autoSubmittedCount'] as num?)?.toInt() ?? 0,
    );
  }
}
