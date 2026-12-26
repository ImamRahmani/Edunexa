import 'package:edunexa_mobile/features/auth/data/auth_repository.dart';
import 'package:edunexa_mobile/features/auth/data/auth_storage.dart';
import 'package:edunexa_mobile/features/auth/domain/auth_models.dart';
import 'package:edunexa_mobile/features/live_class/data/live_class_repository.dart';
import 'package:edunexa_mobile/features/live_class/domain/live_class_models.dart';
import 'package:edunexa_mobile/features/live_class/presentation/live_class_list_screen.dart';
import 'package:edunexa_mobile/features/quiz/data/quiz_repository.dart';
import 'package:edunexa_mobile/features/quiz/domain/quiz_models.dart';
import 'package:edunexa_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _MemStorage implements AuthStorage {
  String? _access = 'access-token';
  String? _refresh = 'refresh-token';

  @override
  Future<void> clearTokens() async {
    _access = null;
    _refresh = null;
  }

  @override
  Future<String?> getAccessToken() async => _access;

  @override
  Future<String?> getAdminWhatsappNumber() async => '6281234567890';

  @override
  Future<String?> getRefreshToken() async => _refresh;

  @override
  Future<void> saveAdminWhatsappNumber(String number) async {}

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    _access = accessToken;
    _refresh = refreshToken;
  }
}

class _ActiveStudentAuthRepo implements AuthRepository {
  static const progEn = ProgramItem(
    id: 'prog-en',
    slug: 'bahasa-inggris',
    name: 'Bahasa Inggris',
    displayOrder: 4,
  );
  static const progIelts = ProgramItem(
    id: 'prog-ielts',
    slug: 'ielts',
    name: 'IELTS',
    displayOrder: 5,
  );

  @override
  Future<AuthMeResult> getMe() async => const AuthMeResult(
        adminWhatsappNumber: '6281234567890',
        user: StudentUser(
          id: 'st-m5',
          fullName: 'Nadia Putri',
          email: 'nadia@example.com',
          phone: '081234567890',
          role: 'STUDENT',
          status: 'ACTIVE',
          activePrograms: [progEn, progIelts],
        ),
      );

  @override
  Future<List<ProgramItem>> getPublicPrograms() async =>
      const [progEn, progIelts];

  @override
  Future<AuthLoginResult> login({
    required String email,
    required String password,
  }) =>
      throw UnimplementedError();

  @override
  Future<void> logout() async {}

  @override
  Future<AuthRegisterResult> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String requestedProgramId,
  }) =>
      throw UnimplementedError();
}

class _FakeLiveClassRepo implements LiveClassRepository {
  _FakeLiveClassRepo({
    required this.homeSummary,
    required this.liveClassList,
  });

  StudentHomeSummary homeSummary;
  StudentLiveClassListResponse liveClassList;

  @override
  Future<StudentHomeSummary> getHomeSummary() async => homeSummary;

  @override
  Future<StudentLiveClassListResponse> listLiveClasses({
    String? programId,
  }) async {
    if (programId == null || programId.isEmpty) {
      return liveClassList;
    }
    return StudentLiveClassListResponse(
      serverTimeWita: liveClassList.serverTimeWita,
      witaDate: liveClassList.witaDate,
      upcoming: liveClassList.upcoming
          .where((item) => item.programId == programId)
          .toList(),
      archived: liveClassList.archived
          .where((item) => item.programId == programId)
          .toList(),
    );
  }
}

class _StubQuizRepo implements QuizRepository {
  @override
  Future<QuizAttemptHistoryResponse> getAttemptHistory() async {
    return const QuizAttemptHistoryResponse(
      serverTimeWita: '2026-12-26T18:50:00.000+08:00',
      history: [
        QuizAttemptHistoryItem(
          attemptId: 'att-hist-1',
          packageId: 'pkg-1',
          packageTitle: 'English Grammar #1',
          programId: 'prog-en',
          programName: 'Bahasa Inggris',
          submittedAtWita: '26 Des 2026, 17:00 WITA',
          witaDate: '2026-12-26',
          totalScore: 80,
          autoSubmitted: false,
          hasWeakTopics: false,
          statusLabel: 'Lulus',
          packageAvailable: true,
        ),
      ],
    );
  }

  @override
  Future<QuizResultData> getAttemptResult(String attemptId) =>
      throw UnimplementedError();

  @override
  Future<Uint8List> fetchMediaImageBytes(String imagePath) =>
      throw UnimplementedError();

  @override
  Future<StudentQuizDetailResponse> getPackageDetail(String packageId) =>
      throw UnimplementedError();

  @override
  Future<StudentQuizListResponse> listPackages({String? programId}) async {
    return const StudentQuizListResponse(
      serverTimeWita: '2026-12-26T18:50:00.000+08:00',
      witaDate: '2026-12-26',
      quizzes: [],
    );
  }

  @override
  Future<SaveAnswersResponse> saveAnswers({
    required String attemptId,
    required Map<String, String?> answers,
  }) =>
      throw UnimplementedError();

  @override
  Future<QuizStartResponse> startOrResumeQuiz(String packageId) =>
      throw UnimplementedError();

  @override
  Future<QuizResultData> submitAttempt(String attemptId) =>
      throw UnimplementedError();
}

const _joinableItem = StudentLiveClassItem(
  id: 'lc-join',
  programId: 'prog-en',
  programName: 'Bahasa Inggris',
  title: 'Speaking Practice Live',
  instructorName: 'Kak Rina',
  dateWita: '2026-12-26',
  dateDisplayWita: '26 Des 2026',
  startTimeWita: '19:00',
  endTimeWita: '20:00',
  timeRangeWita: '19:00–20:00 WITA',
  scheduleDisplayWita: '26 Des 2026, 19:00–20:00 WITA',
  status: LiveClassStatus.joinable,
  statusLabel: 'Dibuka',
  canJoin: true,
  joinOpensAtWita: '26 Des 2026, 18:45 WITA',
  zoomUrl: 'https://us02web.zoom.us/j/11122233344',
  meetingId: '111 2223 3344',
  passcode: 'SPEAK26',
);

const _upcomingItem = StudentLiveClassItem(
  id: 'lc-up',
  programId: 'prog-ielts',
  programName: 'IELTS',
  title: 'IELTS Writing Task 2',
  instructorName: 'Kak Arman',
  dateWita: '2026-12-27',
  dateDisplayWita: '27 Des 2026',
  startTimeWita: '20:00',
  endTimeWita: '21:30',
  timeRangeWita: '20:00–21:30 WITA',
  scheduleDisplayWita: '27 Des 2026, 20:00–21:30 WITA',
  status: LiveClassStatus.upcoming,
  statusLabel: 'Akan Datang',
  canJoin: false,
  disabledReason: 'Dibuka 15 menit sebelum mulai',
  joinOpensAtWita: '27 Des 2026, 19:45 WITA',
  zoomUrl: null,
  meetingId: '999 8887 7766',
  passcode: 'IELTS99',
);

const _archivedItem = StudentLiveClassItem(
  id: 'lc-arc',
  programId: 'prog-en',
  programName: 'Bahasa Inggris',
  title: 'Grammar Past Tense Review',
  instructorName: 'Kak Rina',
  dateWita: '2026-12-25',
  dateDisplayWita: '25 Des 2026',
  startTimeWita: '16:00',
  endTimeWita: '17:00',
  timeRangeWita: '16:00–17:00 WITA',
  scheduleDisplayWita: '25 Des 2026, 16:00–17:00 WITA',
  status: LiveClassStatus.archived,
  statusLabel: 'Selesai',
  canJoin: false,
  joinOpensAtWita: '25 Des 2026, 15:45 WITA',
  zoomUrl: null,
);

const _fourLatestPackages = [
  HomeQuizPackageCard(
    id: 'pkg-1',
    programId: 'prog-en',
    programName: 'Bahasa Inggris',
    title: 'English Grammar #1',
    questionCount: 10,
    durationMinutes: 15,
    dailyQuotaLimit: 3,
    usedQuotaToday: 1,
    remainingQuotaToday: 2,
    quotaResetLabel: 'Reset pukul 00:00 WITA',
    hasInProgressAttempt: true,
    inProgressAttemptId: 'att-1',
  ),
  HomeQuizPackageCard(
    id: 'pkg-2',
    programId: 'prog-ielts',
    programName: 'IELTS',
    title: 'IELTS Reading #2',
    questionCount: 15,
    durationMinutes: null,
    dailyQuotaLimit: 3,
    usedQuotaToday: 0,
    remainingQuotaToday: 3,
    quotaResetLabel: 'Reset pukul 00:00 WITA',
    hasInProgressAttempt: false,
  ),
  HomeQuizPackageCard(
    id: 'pkg-3',
    programId: 'prog-en',
    programName: 'Bahasa Inggris',
    title: 'Vocabulary Drill #3',
    questionCount: 12,
    durationMinutes: 10,
    dailyQuotaLimit: 3,
    usedQuotaToday: 3,
    remainingQuotaToday: 0,
    quotaResetLabel: 'Reset pukul 00:00 WITA',
    hasInProgressAttempt: false,
  ),
  HomeQuizPackageCard(
    id: 'pkg-4',
    programId: 'prog-ielts',
    programName: 'IELTS',
    title: 'Listening Comprehension #4',
    questionCount: 8,
    durationMinutes: 12,
    dailyQuotaLimit: 3,
    usedQuotaToday: 0,
    remainingQuotaToday: 3,
    quotaResetLabel: 'Reset pukul 00:00 WITA',
    hasInProgressAttempt: false,
  ),
];

void main() {
  testWidgets(
    'MOB-15 (360x800): menampilkan WITA, Salin Meeting ID & Passcode, tombol H-15 mnt aktif vs nonaktif, dan tab Selesai/Arsip (AC-018, AC-019)',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      String? copiedText;
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (call) async {
          if (call.method == 'Clipboard.setData') {
            final args = call.arguments as Map<dynamic, dynamic>;
            copiedText = args['text'] as String?;
          }
          return null;
        },
      );
      addTearDown(() {
        tester.binding.defaultBinaryMessenger
            .setMockMethodCallHandler(SystemChannels.platform, null);
      });

      final launchedUris = <Uri>[];
      final fakeRepo = _FakeLiveClassRepo(
        homeSummary: const StudentHomeSummary(
          serverTimeWita: '2026-12-26T18:50:00.000+08:00',
          witaDate: '2026-12-26',
          studentName: 'Nadia Putri',
          activePrograms: [
            _ActiveStudentAuthRepo.progEn,
            _ActiveStudentAuthRepo.progIelts,
          ],
          heroPriority: HomeHeroPriority.defaultHero,
          latestQuizPackages: [],
        ),
        liveClassList: const StudentLiveClassListResponse(
          serverTimeWita: '2026-12-26T18:50:00.000+08:00',
          witaDate: '2026-12-26',
          upcoming: [_joinableItem, _upcomingItem],
          archived: [_archivedItem],
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_MemStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            liveClassRepositoryProvider.overrideWithValue(fakeRepo),
            zoomLauncherProvider.overrideWithValue((uri) async {
              launchedUris.add(uri);
              return true;
            }),
          ],
          child: const MaterialApp(
            home: LiveClassListScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Verifikasi kartu JOINABLE: WITA, Meeting ID, Passcode, Salin, dan Gabung Zoom aktif (>= 48dp)
      expect(find.text('Speaking Practice Live'), findsOneWidget);
      expect(find.text('19:00–20:00 WITA'), findsOneWidget);
      expect(find.text('111 2223 3344'), findsOneWidget);
      expect(find.text('SPEAK26'), findsOneWidget);

      final copyMeetingBtn = find.byKey(const Key('copy_meeting_id_lc-join'));
      expect(tester.getSize(copyMeetingBtn).height, greaterThanOrEqualTo(48));
      await tester.tap(copyMeetingBtn);
      await tester.pumpAndSettle();
      expect(copiedText, '111 2223 3344');
      expect(find.text('Meeting ID berhasil disalin.'), findsOneWidget);

      final joinActiveBtn = find.byKey(const Key('join_zoom_btn_lc-join'));
      expect(tester.getSize(joinActiveBtn).height, greaterThanOrEqualTo(48));
      await tester.tap(joinActiveBtn);
      await tester.pumpAndSettle();
      expect(launchedUris, hasLength(1));
      expect(launchedUris.first.toString(), 'https://us02web.zoom.us/j/11122233344');

      // Gulir ke kartu UPCOMING (sebelum H-15 mnt) -> tombol disabled + teks keterangan
      await tester.scrollUntilVisible(
        find.text('IELTS Writing Task 2'),
        250,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      final joinDisabledBtn = tester.widget<ElevatedButton>(
        find.byKey(const Key('join_zoom_btn_lc-up')),
      );
      expect(joinDisabledBtn.onPressed, isNull);
      expect(find.text('Dibuka 15 menit sebelum mulai'), findsOneWidget);

      // Pindah ke Tab Selesai / Arsip -> jadwal arsip tampil TANPA tombol Gabung Zoom
      await tester.tap(find.text('Selesai / Arsip'));
      await tester.pumpAndSettle();

      expect(find.text('Grammar Past Tense Review'), findsOneWidget);
      expect(find.text('16:00–17:00 WITA'), findsOneWidget);
      expect(find.text('Gabung Zoom'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-04 (360x800): Hero Banner Prioritas 1 (Lanjutkan Latihan), Grid 2 Kolom maks 4 Paket tanpa rating bintang, dan Live Class Terdekat',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final fakeRepo = _FakeLiveClassRepo(
        homeSummary: const StudentHomeSummary(
          serverTimeWita: '2026-12-26T18:50:00.000+08:00',
          witaDate: '2026-12-26',
          studentName: 'Nadia Putri',
          activePrograms: [
            _ActiveStudentAuthRepo.progEn,
            _ActiveStudentAuthRepo.progIelts,
          ],
          heroPriority: HomeHeroPriority.resumeQuiz,
          inProgressAttempt: HomeInProgressAttempt(
            attemptId: 'att-1',
            packageId: 'pkg-1',
            packageTitle: 'English Grammar #1',
            programId: 'prog-en',
            programName: 'Bahasa Inggris',
            questionCount: 10,
            answeredCount: 4,
            durationMinutes: 15,
            remainingSeconds: 600,
          ),
          activeLiveClass: _joinableItem,
          nearestLiveClass: _joinableItem,
          latestQuizPackages: _fourLatestPackages,
        ),
        liveClassList: const StudentLiveClassListResponse(
          serverTimeWita: '2026-12-26T18:50:00.000+08:00',
          witaDate: '2026-12-26',
          upcoming: [_joinableItem],
          archived: [],
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_MemStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            liveClassRepositoryProvider.overrideWithValue(fakeRepo),
            quizRepositoryProvider.overrideWithValue(_StubQuizRepo()),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Guardrails: tanpa lonceng, tanpa search bar global, tanpa rating bintang
      expect(find.byIcon(Icons.notifications_none), findsNothing);
      expect(find.byIcon(Icons.notifications), findsNothing);
      expect(find.byIcon(Icons.star), findsNothing);
      expect(find.byType(TextField), findsNothing);

      // Header + Program Aktif
      expect(find.text('Halo, Nadia Putri'), findsOneWidget);
      expect(
        tester.getSize(find.byKey(const Key('profile_avatar_button'))).height,
        greaterThanOrEqualTo(48),
      );

      // Hero Banner Prioritas 1
      expect(find.text('Lanjutkan Latihan Tertunda'), findsOneWidget);
      expect(find.text('English Grammar #1 · 4/10 soal terjawab'), findsOneWidget);
      expect(
        tester.getSize(find.byKey(const Key('hero_resume_quiz_button'))).height,
        greaterThanOrEqualTo(48),
      );

      // 4 Pintasan Bulat Pastel
      expect(find.byKey(const Key('shortcut_materi')), findsOneWidget);
      expect(find.byKey(const Key('shortcut_latihan')), findsOneWidget);
      expect(find.byKey(const Key('shortcut_live_class')), findsOneWidget);
      expect(find.byKey(const Key('shortcut_riwayat')), findsOneWidget);

      // Gulir untuk melihat Grid 2 kolom (4 paket) & Live Class Terdekat
      await tester.scrollUntilVisible(
        find.text('Listening Comprehension #4'),
        250,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      expect(find.text('English Grammar #1'), findsOneWidget);
      expect(find.text('IELTS Reading #2'), findsOneWidget);
      expect(find.text('Vocabulary Drill #3'), findsOneWidget);
      expect(find.text('Listening Comprehension #4'), findsOneWidget);

      await tester.scrollUntilVisible(
        find.text('Speaking Practice Live'),
        250,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expect(find.text('Live Class Terdekat (WITA)'), findsOneWidget);
      expect(find.text('Speaking Practice Live'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-04 (360x800): Hero Banner Prioritas 2 (Live Class Gabung Zoom) dan pintasan Riwayat membuka Tab Riwayat MOB-10',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final launchedUris = <Uri>[];
      final fakeRepo = _FakeLiveClassRepo(
        homeSummary: const StudentHomeSummary(
          serverTimeWita: '2026-12-26T18:50:00.000+08:00',
          witaDate: '2026-12-26',
          studentName: 'Nadia Putri',
          activePrograms: [_ActiveStudentAuthRepo.progEn],
          heroPriority: HomeHeroPriority.liveClass,
          activeLiveClass: _joinableItem,
          nearestLiveClass: _joinableItem,
          latestQuizPackages: [],
        ),
        liveClassList: const StudentLiveClassListResponse(
          serverTimeWita: '2026-12-26T18:50:00.000+08:00',
          witaDate: '2026-12-26',
          upcoming: [_joinableItem],
          archived: [],
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_MemStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            liveClassRepositoryProvider.overrideWithValue(fakeRepo),
            quizRepositoryProvider.overrideWithValue(_StubQuizRepo()),
            zoomLauncherProvider.overrideWithValue((uri) async {
              launchedUris.add(uri);
              return true;
            }),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Hero Banner Prioritas 2: Gabung Zoom
      final heroJoinBtn = find.byKey(const Key('hero_join_zoom_button'));
      expect(heroJoinBtn, findsOneWidget);
      expect(tester.getSize(heroJoinBtn).height, greaterThanOrEqualTo(48));

      await tester.tap(heroJoinBtn);
      await tester.pumpAndSettle();
      expect(launchedUris, hasLength(1));

      // Ketuk pintasan Riwayat -> langsung ke Tab 2 (Riwayat Latihan) di MOB-10
      await tester.tap(find.byKey(const Key('shortcut_riwayat')));
      await tester.pumpAndSettle();
      expect(find.text('English Grammar #1'), findsOneWidget);
      expect(find.text('26 Des 2026, 17:00 WITA'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
