import 'package:edunexa_mobile/core/network/api_client.dart';
import 'package:edunexa_mobile/core/network/api_exception.dart';
import 'package:edunexa_mobile/features/auth/data/auth_repository.dart';
import 'package:edunexa_mobile/features/auth/data/auth_storage.dart';
import 'package:edunexa_mobile/features/auth/domain/auth_models.dart';
import 'package:edunexa_mobile/features/live_class/data/live_class_repository.dart';
import 'package:edunexa_mobile/features/live_class/domain/live_class_models.dart';
import 'package:edunexa_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class InMemoryAuthStorage implements AuthStorage {
  String? _accessToken;
  String? _refreshToken;
  String? _adminWa;

  @override
  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshToken = null;
  }

  @override
  Future<String?> getAccessToken() async => _accessToken;

  @override
  Future<String?> getAdminWhatsappNumber() async => _adminWa;

  @override
  Future<String?> getRefreshToken() async => _refreshToken;

  @override
  Future<void> saveAdminWhatsappNumber(String number) async {
    _adminWa = number;
  }

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
  }
}

class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository({
    this.loginHandler,
    this.registerHandler,
    this.meHandler,
  });

  final Future<AuthLoginResult> Function(String email, String password)? loginHandler;
  final Future<AuthRegisterResult> Function(String email)? registerHandler;
  final Future<AuthMeResult> Function()? meHandler;

  static const programSma = ProgramItem(
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'sma',
    name: 'SMA',
    displayOrder: 3,
  );
  static const programIelts = ProgramItem(
    id: '22222222-2222-4222-8222-222222222222',
    slug: 'ielts',
    name: 'IELTS',
    displayOrder: 5,
  );

  @override
  Future<List<ProgramItem>> getPublicPrograms() async => const [programSma, programIelts];

  @override
  Future<AuthLoginResult> login({required String email, required String password}) async {
    if (loginHandler != null) return loginHandler!(email, password);
    return const AuthLoginResult(
      accountBlocked: false,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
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
  }

  @override
  Future<AuthRegisterResult> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String requestedProgramId,
  }) async {
    if (registerHandler != null) return registerHandler!(email);
    return AuthRegisterResult(
      message: 'Pendaftaran berhasil.',
      adminWhatsappNumber: '6281234567890',
      user: StudentUser(
        id: 'st-new',
        fullName: fullName,
        email: email,
        phone: phone,
        role: 'STUDENT',
        status: 'PENDING',
        requestedProgram: programIelts,
      ),
    );
  }

  @override
  Future<AuthMeResult> getMe() async {
    if (meHandler != null) return meHandler!();
    return const AuthMeResult(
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
  }

  @override
  Future<void> logout() async {}
}

class _DefaultHomeFakeLiveClassRepository implements LiveClassRepository {
  @override
  Future<StudentHomeSummary> getHomeSummary() async {
    return const StudentHomeSummary(
      serverTimeWita: '2026-12-26T18:00:00.000+08:00',
      witaDate: '2026-12-26',
      studentName: 'Budi Santoso',
      activePrograms: [
        FakeAuthRepository.programSma,
        FakeAuthRepository.programIelts,
      ],
      heroPriority: HomeHeroPriority.defaultHero,
      latestQuizPackages: [],
    );
  }

  @override
  Future<StudentLiveClassListResponse> listLiveClasses({String? programId}) async {
    return const StudentLiveClassListResponse(
      serverTimeWita: '2026-12-26T18:00:00.000+08:00',
      witaDate: '2026-12-26',
      upcoming: [],
      archived: [],
    );
  }
}

void main() {
  testWidgets(
    'MOB-01 & MOB-02: registrasi mempertahankan isian saat email duplikat lalu menuju MOB-03 PENDING (AC-001, AC-002)',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final storage = InMemoryAuthStorage();
      final repo = FakeAuthRepository(
        registerHandler: (email) async {
          if (email == 'aktif@example.com') {
            throw const ApiException(
              statusCode: 409,
              errorCode: 'EMAIL_ALREADY_REGISTERED',
              message: 'Alamat email sudah terdaftar di sistem.',
              fieldErrors: {'email': 'Alamat email ini sudah terdaftar.'},
            );
          }
          return AuthRegisterResult(
            message: 'Pendaftaran berhasil.',
            adminWhatsappNumber: '6281234567890',
            user: StudentUser(
              id: 'st-2',
              fullName: 'Dewi Lestari',
              email: email,
              phone: '081234567899',
              role: 'STUDENT',
              status: 'PENDING',
            ),
          );
        },
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(storage),
            authRepositoryProvider.overrideWithValue(repo),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Mulai di MOB-01
      expect(find.text('Edunexa Home'), findsOneWidget);
      final loginBtnSize = tester.getSize(find.widgetWithText(ElevatedButton, 'Masuk'));
      expect(loginBtnSize.height, greaterThanOrEqualTo(48));

      // Buka MOB-02
      await tester.tap(find.text('Belum punya akun? Daftar'));
      await tester.pumpAndSettle();
      expect(find.text('Buat Akun Edunexa Home'), findsOneWidget);

      // Isi form dengan email duplikat
      await tester.enterText(find.widgetWithText(TextFormField, 'Nama Lengkap'), 'Dewi Lestari');
      await tester.enterText(find.widgetWithText(TextFormField, 'Alamat Email'), 'aktif@example.com');
      await tester.enterText(find.widgetWithText(TextFormField, 'Nomor HP / WhatsApp'), '081234567899');
      await tester.enterText(find.widgetWithText(TextFormField, 'Kata Sandi'), 'password123');

      // Pilih Program IELTS
      final dropdown = find.byType(DropdownButtonFormField<String>);
      await tester.ensureVisible(dropdown);
      await tester.tap(dropdown);
      await tester.pumpAndSettle();
      await tester.tap(find.text('IELTS').last);
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.widgetWithText(ElevatedButton, 'Daftar'));
      await tester.tap(find.widgetWithText(ElevatedButton, 'Daftar'));
      await tester.pumpAndSettle();

      // AC-002: Error email tampil sementara isian Nama & HP tetap dipertahankan
      expect(find.text('Alamat email ini sudah terdaftar.'), findsOneWidget);
      expect(find.text('Dewi Lestari'), findsOneWidget);
      expect(find.text('081234567899'), findsOneWidget);

      // Ganti email lalu kirim ulang -> masuk MOB-03 PENDING tanpa Bottom Nav
      await tester.enterText(find.widgetWithText(TextFormField, 'Alamat Email'), 'baru@example.com');
      await tester.ensureVisible(find.widgetWithText(ElevatedButton, 'Daftar'));
      await tester.tap(find.widgetWithText(ElevatedButton, 'Daftar'));
      await tester.pumpAndSettle();

      expect(find.text('Akun Menunggu Verifikasi Admin'), findsOneWidget);
      expect(find.byType(NavigationBar), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'MOB-03 REJECTED menampilkan alasan penolakan & tombol Daftar Ulang prefill email (AC-003)',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final storage = InMemoryAuthStorage();
      final repo = FakeAuthRepository(
        loginHandler: (email, _) async => AuthLoginResult(
          accountBlocked: true,
          accessToken: null,
          refreshToken: null,
          adminWhatsappNumber: '6281234567890',
          user: StudentUser(
            id: 'st-rej',
            fullName: 'Siti',
            email: email,
            phone: '081234567890',
            role: 'STUDENT',
            status: 'REJECTED',
            rejectionReason: 'Belum terdaftar sebagai peserta kelas aktif',
          ),
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authStorageProvider.overrideWithValue(storage),
            authRepositoryProvider.overrideWithValue(repo),
          ],
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.widgetWithText(TextFormField, 'Alamat Email'), 'siti@example.com');
      await tester.enterText(find.widgetWithText(TextFormField, 'Kata Sandi'), 'password123');
      await tester.tap(find.widgetWithText(ElevatedButton, 'Masuk'));
      await tester.pumpAndSettle();

      expect(find.text('Pendaftaran Akun Ditolak'), findsOneWidget);
      expect(find.text('Belum terdaftar sebagai peserta kelas aktif'), findsOneWidget);
      expect(find.byType(NavigationBar), findsNothing);

      // Ketuk Daftar Ulang -> MOB-02 dengan email prefilled
      await tester.tap(find.text('Daftar Ulang'));
      await tester.pumpAndSettle();
      expect(find.text('Buat Akun Edunexa Home'), findsOneWidget);
      expect(find.text('siti@example.com'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'Login Murid Aktif -> Beranda 4 Tab -> Profil MOB-16 -> Forced Kick-Out ke MOB-03 Dinonaktifkan (AC-004)',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final storage = InMemoryAuthStorage();
      final repo = FakeAuthRepository();

      final container = ProviderContainer(
        overrides: [
          authStorageProvider.overrideWithValue(storage),
          authRepositoryProvider.overrideWithValue(repo),
          liveClassRepositoryProvider.overrideWithValue(
            _DefaultHomeFakeLiveClassRepository(),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      // Login sebagai Murid Aktif
      await tester.enterText(find.widgetWithText(TextFormField, 'Alamat Email'), 'budi@example.com');
      await tester.enterText(find.widgetWithText(TextFormField, 'Kata Sandi'), 'password123');
      await tester.tap(find.widgetWithText(ElevatedButton, 'Masuk'));
      await tester.pumpAndSettle();

      // Beranda (MOB-04) dengan nama asli, 2 program aktif, dan 4 tab
      expect(find.text('Halo, Budi Santoso'), findsOneWidget);
      expect(find.text('SMA'), findsOneWidget);
      expect(find.text('IELTS'), findsOneWidget);
      expect(find.byType(NavigationBar), findsOneWidget);

      final ctaSize = tester.getSize(find.byKey(const Key('hero_open_materials_button')));
      expect(ctaSize.height, greaterThanOrEqualTo(48));

      // Buka Profil Murid (MOB-16) lewat avatar kanan atas
      await tester.tap(find.byKey(const Key('profile_avatar_button')));
      await tester.pumpAndSettle();
      expect(find.text('Profil Murid'), findsOneWidget);
      expect(find.text('budi@example.com'), findsOneWidget);
      expect(find.text('081234567890'), findsOneWidget);
      expect(find.text('Keluar (Logout)'), findsOneWidget);

      // AC-004: Simulasi forced kick-out 403 ACCOUNT_DEACTIVATED
      container
          .read(forcedKickOutControllerProvider)
          .add(ForcedKickOutReason.accountDeactivated);
      await tester.pumpAndSettle();

      expect(find.text('Akun Anda Dinonaktifkan'), findsOneWidget);
      expect(find.byType(NavigationBar), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
}
