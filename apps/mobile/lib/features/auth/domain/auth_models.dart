class ProgramItem {
  const ProgramItem({
    required this.id,
    required this.slug,
    required this.name,
    this.description,
    required this.displayOrder,
  });

  final String id;
  final String slug;
  final String name;
  final String? description;
  final int displayOrder;

  factory ProgramItem.fromJson(Map<String, dynamic> json) {
    return ProgramItem(
      id: json['id'] as String? ?? '',
      slug: json['slug'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'slug': slug,
    'name': name,
    'description': description,
    'displayOrder': displayOrder,
  };
}

class StudentUser {
  const StudentUser({
    required this.id,
    required this.fullName,
    required this.email,
    this.phone,
    required this.role,
    required this.status,
    this.requestedProgram,
    this.activePrograms = const [],
    this.rejectionReason,
  });

  final String id;
  final String fullName;
  final String email;
  final String? phone;
  final String role;
  final String status;
  final ProgramItem? requestedProgram;
  final List<ProgramItem> activePrograms;
  final String? rejectionReason;

  factory StudentUser.fromJson(Map<String, dynamic> json) {
    final reqProg = json['requestedProgram'];
    final activeRaw = json['activePrograms'];

    return StudentUser(
      id: json['id'] as String? ?? '',
      fullName: json['fullName'] as String? ?? '',
      email: json['email'] as String? ?? '',
      phone: json['phone'] as String?,
      role: json['role'] as String? ?? 'STUDENT',
      status: json['status'] as String? ?? 'PENDING',
      requestedProgram: reqProg is Map<String, dynamic>
          ? ProgramItem.fromJson(reqProg)
          : null,
      activePrograms: activeRaw is List
          ? activeRaw
                .whereType<Map<String, dynamic>>()
                .map(ProgramItem.fromJson)
                .toList()
          : const [],
      rejectionReason: json['rejectionReason'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'fullName': fullName,
    'email': email,
    'phone': phone,
    'role': role,
    'status': status,
    'requestedProgram': requestedProgram?.toJson(),
    'activePrograms': activePrograms.map((p) => p.toJson()).toList(),
    'rejectionReason': rejectionReason,
  };

  StudentUser copyWith({
    String? status,
    String? rejectionReason,
  }) {
    return StudentUser(
      id: id,
      fullName: fullName,
      email: email,
      phone: phone,
      role: role,
      status: status ?? this.status,
      requestedProgram: requestedProgram,
      activePrograms: activePrograms,
      rejectionReason: rejectionReason ?? this.rejectionReason,
    );
  }
}

class AuthLoginResult {
  const AuthLoginResult({
    required this.accountBlocked,
    this.accessToken,
    this.refreshToken,
    required this.user,
    required this.adminWhatsappNumber,
  });

  final bool accountBlocked;
  final String? accessToken;
  final String? refreshToken;
  final StudentUser user;
  final String adminWhatsappNumber;

  factory AuthLoginResult.fromJson(Map<String, dynamic> json) {
    return AuthLoginResult(
      accountBlocked: json['accountBlocked'] as bool? ?? false,
      accessToken: json['accessToken'] as String?,
      refreshToken: json['refreshToken'] as String?,
      user: StudentUser.fromJson(json['user'] as Map<String, dynamic>),
      adminWhatsappNumber: json['adminWhatsappNumber'] as String? ?? '',
    );
  }
}

class AuthRegisterResult {
  const AuthRegisterResult({
    required this.message,
    required this.user,
    required this.adminWhatsappNumber,
  });

  final String message;
  final StudentUser user;
  final String adminWhatsappNumber;

  factory AuthRegisterResult.fromJson(Map<String, dynamic> json) {
    return AuthRegisterResult(
      message: json['message'] as String? ?? '',
      user: StudentUser.fromJson(json['user'] as Map<String, dynamic>),
      adminWhatsappNumber: json['adminWhatsappNumber'] as String? ?? '',
    );
  }
}

class AuthMeResult {
  const AuthMeResult({
    required this.user,
    required this.adminWhatsappNumber,
  });

  final StudentUser user;
  final String adminWhatsappNumber;

  factory AuthMeResult.fromJson(Map<String, dynamic> json) {
    return AuthMeResult(
      user: StudentUser.fromJson(json['user'] as Map<String, dynamic>),
      adminWhatsappNumber: json['adminWhatsappNumber'] as String? ?? '',
    );
  }
}

enum AuthStatus {
  initializing,
  unauthenticated,
  blocked,
  authenticated,
}

enum ForcedKickOutReason {
  accountDeactivated,
  sessionExpired,
}

class AuthState {
  const AuthState({
    required this.status,
    this.user,
    this.adminWhatsappNumber = '',
    this.noticeMessage,
  });

  final AuthStatus status;
  final StudentUser? user;
  final String adminWhatsappNumber;
  final String? noticeMessage;

  const AuthState.initializing()
      : status = AuthStatus.initializing,
        user = null,
        adminWhatsappNumber = '',
        noticeMessage = null;

  const AuthState.unauthenticated({this.noticeMessage})
      : status = AuthStatus.unauthenticated,
        user = null,
        adminWhatsappNumber = '';

  const AuthState.blocked({
    required StudentUser this.user,
    required this.adminWhatsappNumber,
  })  : status = AuthStatus.blocked,
        noticeMessage = null;

  const AuthState.authenticated({
    required StudentUser this.user,
    required this.adminWhatsappNumber,
  })  : status = AuthStatus.authenticated,
        noticeMessage = null;
}
