import 'dart:typed_data';
import 'package:edunexa_mobile/core/network/api_exception.dart';
import 'package:edunexa_mobile/features/auth/data/auth_repository.dart';
import 'package:edunexa_mobile/features/auth/data/auth_storage.dart';
import 'package:edunexa_mobile/features/auth/domain/auth_models.dart';
import 'package:edunexa_mobile/features/catalog/data/catalog_repository.dart';
import 'package:edunexa_mobile/features/catalog/data/pdf_download_saver.dart';
import 'package:edunexa_mobile/features/catalog/domain/catalog_models.dart';
import 'package:edunexa_mobile/features/catalog/presentation/pdf_viewer_screen.dart';
import 'package:edunexa_mobile/features/catalog/presentation/video_player_screen.dart';
import 'package:edunexa_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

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
  static const programIelts = ProgramItem(
    id: 'prog-ielts',
    slug: 'ielts',
    name: 'IELTS',
    displayOrder: 5,
  );
  static const programSma = ProgramItem(
    id: 'prog-sma',
    slug: 'sma',
    name: 'SMA',
    displayOrder: 3,
  );

  @override
  Future<List<ProgramItem>> getPublicPrograms() async =>
      const [programSma, programIelts];

  @override
  Future<AuthMeResult> getMe() async => const AuthMeResult(
        adminWhatsappNumber: '6281234567890',
        user: StudentUser(
          id: 'st-1',
          fullName: 'Aisyah Putri',
          email: 'aisyah@example.com',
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
  }) async {
    throw UnimplementedError();
  }

  @override
  Future<void> logout() async {}

  @override
  Future<AuthRegisterResult> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String requestedProgramId,
  }) async {
    throw UnimplementedError();
  }
}

class _FakeCatalogRepository implements CatalogRepository {
  _FakeCatalogRepository({this.failFirstPdfFetch = false});

  bool failFirstPdfFetch;
  int pdfFetchCalls = 0;

  static const _ielts = _ActiveStudentAuthRepo.programIelts;
  static const _sma = _ActiveStudentAuthRepo.programSma;

  static const _subjIelts = CatalogSubjectItem(
    id: 'subj-ielts-read',
    programId: 'prog-ielts',
    name: 'IELTS Reading',
    description: 'Strategi membaca cepat akademik',
    displayOrder: 1,
    program: _ielts,
    topicCount: 1,
  );

  static const _subjSma = CatalogSubjectItem(
    id: 'subj-sma-math',
    programId: 'prog-sma',
    name: 'Matematika Wajib SMA',
    description: 'Aljabar dan fungsi',
    displayOrder: 1,
    program: _sma,
    topicCount: 1,
  );

  static const _topicReading = CatalogTopicItem(
    id: 'topic-skimming',
    subjectId: 'subj-ielts-read',
    title: 'Skimming & Scanning',
    description: 'Menemukan ide pokok secara efisien',
    displayOrder: 1,
    publishedVideoCount: 2,
    publishedPdfCount: 1,
  );

  static const _validVideo = CatalogVideoItem(
    id: 'vid-ok',
    topicId: 'topic-skimming',
    title: 'Teknik Skimming Paragraf',
    youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    youtubeVideoId: 'dQw4w9WgXcQ',
    thumbnailUrl: '',
    displayOrder: 1,
  );

  static const _brokenVideo = CatalogVideoItem(
    id: 'vid-broken',
    topicId: 'topic-skimming',
    title: 'Video Tautan Rusak',
    youtubeUrl: 'https://www.youtube.com/watch?v=broken12345',
    youtubeVideoId: 'broken12345',
    thumbnailUrl: '',
    displayOrder: 2,
  );

  static const _pdfItem = CatalogPdfItem(
    id: 'pdf-1',
    topicId: 'topic-skimming',
    title: 'Modul Ringkasan Skimming',
    originalFilename: 'ringkasan-skimming.pdf',
    fileSizeBytes: 512 * 1024,
    displayOrder: 1,
    streamPath: '/media/pdfs/pdf-1/stream',
  );

  @override
  Future<CatalogSubjectsResponse> getSubjects({String? programId}) async {
    final all = const [_subjSma, _subjIelts];
    final filtered = programId == null
        ? all
        : all.where((s) => s.programId == programId).toList(growable: false);
    return CatalogSubjectsResponse(
      activePrograms: const [_sma, _ielts],
      subjects: filtered,
    );
  }

  @override
  Future<CatalogTopicsResponse> getTopicsBySubject(String subjectId) async {
    return const CatalogTopicsResponse(
      subject: CatalogSubjectSummary(
        id: 'subj-ielts-read',
        programId: 'prog-ielts',
        name: 'IELTS Reading',
        program: _ielts,
      ),
      topics: [_topicReading],
    );
  }

  @override
  Future<CatalogTopicMaterialsResponse> getTopicMaterials(String topicId) async {
    return const CatalogTopicMaterialsResponse(
      topic: CatalogTopicDetail(
        id: 'topic-skimming',
        subjectId: 'subj-ielts-read',
        title: 'Skimming & Scanning',
        subject: CatalogSubjectSummary(
          id: 'subj-ielts-read',
          programId: 'prog-ielts',
          name: 'IELTS Reading',
          program: _ielts,
        ),
      ),
      videos: [_validVideo, _brokenVideo],
      pdfModules: [_pdfItem],
    );
  }

  @override
  Future<Uint8List> fetchPdfBytes(String pdfId, {bool download = false}) async {
    pdfFetchCalls++;
    if (failFirstPdfFetch && pdfFetchCalls == 1) {
      throw const ApiException(
        statusCode: 0,
        errorCode: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
      );
    }
    return Uint8List.fromList('%PDF-1.4\n%%EOF\n'.codeUnits);
  }
}

class _FakePdfDownloadSaver implements PdfDownloadSaver {
  String? lastSavedName;
  int savedCount = 0;

  @override
  Future<String> savePdf({
    required String fileName,
    required Uint8List bytes,
  }) async {
    lastSavedName = fileName;
    savedCount++;
    return 'Download/Edunexa/$fileName';
  }
}

void main() {
  test('catalog_models: validasi 11-karakter YouTube ID & format ukuran PDF', () {
    expect(isValidYoutubeVideoId('dQw4w9WgXcQ'), isTrue);
    expect(isValidYoutubeVideoId('short'), isFalse);
    expect(formatPdfFileSize(512), '512 B');
    expect(formatPdfFileSize(2048), '2.0 KB');
    expect(formatPdfFileSize(2 * 1024 * 1024), '2.00 MB');
  });

  testWidgets(
    'MOB-05 -> MOB-06 -> MOB-07 -> MOB-08 (valid & error fallback) -> MOB-09 (error retry & unduh) pada 360x800 (AC-005, AC-006, AC-007)',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final storage = _InMemoryAuthStorage();
      final authRepo = _ActiveStudentAuthRepo();
      final catalogRepo = _FakeCatalogRepository(failFirstPdfFetch: true);
      final pdfSaver = _FakePdfDownloadSaver();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(storage),
            authRepositoryProvider.overrideWithValue(authRepo),
            catalogRepositoryProvider.overrideWithValue(catalogRepo),
            pdfDownloadSaverProvider.overrideWithValue(pdfSaver),
            videoPlayerEmbedBuilderProvider.overrideWithValue(
              (context, video, onError) {
                return Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'PLAYER:${video.youtubeVideoId}',
                        style: const TextStyle(color: Colors.white),
                      ),
                      TextButton(
                        onPressed: onError,
                        child: const Text('Simulasi Error YouTube'),
                      ),
                    ],
                  ),
                );
              },
            ),
            pdfViewerWidgetBuilderProvider.overrideWithValue(
              (context, bytes, pdf, onPageChanged) => Center(
                child: Text('PDF_RENDERED:${pdf.originalFilename}:${bytes.length}'),
              ),
            ),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Pindah ke tab Materi (MOB-05)
      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Materi'),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Materi Belajar'), findsOneWidget);
      expect(find.text('Matematika Wajib SMA'), findsOneWidget);
      expect(find.text('IELTS Reading'), findsOneWidget);

      // Filter chip Program IELTS (AC-005)
      final ieltsChip = find.text('IELTS').first;
      await tester.ensureVisible(ieltsChip);
      await tester.pumpAndSettle();
      await tester.tap(ieltsChip);
      await tester.pumpAndSettle();
      expect(find.text('IELTS Reading'), findsOneWidget);
      expect(find.text('Matematika Wajib SMA'), findsNothing);

      // Masuk ke MOB-06 (Daftar Bab/Topik)
      await tester.tap(find.text('IELTS Reading'));
      await tester.pumpAndSettle();
      expect(find.text('Skimming & Scanning'), findsOneWidget);
      expect(find.text('2 Video'), findsOneWidget);
      expect(find.text('1 PDF'), findsOneWidget);

      // Masuk ke MOB-07 (Detail Topik: 2 Tab)
      await tester.tap(find.text('Skimming & Scanning'));
      await tester.pumpAndSettle();
      expect(find.text('Video YouTube (2)'), findsOneWidget);
      expect(find.text('Modul PDF (1)'), findsOneWidget);
      expect(find.text('Teknik Skimming Paragraf'), findsOneWidget);

      // Masuk ke MOB-08 (Pemutar Video YouTube) — AC-006
      await tester.tap(find.text('Teknik Skimming Paragraf'));
      await tester.pumpAndSettle();
      expect(find.text('PLAYER:dQw4w9WgXcQ'), findsOneWidget);
      expect(find.text('Buka di YouTube'), findsOneWidget);
      final openYtSize = tester.getSize(
        find.ancestor(
          of: find.text('Buka di YouTube'),
          matching: find.bySubtype<ButtonStyleButton>(),
        ),
      );
      expect(openYtSize.height, greaterThanOrEqualTo(48));

      // Simulasi error callback YouTube (tautan rusak -> pesan rapi tanpa crash)
      await tester.tap(find.text('Simulasi Error YouTube'));
      await tester.pumpAndSettle();
      expect(find.text('Video tidak tersedia saat ini'), findsOneWidget);
      expect(find.text('Kembali'), findsOneWidget);

      // Tekan Kembali -> kembali ke MOB-07
      await tester.tap(find.text('Kembali'));
      await tester.pumpAndSettle();
      expect(find.text('Modul PDF (1)'), findsOneWidget);

      // Buka Tab Modul PDF -> ketuk modul -> MOB-09 (AC-007)
      await tester.tap(find.text('Modul PDF (1)'));
      await tester.pumpAndSettle();
      expect(find.text('Modul Ringkasan Skimming'), findsOneWidget);

      await tester.tap(find.text('Modul Ringkasan Skimming'));
      await tester.pumpAndSettle();

      // Pemuatan pertama gagal -> tampil ErrorState + tombol Coba Lagi
      expect(find.text('Gagal memuat modul PDF'), findsOneWidget);
      expect(find.text('Coba Lagi'), findsOneWidget);

      // Ketuk Coba Lagi -> PDF tampil + tombol Unduh PDF (>= 48dp)
      await tester.tap(find.text('Coba Lagi'));
      await tester.pumpAndSettle();
      expect(find.textContaining('PDF_RENDERED:ringkasan-skimming.pdf'), findsOneWidget);

      final dlBtn = find.ancestor(
        of: find.text('Unduh PDF'),
        matching: find.bySubtype<ButtonStyleButton>(),
      );
      expect(dlBtn, findsOneWidget);
      expect(tester.getSize(dlBtn).height, greaterThanOrEqualTo(48));

      // Ketuk Unduh PDF -> tersimpan via MediaStore saver + SnackBar konfirmasi
      await tester.tap(dlBtn);
      await tester.pumpAndSettle();
      expect(pdfSaver.savedCount, 1);
      expect(pdfSaver.lastSavedName, 'ringkasan-skimming.pdf');
      expect(
        find.text('PDF berhasil disimpan ke Download/Edunexa/ringkasan-skimming.pdf'),
        findsOneWidget,
      );

      expect(tester.takeException(), isNull);
    },
  );
}
