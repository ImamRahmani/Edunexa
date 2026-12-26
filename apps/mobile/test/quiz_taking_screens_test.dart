import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:edunexa_mobile/core/network/api_exception.dart';
import 'package:edunexa_mobile/features/auth/data/auth_repository.dart';
import 'package:edunexa_mobile/features/auth/data/auth_storage.dart';
import 'package:edunexa_mobile/features/auth/domain/auth_models.dart';
import 'package:edunexa_mobile/features/quiz/data/quiz_draft_storage.dart';
import 'package:edunexa_mobile/features/quiz/data/quiz_repository.dart';
import 'package:edunexa_mobile/features/quiz/domain/quiz_models.dart';
import 'package:edunexa_mobile/features/quiz/presentation/quiz_taking_screen.dart';
import 'package:edunexa_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

// 1x1 transparent PNG valid untuk uji Image.memory & tap-to-zoom tanpa jaringan
final Uint8List _validPngBytes = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
);

class _InMemoryAuthStorage implements AuthStorage {
  String? _access = 'active-access';
  String? _refresh = 'active-refresh';
  String? _wa = '6281234567890';

  @override
  Future<void> clearTokens() async {
    _access = null;
    _refresh = null;
  }

  @override
  Future<String?> getAccessToken() async => _access;

  @override
  Future<String?> getAdminWhatsappNumber() async => _wa;

  @override
  Future<String?> getRefreshToken() async => _refresh;

  @override
  Future<void> saveAdminWhatsappNumber(String number) async {
    _wa = number;
  }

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
  static const programSma = ProgramItem(
    id: 'prog-sma',
    slug: 'sma',
    name: 'SMA',
    displayOrder: 3,
  );
  static const programIelts = ProgramItem(
    id: 'prog-ielts',
    slug: 'ielts',
    name: 'IELTS',
    displayOrder: 5,
  );

  @override
  Future<List<ProgramItem>> getPublicPrograms() async =>
      const [programSma, programIelts];

  @override
  Future<AuthMeResult> getMe() async => const AuthMeResult(
        adminWhatsappNumber: '6281234567890',
        user: StudentUser(
          id: 'st-1',
          fullName: 'Budi Santoso',
          email: 'budi@example.com',
          phone: '081234567890',
          role: 'STUDENT',
          status: 'ACTIVE',
          activePrograms: [programSma, programIelts],
        ),
      );

  @override
  Future<AuthLoginResult> login({
    required String email,
    required String password,
  }) async =>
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
  }) async =>
      throw UnimplementedError();
}

class _InMemoryQuizDraftStorage implements QuizDraftStorage {
  final Map<String, LocalQuizDraft> _store = {};

  void seedDraft(String attemptId, LocalQuizDraft draft) {
    _store[attemptId] = draft;
  }

  @override
  Future<LocalQuizDraft> readDraft(String attemptId) async {
    return _store[attemptId] ?? LocalQuizDraft.empty();
  }

  @override
  Future<void> saveLocalAnswer({
    required String attemptId,
    required String questionId,
    required String? selectedOption,
  }) async {
    final cur = _store[attemptId] ?? LocalQuizDraft.empty();
    final answers = Map<String, String?>.from(cur.answers)
      ..[questionId] = selectedOption;
    final pending = Map<String, String?>.from(cur.pendingSync)
      ..[questionId] = selectedOption;
    _store[attemptId] = LocalQuizDraft(answers: answers, pendingSync: pending);
  }

  @override
  Future<void> markSynced({
    required String attemptId,
    required Map<String, String?> syncedBatch,
  }) async {
    final cur = _store[attemptId];
    if (cur == null) return;
    final nextPending = Map<String, String?>.from(cur.pendingSync);
    for (final entry in syncedBatch.entries) {
      if (nextPending[entry.key] == entry.value) {
        nextPending.remove(entry.key);
      }
    }
    _store[attemptId] = LocalQuizDraft(
      answers: cur.answers,
      pendingSync: nextPending,
    );
  }

  @override
  Future<void> clearDraft(String attemptId) async {
    _store.remove(attemptId);
  }
}

class _FakeQuizRepository implements QuizRepository {
  _FakeQuizRepository({
    this.startCompleter,
    this.autoSubmitOnStart = false,
    this.failFirstSave = false,
    this.initialRemainingSeconds = 600,
  });

  Completer<void>? startCompleter;
  bool autoSubmitOnStart;
  bool failFirstSave;
  int? initialRemainingSeconds;

  int startCalls = 0;
  int saveCalls = 0;
  int submitCalls = 0;
  final List<Map<String, String?>> savedBatches = [];

  static const _sma = _ActiveStudentAuthRepo.programSma;
  static const _ielts = _ActiveStudentAuthRepo.programIelts;

  static final _pkgNormal = StudentQuizListItem(
    id: 'pkg-1',
    title: 'Latihan Aljabar & Fungsi',
    description: 'Evaluasi pemahaman aljabar dasar SMA',
    program: _sma,
    questionCount: 2,
    durationMinutes: 10,
    dailyQuotaLimit: 3,
    usedQuotaToday: 1,
    remainingQuotaToday: 2,
    quotaResetLabel: '00:00 WITA',
    hasInProgress: true,
    inProgressAttemptId: 'att-active',
    inProgressAnsweredCount: 1,
    canStart: true,
  );

  static final _pkgQuotaExhausted = StudentQuizListItem(
    id: 'pkg-2',
    title: 'Tryout IELTS Reading Mini',
    description: 'Latihan cepat skimming & scanning',
    program: _ielts,
    questionCount: 5,
    durationMinutes: null,
    dailyQuotaLimit: 3,
    usedQuotaToday: 3,
    remainingQuotaToday: 0,
    quotaResetLabel: '00:00 WITA',
    hasInProgress: false,
    inProgressAnsweredCount: 0,
    canStart: false,
  );

  static const _questions = [
    QuizTakingQuestion(
      number: 1,
      questionId: 'q-1',
      topicId: 'top-1',
      topicTitle: 'Persamaan Linear',
      passageText:
          'Bacalah informasi berikut dengan saksama: Seorang siswa membeli 2 buku dan 1 pensil seharga Rp15.000.',
      questionText: 'Jika harga 1 pensil adalah Rp3.000, berapakah harga 1 buku?',
      questionImagePath: '/media/images/soal-1.png',
      options: [
        QuizOptionItem(label: 'A', text: 'Rp4.000'),
        QuizOptionItem(label: 'B', text: 'Rp5.000'),
        QuizOptionItem(label: 'C', text: 'Rp6.000'),
        QuizOptionItem(label: 'D', text: 'Rp7.000'),
        QuizOptionItem(label: 'E', text: 'Rp8.000'),
      ],
    ),
    QuizTakingQuestion(
      number: 2,
      questionId: 'q-2',
      topicId: 'top-2',
      topicTitle: 'Fungsi Kuadrat',
      questionText: 'Berapakah nilai f(2) untuk f(x) = x^2 + 3?',
      options: [
        QuizOptionItem(label: 'A', text: '5'),
        QuizOptionItem(label: 'B', text: '7'),
        QuizOptionItem(label: 'C', text: '9'),
        QuizOptionItem(label: 'D', text: '11'),
      ],
    ),
  ];

  QuizResultData _buildSampleResult({bool autoSubmitted = false}) {
    return QuizResultData(
      attemptId: 'att-active',
      packageId: 'pkg-1',
      packageTitle: 'Latihan Aljabar & Fungsi',
      programId: 'prog-sma',
      programName: 'SMA',
      submittedAtWita: '26 Des 2026, 19:30 WITA',
      witaDate: '2026-12-26',
      serverTimeWita: '2026-12-26T19:30:00+08:00',
      autoSubmitted: autoSubmitted,
      autoSubmittedBanner: autoSubmitted
          ? 'Waktu pengerjaan telah habis. Jawaban terakhir Anda dikumpulkan secara otomatis.'
          : null,
      summary: const QuizResultSummary(
        totalQuestions: 2,
        correctCount: 1,
        wrongCount: 0,
        unansweredCount: 1,
        totalScore: 50,
      ),
      topicScores: const [
        QuizTopicScoreItem(
          topicId: 'top-1',
          topicTitle: 'Persamaan Linear',
          subjectName: 'Matematika Wajib SMA',
          correctCount: 1,
          totalCount: 1,
          score: 100,
          isWeak: false,
          statusLabel: 'Lulus',
        ),
        QuizTopicScoreItem(
          topicId: 'top-2',
          topicTitle: 'Fungsi Kuadrat',
          subjectName: 'Matematika Wajib SMA',
          correctCount: 0,
          totalCount: 1,
          score: 0,
          isWeak: true,
          statusLabel: 'Lemah',
        ),
      ],
      allTopicsPassed: false,
      remediation: const [],
      reviewItems: const [],
      quota: const QuizQuotaInfo(
        dailyQuotaLimit: 3,
        usedQuotaToday: 2,
        remainingQuotaToday: 1,
        witaDate: '2026-12-26',
        quotaResetLabel: '00:00 WITA',
      ),
      canRetry: true,
    );
  }

  @override
  Future<StudentQuizListResponse> listPackages({String? programId}) async {
    final all = [_pkgNormal, _pkgQuotaExhausted];
    final filtered = programId == null
        ? all
        : all.where((q) => q.program.id == programId).toList();
    return StudentQuizListResponse(
      serverTimeWita: '2026-12-26T19:20:00+08:00',
      witaDate: '2026-12-26',
      quizzes: filtered,
    );
  }

  @override
  Future<StudentQuizDetailResponse> getPackageDetail(String packageId) async {
    if (packageId == 'pkg-2') {
      return const StudentQuizDetailResponse(
        serverTimeWita: '2026-12-26T19:20:00+08:00',
        quiz: StudentQuizDetailInfo(
          id: 'pkg-2',
          title: 'Tryout IELTS Reading Mini',
          description: 'Latihan cepat skimming & scanning',
          program: _ielts,
          questionCount: 5,
          durationMinutes: null,
          topics: [
            QuizTopicBreakdownItem(
              topicId: 'top-ielts',
              topicTitle: 'Skimming & Scanning',
              questionCount: 5,
            ),
          ],
        ),
        quota: QuizQuotaInfo(
          dailyQuotaLimit: 3,
          usedQuotaToday: 3,
          remainingQuotaToday: 0,
          witaDate: '2026-12-26',
          quotaResetLabel: '00:00 WITA',
        ),
        canStart: false,
        ctaState: QuizCtaState.quotaExceeded,
      );
    }

    return const StudentQuizDetailResponse(
      serverTimeWita: '2026-12-26T19:20:00+08:00',
      quiz: StudentQuizDetailInfo(
        id: 'pkg-1',
        title: 'Latihan Aljabar & Fungsi',
        description: 'Evaluasi pemahaman aljabar dasar SMA',
        program: _sma,
        questionCount: 2,
        durationMinutes: 10,
        topics: [
          QuizTopicBreakdownItem(
            topicId: 'top-1',
            topicTitle: 'Persamaan Linear',
            questionCount: 1,
          ),
          QuizTopicBreakdownItem(
            topicId: 'top-2',
            topicTitle: 'Fungsi Kuadrat',
            questionCount: 1,
          ),
        ],
      ),
      quota: QuizQuotaInfo(
        dailyQuotaLimit: 3,
        usedQuotaToday: 1,
        remainingQuotaToday: 2,
        witaDate: '2026-12-26',
        quotaResetLabel: '00:00 WITA',
      ),
      inProgressAttempt: InProgressAttemptSummary(
        attemptId: 'att-active',
        startedAt: null,
        remainingSeconds: 600,
        answeredCount: 0,
      ),
      canStart: true,
      ctaState: QuizCtaState.resume,
    );
  }

  @override
  Future<QuizStartResponse> startOrResumeQuiz(String packageId) async {
    startCalls += 1;
    if (startCompleter != null) {
      await startCompleter!.future;
    }

    if (autoSubmitOnStart) {
      return QuizStartResponse(
        status: 'AUTO_SUBMITTED',
        resumed: false,
        autoSubmitted: true,
        attemptId: 'att-active',
        result: _buildSampleResult(autoSubmitted: true),
      );
    }

    return QuizStartResponse(
      status: 'IN_PROGRESS',
      resumed: true,
      autoSubmitted: false,
      attempt: QuizTakingAttemptInfo(
        id: 'att-active',
        packageId: packageId,
        packageTitle: 'Latihan Aljabar & Fungsi',
        programName: 'SMA',
        durationMinutes: initialRemainingSeconds == null ? null : 10,
        remainingSeconds: initialRemainingSeconds,
        serverTimeWita: '2026-12-26T19:20:00+08:00',
      ),
      questions: _questions,
      savedAnswers: const {},
    );
  }

  @override
  Future<SaveAnswersResponse> saveAnswers({
    required String attemptId,
    required Map<String, String?> answers,
  }) async {
    saveCalls += 1;
    if (failFirstSave && saveCalls == 1) {
      throw const ApiException(
        statusCode: 0,
        errorCode: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server.',
      );
    }
    savedBatches.add(Map<String, String?>.from(answers));
    return SaveAnswersResponse(
      attemptId: attemptId,
      savedCount: answers.length,
      serverTimeWita: '2026-12-26T19:20:05+08:00',
      remainingSeconds: initialRemainingSeconds,
    );
  }

  @override
  Future<QuizResultData> submitAttempt(String attemptId) async {
    submitCalls += 1;
    return _buildSampleResult(
      autoSubmitted:
          initialRemainingSeconds != null && initialRemainingSeconds! <= 2,
    );
  }

  @override
  Future<QuizAttemptHistoryResponse> getAttemptHistory() async {
    return const QuizAttemptHistoryResponse(
      serverTimeWita: '2026-12-26T19:20:00+08:00',
      history: [
        QuizAttemptHistoryItem(
          attemptId: 'att-hist-1',
          packageId: 'pkg-1',
          packageTitle: 'Latihan Aljabar & Fungsi',
          programId: 'prog-sma',
          programName: 'SMA',
          submittedAtWita: '26 Des 2026, 18:10 WITA',
          witaDate: '2026-12-26',
          totalScore: 80,
          autoSubmitted: false,
          hasWeakTopics: false,
          statusLabel: 'Lulus',
          packageAvailable: true,
        ),
        QuizAttemptHistoryItem(
          attemptId: 'att-hist-2',
          packageId: 'pkg-2',
          packageTitle: 'Tryout IELTS Reading Mini',
          programId: 'prog-ielts',
          programName: 'IELTS',
          submittedAtWita: '25 Des 2026, 21:05 WITA',
          witaDate: '2026-12-25',
          totalScore: 40,
          autoSubmitted: true,
          hasWeakTopics: true,
          statusLabel: 'Perlu Perbaikan',
          packageAvailable: false,
        ),
      ],
    );
  }

  @override
  Future<QuizResultData> getAttemptResult(String attemptId) async {
    return _buildSampleResult(autoSubmitted: autoSubmitOnStart);
  }

  @override
  Future<Uint8List> fetchMediaImageBytes(String imagePath) async {
    return _validPngBytes;
  }
}

void main() {
  testWidgets(
    'MOB-10 (360x800): filter Program aktif, kuota WITA, lencana Sedang Dikerjakan, dan Tab Riwayat',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final fakeRepo = _FakeQuizRepository();
      final draftStorage = _InMemoryQuizDraftStorage();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_InMemoryAuthStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            quizRepositoryProvider.overrideWithValue(fakeRepo),
            quizDraftStorageProvider.overrideWithValue(draftStorage),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Buka tab Latihan (MOB-10)
      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Latihan'),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Paket Latihan'), findsOneWidget);
      expect(find.text('Riwayat Latihan'), findsOneWidget);
      expect(find.text('Latihan Aljabar & Fungsi'), findsOneWidget);
      expect(find.text('Sedang Dikerjakan'), findsOneWidget);
      expect(find.textContaining('Sisa 2/3 hari ini'), findsOneWidget);
      expect(find.text('Tryout IELTS Reading Mini'), findsOneWidget);

      // Filter chip program IELTS
      await tester.tap(find.widgetWithText(InkWell, 'IELTS').first);
      await tester.pumpAndSettle();
      expect(find.text('Tryout IELTS Reading Mini'), findsOneWidget);
      expect(find.text('Latihan Aljabar & Fungsi'), findsNothing);

      // Cek MOB-11 kuota habis 0/3 (AC-011)
      await tester.tap(find.text('Tryout IELTS Reading Mini'));
      await tester.pumpAndSettle();
      expect(
        find.text(
          'Batas 3 percobaan hari ini tercapai. Reset pukul 00:00 WITA.',
        ),
        findsOneWidget,
      );
      final disabledBtn = tester.widget<ElevatedButton>(
        find.byType(ElevatedButton).first,
      );
      expect(disabledBtn.onPressed, isNull);

      // Kembali ke MOB-10 dan buka Tab Riwayat Latihan
      await tester.tap(find.byTooltip('Kembali'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Riwayat Latihan'));
      await tester.pumpAndSettle();
      expect(find.text('26 Des 2026, 18:10 WITA'), findsOneWidget);
      expect(find.text('Lulus'), findsOneWidget);
      expect(find.text('Perlu Perbaikan'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-11 double-tap guard (AUD-M4A-001) & MOB-12 Hybrid Auto-Save, zoom gambar, Daftar Soal, konfirmasi Selesai (360x800)',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final startCompleter = Completer<void>();
      final fakeRepo = _FakeQuizRepository(
        startCompleter: startCompleter,
        failFirstSave: true,
        initialRemainingSeconds: 45, // < 1 menit -> warna merah/peringatan
      );
      final draftStorage = _InMemoryQuizDraftStorage();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_InMemoryAuthStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            quizRepositoryProvider.overrideWithValue(fakeRepo),
            quizDraftStorageProvider.overrideWithValue(draftStorage),
            quizAutoSaveDebounceProvider.overrideWithValue(
              const Duration(milliseconds: 50),
            ),
            quizOfflineRetryIntervalProvider.overrideWithValue(
              const Duration(milliseconds: 150),
            ),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Latihan'),
        ),
      );
      await tester.pumpAndSettle();

      // Buka MOB-11 paket yang sedang dikerjakan
      await tester.tap(find.text('Latihan Aljabar & Fungsi'));
      await tester.pumpAndSettle();

      final resumeButton = find.widgetWithText(ElevatedButton, 'Lanjutkan Latihan');
      expect(resumeButton, findsOneWidget);
      expect(tester.getSize(resumeButton).height, greaterThanOrEqualTo(48));

      // Uji double-tap cepat -> hanya boleh 1 kali POST /start (AUD-M4A-001)
      await tester.tap(resumeButton);
      await tester.pump();
      await tester.tap(find.byType(ElevatedButton).first, warnIfMissed: false);
      await tester.pump();
      expect(fakeRepo.startCalls, 1);

      // Selesaikan request start -> masuk ke MOB-12
      startCompleter.complete();
      await tester.pumpAndSettle();

      // Verifikasi konten soal, passageText, timer, dan opsi >= 48dp
      expect(find.text('Soal 1/2'), findsOneWidget);
      expect(find.text('Teks Bacaan'), findsOneWidget);
      expect(find.text('Ketuk gambar untuk memperbesar'), findsOneWidget);

      final optionC = find.byKey(const ValueKey('q-1_C'));
      await tester.ensureVisible(optionC);
      await tester.pumpAndSettle();
      expect(tester.getSize(optionC).height, greaterThanOrEqualTo(48));

      // Pilih opsi C -> langsung simpan lokal (0 ms) -> gagal PUT ke-1 -> retry sukses!
      await tester.tap(optionC);
      await tester.pump();
      final localDraftImmediate = await draftStorage.readDraft('att-active');
      expect(localDraftImmediate.answers['q-1'], 'C');
      expect(localDraftImmediate.pendingSync['q-1'], 'C');

      // Tunggu debounce (gagal ke-1) -> offline queued
      await tester.pump(const Duration(milliseconds: 80));
      expect(find.textContaining('Menunggu koneksi'), findsOneWidget);

      // Tunggu offline retry (sukses ke-2) -> Tersimpan otomatis
      await tester.pump(const Duration(milliseconds: 220));
      expect(find.text('Tersimpan otomatis'), findsOneWidget);
      expect(fakeRepo.savedBatches.last['q-1'], 'C');

      // Uji Bottom Sheet Daftar Soal & lompat ke soal 2
      await tester.tap(find.text('Daftar Soal'));
      await tester.pumpAndSettle();
      expect(find.text('Terjawab 1 dari 2 soal'), findsOneWidget);
      await tester.tap(find.text('2').last);
      await tester.pumpAndSettle();
      expect(find.text('Soal 2/2'), findsOneWidget);

      // Tekan Selesai -> dialog konfirmasi menyebut 1 soal belum dijawab
      await tester.tap(find.text('Selesai'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Masih ada 1 soal belum dijawab'), findsOneWidget);

      // Konfirmasi Kumpulkan -> masuk ke halaman Hasil Evaluasi
      await tester.tap(find.widgetWithText(ElevatedButton, 'Kumpulkan'));
      await tester.pumpAndSettle();
      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(fakeRepo.submitCalls, 1);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-12 Auto-Submit ketika POST /start mengembalikan AUTO_SUBMITTED (AC-010)',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final fakeRepo = _FakeQuizRepository(autoSubmitOnStart: true);
      final draftStorage = _InMemoryQuizDraftStorage();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_InMemoryAuthStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            quizRepositoryProvider.overrideWithValue(fakeRepo),
            quizDraftStorageProvider.overrideWithValue(draftStorage),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Latihan'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Latihan Aljabar & Fungsi'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Lanjutkan Latihan'));
      await tester.pumpAndSettle();

      // Langsung masuk Hasil Evaluasi dengan banner autoSubmitted
      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(
        find.textContaining('dikumpulkan secara otomatis'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-12 Auto-Submit otomatis saat timer habis ketika aplikasi terbuka (AC-010)',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final fakeRepo = _FakeQuizRepository(initialRemainingSeconds: 2);
      final draftStorage = _InMemoryQuizDraftStorage();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_InMemoryAuthStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            quizRepositoryProvider.overrideWithValue(fakeRepo),
            quizDraftStorageProvider.overrideWithValue(draftStorage),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Latihan'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Latihan Aljabar & Fungsi'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Lanjutkan Latihan'));
      await tester.pumpAndSettle();

      expect(find.text('Soal 1/2'), findsOneWidget);

      // Tunggu melewati 2 detik hingga timer mencapai 00:00 dan memicu auto-submit
      await tester.pump(const Duration(seconds: 3));
      await tester.pumpAndSettle();

      expect(fakeRepo.submitCalls, 1);
      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(
        find.textContaining('dikumpulkan secara otomatis'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );
}
