import 'dart:convert';
import 'dart:typed_data';
import 'package:edunexa_mobile/features/auth/data/auth_repository.dart';
import 'package:edunexa_mobile/features/auth/data/auth_storage.dart';
import 'package:edunexa_mobile/features/auth/domain/auth_models.dart';
import 'package:edunexa_mobile/features/catalog/data/catalog_repository.dart';
import 'package:edunexa_mobile/features/catalog/domain/catalog_models.dart';
import 'package:edunexa_mobile/features/catalog/presentation/pdf_viewer_screen.dart';
import 'package:edunexa_mobile/features/catalog/presentation/video_player_screen.dart';
import 'package:edunexa_mobile/features/quiz/data/quiz_repository.dart';
import 'package:edunexa_mobile/features/quiz/domain/quiz_models.dart';
import 'package:edunexa_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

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

  @override
  Future<List<ProgramItem>> getPublicPrograms() async => const [programSma];

  @override
  Future<AuthMeResult> getMe() async => const AuthMeResult(
        adminWhatsappNumber: '6281234567890',
        user: StudentUser(
          id: 'st-1',
          fullName: 'Nadia Rahma',
          email: 'nadia@example.com',
          phone: '081234567890',
          role: 'STUDENT',
          status: 'ACTIVE',
          activePrograms: [programSma],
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

class _FakeCatalogRepo implements CatalogRepository {
  @override
  Future<Uint8List> fetchPdfBytes(String pdfId, {bool download = false}) async {
    return Uint8List.fromList(utf8.encode('%PDF-1.4 sample'));
  }

  @override
  Future<CatalogSubjectsResponse> getSubjects({String? programId}) async =>
      const CatalogSubjectsResponse(activePrograms: [], subjects: []);

  @override
  Future<CatalogTopicMaterialsResponse> getTopicMaterials(String topicId) async =>
      throw UnimplementedError();

  @override
  Future<CatalogTopicsResponse> getTopicsBySubject(String subjectId) async =>
      throw UnimplementedError();
}

class _FakeResultQuizRepository implements QuizRepository {
  _FakeResultQuizRepository({required this.resultsByAttemptId});

  final Map<String, QuizResultData> resultsByAttemptId;

  @override
  Future<StudentQuizListResponse> listPackages({String? programId}) async {
    return const StudentQuizListResponse(
      serverTimeWita: '2026-12-26T20:00:00+08:00',
      witaDate: '2026-12-26',
      quizzes: [],
    );
  }

  @override
  Future<StudentQuizDetailResponse> getPackageDetail(String packageId) async =>
      throw UnimplementedError();

  @override
  Future<QuizStartResponse> startOrResumeQuiz(String packageId) async =>
      throw UnimplementedError();

  @override
  Future<SaveAnswersResponse> saveAnswers({
    required String attemptId,
    required Map<String, String?> answers,
  }) async =>
      throw UnimplementedError();

  @override
  Future<QuizResultData> submitAttempt(String attemptId) async =>
      throw UnimplementedError();

  @override
  Future<QuizAttemptHistoryResponse> getAttemptHistory() async {
    return QuizAttemptHistoryResponse(
      serverTimeWita: '2026-12-26T20:00:00+08:00',
      history: resultsByAttemptId.values
          .map(
            (r) => QuizAttemptHistoryItem(
              attemptId: r.attemptId,
              packageId: r.packageId,
              packageTitle: r.packageTitle,
              programId: r.programId,
              programName: r.programName,
              submittedAtWita: r.submittedAtWita,
              witaDate: r.witaDate,
              totalScore: r.summary.totalScore,
              autoSubmitted: r.autoSubmitted,
              hasWeakTopics: !r.allTopicsPassed,
              statusLabel: r.allTopicsPassed ? 'Lulus' : 'Perlu Perbaikan',
              packageAvailable: r.canRetry,
            ),
          )
          .toList(growable: false),
    );
  }

  @override
  Future<QuizResultData> getAttemptResult(String attemptId) async {
    return resultsByAttemptId[attemptId]!;
  }

  @override
  Future<Uint8List> fetchMediaImageBytes(String imagePath) async {
    return _validPngBytes;
  }
}

QuizResultData _buildWeakTopicsDraftPackageResult() {
  return const QuizResultData(
    attemptId: 'att-weak',
    packageId: 'pkg-math',
    packageTitle: 'Evaluasi Matematika Wajib',
    programId: 'prog-sma',
    programName: 'SMA',
    submittedAtWita: '26 Des 2026, 20:05 WITA',
    witaDate: '2026-12-26',
    serverTimeWita: '2026-12-26T20:05:00+08:00',
    autoSubmitted: true,
    autoSubmittedBanner:
        'Waktu pengerjaan telah habis. Jawaban terakhir Anda dikumpulkan secara otomatis.',
    summary: QuizResultSummary(
      totalQuestions: 3,
      correctCount: 1,
      wrongCount: 1,
      unansweredCount: 1,
      totalScore: 33,
    ),
    topicScores: [
      QuizTopicScoreItem(
        topicId: 'top-lulus',
        topicTitle: 'Persamaan Linear',
        subjectName: 'Matematika Wajib',
        correctCount: 1,
        totalCount: 1,
        score: 100,
        isWeak: false,
        statusLabel: 'Lulus',
      ),
      QuizTopicScoreItem(
        topicId: 'top-lemah-video',
        topicTitle: 'Trigonometri Dasar',
        subjectName: 'Matematika Wajib',
        correctCount: 0,
        totalCount: 1,
        score: 0,
        isWeak: true,
        statusLabel: 'Lemah',
      ),
      QuizTopicScoreItem(
        topicId: 'top-lemah-pdf',
        topicTitle: 'Logaritma',
        subjectName: 'Matematika Wajib',
        correctCount: 0,
        totalCount: 1,
        score: 40,
        isWeak: true,
        statusLabel: 'Lemah',
      ),
    ],
    allTopicsPassed: false,
    remediation: [
      RemediationTopicBlock(
        topicId: 'top-lemah-video',
        topicTitle: 'Trigonometri Dasar',
        subjectName: 'Matematika Wajib',
        score: 0,
        correctCount: 0,
        totalCount: 1,
        hasVideos: true,
        fallbackMessage: null,
        videos: [
          RemediationVideoItem(
            id: 'vid-trig-1',
            title: 'Konsep Sinus Cosinus Tangen',
            youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            youtubeVideoId: 'dQw4w9WgXcQ',
            displayOrder: 1,
          ),
        ],
        pdfModules: [],
      ),
      RemediationTopicBlock(
        topicId: 'top-lemah-pdf',
        topicTitle: 'Logaritma',
        subjectName: 'Matematika Wajib',
        score: 40,
        correctCount: 0,
        totalCount: 1,
        hasVideos: false,
        fallbackMessage: 'Video perbaikan untuk topik ini belum tersedia',
        videos: [],
        pdfModules: [
          RemediationPdfItem(
            id: 'pdf-log-1',
            title: 'Ringkasan Sifat Logaritma',
            originalFilename: 'ringkasan-logaritma.pdf',
            fileSizeBytes: 512000,
            streamPath: '/media/pdfs/pdf-log-1/stream',
            displayOrder: 1,
          ),
        ],
      ),
    ],
    reviewItems: [
      QuizReviewItem(
        number: 1,
        questionId: 'q-1',
        topicId: 'top-lulus',
        topicTitle: 'Persamaan Linear',
        questionText: 'Jika 2x = 10, berapakah nilai x?',
        questionImagePath: '/media/images/soal-1.png',
        options: [
          QuizOptionItem(label: 'A', text: '3'),
          QuizOptionItem(label: 'B', text: '5'),
          QuizOptionItem(label: 'C', text: '7'),
          QuizOptionItem(label: 'D', text: '10'),
        ],
        selectedOption: 'B',
        correctOption: 'B',
        isCorrect: true,
        isUnanswered: false,
        explanationText: 'Bagi kedua ruas dengan 2 sehingga x = 10 / 2 = 5.',
        explanationImagePath: '/media/images/bahas-1.png',
      ),
      QuizReviewItem(
        number: 2,
        questionId: 'q-2',
        topicId: 'top-lemah-video',
        topicTitle: 'Trigonometri Dasar',
        questionText: 'Berapakah nilai sin 30 derajat?',
        options: [
          QuizOptionItem(label: 'A', text: '1/2'),
          QuizOptionItem(label: 'B', text: '1'),
          QuizOptionItem(label: 'C', text: '0'),
          QuizOptionItem(label: 'D', text: '1/2 akar 2'),
        ],
        selectedOption: 'B',
        correctOption: 'A',
        isCorrect: false,
        isUnanswered: false,
        explanationText: 'Berdasarkan sudut istimewa, sin 30 derajat = 1/2.',
      ),
      QuizReviewItem(
        number: 3,
        questionId: 'q-3',
        topicId: 'top-lemah-pdf',
        topicTitle: 'Logaritma',
        questionText: 'Berapakah nilai 2 log 8?',
        options: [
          QuizOptionItem(label: 'A', text: '2'),
          QuizOptionItem(label: 'B', text: '3'),
          QuizOptionItem(label: 'C', text: '4'),
          QuizOptionItem(label: 'D', text: '8'),
        ],
        selectedOption: null,
        correctOption: 'B',
        isCorrect: false,
        isUnanswered: true,
        explanationText: 'Karena 2^3 = 8, maka 2 log 8 = 3.',
      ),
    ],
    quota: QuizQuotaInfo(
      dailyQuotaLimit: 3,
      usedQuotaToday: 1,
      remainingQuotaToday: 2,
      witaDate: '2026-12-26',
      quotaResetLabel: '00:00 WITA',
    ),
    canRetry: false,
    retryBlockedReason: 'Paket latihan sedang tidak tersedia (Draf).',
  );
}

QuizResultData _buildAllPassedResult() {
  return const QuizResultData(
    attemptId: 'att-pass',
    packageId: 'pkg-pass',
    packageTitle: 'Latihan Mantap Aljabar',
    programId: 'prog-sma',
    programName: 'SMA',
    submittedAtWita: '26 Des 2026, 19:00 WITA',
    witaDate: '2026-12-26',
    serverTimeWita: '2026-12-26T19:00:00+08:00',
    autoSubmitted: false,
    summary: QuizResultSummary(
      totalQuestions: 2,
      correctCount: 2,
      wrongCount: 0,
      unansweredCount: 0,
      totalScore: 100,
    ),
    topicScores: [
      QuizTopicScoreItem(
        topicId: 'top-1',
        topicTitle: 'Persamaan Linear',
        subjectName: 'Matematika Wajib',
        correctCount: 2,
        totalCount: 2,
        score: 100,
        isWeak: false,
        statusLabel: 'Lulus',
      ),
    ],
    allTopicsPassed: true,
    appreciationMessage:
        'Selamat! Seluruh topik pada latihan ini telah memenuhi target (≥ 60%).',
    remediation: [],
    reviewItems: [],
    quota: QuizQuotaInfo(
      dailyQuotaLimit: 3,
      usedQuotaToday: 1,
      remainingQuotaToday: 2,
      witaDate: '2026-12-26',
      quotaResetLabel: '00:00 WITA',
    ),
    canRetry: true,
  );
}

void main() {
  testWidgets(
    'MOB-13 Smart Remediation (Video + Fallback PDF), navigasi balik MOB-08/MOB-09 -> MOB-13, paket Draf disabled, dan MOB-14 Pembahasan (360x800)',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final weakResult = _buildWeakTopicsDraftPackageResult();
      final quizRepo = _FakeResultQuizRepository(
        resultsByAttemptId: {weakResult.attemptId: weakResult},
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_InMemoryAuthStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            catalogRepositoryProvider.overrideWithValue(_FakeCatalogRepo()),
            quizRepositoryProvider.overrideWithValue(quizRepo),
            videoPlayerEmbedBuilderProvider.overrideWithValue(
              (_, video, __) => Center(child: Text('EMBED:${video.youtubeVideoId}')),
            ),
            pdfViewerWidgetBuilderProvider.overrideWithValue(
              (_, __, pdf, ___) => Center(child: Text('PDF_CANVAS:${pdf.title}')),
            ),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Buka Tab Latihan -> Tab Riwayat Latihan -> buka MOB-13
      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Latihan'),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Riwayat Latihan'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Evaluasi Matematika Wajib'));
      await tester.pumpAndSettle();

      // Verifikasi elemen utama MOB-13 (AC-012, AC-014, AC-015, AC-016)
      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(find.textContaining('dikumpulkan secara otomatis'), findsOneWidget);
      expect(find.text('33'), findsOneWidget);
      expect(find.text('Rincian Skor per Topik'), findsOneWidget);
      expect(find.text('100% • Lulus'), findsOneWidget);
      expect(find.text('0% • Lemah'), findsOneWidget);
      expect(find.text('40% • Lemah'), findsOneWidget);

      // Verifikasi CTA Kerjakan Ulang disabled saat paket kembali ke Draf (AC-013)
      expect(
        find.text('Paket latihan sedang tidak tersedia (Draf).'),
        findsOneWidget,
      );
      final retryBtn = tester.widget<ElevatedButton>(
        find.byType(ElevatedButton).last,
      );
      expect(retryBtn.onPressed, isNull);

      // Uji navigasi MOB-13 -> MOB-08 (Video Remediasi) -> Back wajib kembali ke MOB-13 (AC-015)
      final videoCard = find.byKey(const ValueKey('rem_video_vid-trig-1'));
      await tester.ensureVisible(videoCard);
      await tester.pumpAndSettle();
      expect(tester.getSize(videoCard).height, greaterThanOrEqualTo(48));

      await tester.tap(videoCard);
      await tester.pumpAndSettle();
      expect(find.text('Video Perbaikan Topik'), findsOneWidget);
      expect(find.text('EMBED:dQw4w9WgXcQ'), findsOneWidget);

      // Tekan tombol Back -> wajib kembali ke MOB-13 (Hasil Evaluasi), bukan Tab Materi
      await tester.tap(find.byTooltip('Kembali'));
      await tester.pumpAndSettle();
      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(find.text('Perlu Diperbaiki'), findsOneWidget);

      // Uji Fallback Tanpa Video + PDF Terbit -> MOB-09 -> Back wajib kembali ke MOB-13 (AC-016)
      final fallbackText =
          find.text('Video perbaikan untuk topik ini belum tersedia');
      await tester.ensureVisible(fallbackText);
      await tester.pumpAndSettle();
      expect(fallbackText, findsOneWidget);

      final pdfCard = find.byKey(const ValueKey('rem_pdf_pdf-log-1'));
      await tester.ensureVisible(pdfCard);
      await tester.pumpAndSettle();
      expect(tester.getSize(pdfCard).height, greaterThanOrEqualTo(48));

      await tester.tap(pdfCard);
      await tester.pumpAndSettle();
      expect(find.text('PDF_CANVAS:Ringkasan Sifat Logaritma'), findsOneWidget);
      expect(find.textContaining('Modul Perbaikan'), findsOneWidget);

      // Tekan tombol Back -> wajib kembali ke MOB-13 (Hasil Evaluasi)
      await tester.tap(find.byTooltip('Kembali'));
      await tester.pumpAndSettle();
      expect(find.text('Hasil Evaluasi'), findsOneWidget);

      // Uji MOB-14 Pembahasan Lengkap (AC-012, AC-013)
      final reviewBtn = find.text('Lihat Pembahasan Lengkap');
      await tester.ensureVisible(reviewBtn);
      await tester.pumpAndSettle();
      await tester.tap(reviewBtn);
      await tester.pumpAndSettle();

      expect(find.text('Pembahasan Soal'), findsOneWidget);
      expect(find.text('Soal 1 dari 3'), findsOneWidget);
      expect(find.text('Jawaban Benar'), findsOneWidget);
      expect(find.text('Jawaban Kamu'), findsOneWidget);
      expect(find.text('Kunci Jawaban Benar'), findsOneWidget);
      expect(find.text('Pembahasan Langkah demi Langkah'), findsOneWidget);
      expect(
        find.text('Bagi kedua ruas dengan 2 sehingga x = 10 / 2 = 5.'),
        findsOneWidget,
      );

      // Uji touch target tombol nomor soal >= 48dp dan pindah ke soal 2 (Salah) & soal 3 (Kosong)
      final num2 = find.byKey(const ValueKey('review_num_2'));
      expect(tester.getSize(num2).height, greaterThanOrEqualTo(48));
      expect(tester.getSize(num2).width, greaterThanOrEqualTo(48));

      await tester.tap(num2);
      await tester.pumpAndSettle();
      expect(find.text('Soal 2 dari 3'), findsOneWidget);
      expect(find.text('Jawaban Salah'), findsOneWidget);

      await tester.tap(find.byKey(const ValueKey('review_num_3')));
      await tester.pumpAndSettle();
      expect(find.text('Soal 3 dari 3'), findsOneWidget);
      expect(find.text('Tidak Dijawab'), findsOneWidget);
      expect(find.text('Kosong'), findsWidgets);

      // Kembali dari MOB-14 -> MOB-13
      await tester.tap(find.text('Selesai'));
      await tester.pumpAndSettle();
      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-13 menampilkan Kartu Apresiasi & menyembunyikan Perlu Diperbaiki bila semua topik >= 60% (AC-017, 360x800)',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);

      final passResult = _buildAllPassedResult();
      final quizRepo = _FakeResultQuizRepository(
        resultsByAttemptId: {passResult.attemptId: passResult},
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(_InMemoryAuthStorage()),
            authRepositoryProvider.overrideWithValue(_ActiveStudentAuthRepo()),
            quizRepositoryProvider.overrideWithValue(quizRepo),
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

      await tester.tap(find.text('Riwayat Latihan'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Latihan Mantap Aljabar'));
      await tester.pumpAndSettle();

      expect(find.text('Hasil Evaluasi'), findsOneWidget);
      expect(find.text('Hasil Sangat Baik!'), findsOneWidget);
      expect(
        find.text(
          'Selamat! Seluruh topik pada latihan ini telah memenuhi target (≥ 60%).',
        ),
        findsOneWidget,
      );
      expect(find.text('Perlu Diperbaiki'), findsNothing);

      final retryBtnFinder = find.widgetWithText(
        ElevatedButton,
        'Kerjakan Ulang (Sisa Kuota: 2/3)',
      );
      expect(retryBtnFinder, findsOneWidget);
      expect(tester.getSize(retryBtnFinder).height, greaterThanOrEqualTo(48));
      expect(tester.widget<ElevatedButton>(retryBtnFinder).onPressed, isNotNull);
      expect(tester.takeException(), isNull);
    },
  );
}
