import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../data/auth_repository.dart';
import '../data/auth_storage.dart';
import '../domain/auth_models.dart';

class AuthController extends Notifier<AuthState> {
  StreamSubscription<ForcedKickOutReason>? _kickOutSub;

  @override
  AuthState build() {
    final kickOutController = ref.watch(forcedKickOutControllerProvider);
    _kickOutSub?.cancel();
    _kickOutSub = kickOutController.stream.listen(handleForcedKickOut);
    ref.onDispose(() {
      _kickOutSub?.cancel();
    });

    Future.microtask(bootstrap);
    return const AuthState.initializing();
  }

  Future<void> bootstrap() async {
    final storage = ref.read(authStorageProvider);
    final repo = ref.read(authRepositoryProvider);

    final accessToken = await storage.getAccessToken();
    final cachedWa = await storage.getAdminWhatsappNumber() ?? '';

    if (accessToken == null || accessToken.isEmpty) {
      state = const AuthState.unauthenticated();
      return;
    }

    try {
      final me = await repo.getMe();
      await storage.saveAdminWhatsappNumber(me.adminWhatsappNumber);

      if (me.user.role != 'STUDENT') {
        await storage.clearTokens();
        state = const AuthState.unauthenticated(
          noticeMessage: 'Aplikasi Android hanya untuk akun Murid Edunexa.',
        );
        return;
      }

      if (me.user.status != 'ACTIVE') {
        await storage.clearTokens();
        state = AuthState.blocked(
          user: me.user,
          adminWhatsappNumber: me.adminWhatsappNumber.isNotEmpty
              ? me.adminWhatsappNumber
              : cachedWa,
        );
        return;
      }

      state = AuthState.authenticated(
        user: me.user,
        adminWhatsappNumber: me.adminWhatsappNumber.isNotEmpty
            ? me.adminWhatsappNumber
            : cachedWa,
      );
    } on ApiException catch (e) {
      if (e.statusCode == 403 && e.errorCode == 'ACCOUNT_DEACTIVATED') {
        await handleForcedKickOut(ForcedKickOutReason.accountDeactivated);
        return;
      }
      await storage.clearTokens();
      state = const AuthState.unauthenticated();
    } catch (_) {
      await storage.clearTokens();
      state = const AuthState.unauthenticated();
    }
  }

  Future<void> login({
    required String email,
    required String password,
  }) async {
    final storage = ref.read(authStorageProvider);
    final repo = ref.read(authRepositoryProvider);

    final result = await repo.login(email: email, password: password);

    if (result.user.role != 'STUDENT') {
      await storage.clearTokens();
      throw const ApiException(
        statusCode: 403,
        errorCode: 'MOBILE_ROLE_NOT_ALLOWED',
        message: 'Akun Admin dan Tentor hanya dapat masuk melalui Panel Web.',
      );
    }

    await storage.saveAdminWhatsappNumber(result.adminWhatsappNumber);

    // Kesepakatan Teknis #2: Murid non-aktif (PENDING / REJECTED / DEACTIVATED) -> MOB-03
    if (result.accountBlocked ||
        result.user.status != 'ACTIVE' ||
        result.accessToken == null ||
        result.refreshToken == null) {
      await storage.clearTokens();
      state = AuthState.blocked(
        user: result.user,
        adminWhatsappNumber: result.adminWhatsappNumber,
      );
      return;
    }

    await storage.saveTokens(
      accessToken: result.accessToken!,
      refreshToken: result.refreshToken!,
    );

    state = AuthState.authenticated(
      user: result.user,
      adminWhatsappNumber: result.adminWhatsappNumber,
    );
  }

  Future<void> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required String requestedProgramId,
  }) async {
    final storage = ref.read(authStorageProvider);
    final repo = ref.read(authRepositoryProvider);

    final result = await repo.register(
      fullName: fullName,
      email: email,
      phone: phone,
      password: password,
      requestedProgramId: requestedProgramId,
    );

    await storage.clearTokens();
    await storage.saveAdminWhatsappNumber(result.adminWhatsappNumber);

    state = AuthState.blocked(
      user: result.user,
      adminWhatsappNumber: result.adminWhatsappNumber,
    );
  }

  Future<void> refreshProfile() async {
    if (state.status != AuthStatus.authenticated) return;
    final repo = ref.read(authRepositoryProvider);
    final storage = ref.read(authStorageProvider);

    final me = await repo.getMe();
    await storage.saveAdminWhatsappNumber(me.adminWhatsappNumber);

    if (me.user.status != 'ACTIVE') {
      await storage.clearTokens();
      state = AuthState.blocked(
        user: me.user,
        adminWhatsappNumber: me.adminWhatsappNumber,
      );
      return;
    }

    state = AuthState.authenticated(
      user: me.user,
      adminWhatsappNumber: me.adminWhatsappNumber,
    );
  }

  Future<void> logout() async {
    final storage = ref.read(authStorageProvider);
    final repo = ref.read(authRepositoryProvider);

    try {
      if (state.status == AuthStatus.authenticated) {
        await repo.logout();
      }
    } catch (_) {
      // Tetap bersihkan sesi lokal meskipun server menolak token lama
    } finally {
      await storage.clearTokens();
      state = const AuthState.unauthenticated();
    }
  }

  void returnToLogin() {
    state = const AuthState.unauthenticated();
  }

  void clearNotice() {
    if (state.status == AuthStatus.unauthenticated && state.noticeMessage != null) {
      state = const AuthState.unauthenticated();
    }
  }

  Future<void> handleForcedKickOut(ForcedKickOutReason reason) async {
    final storage = ref.read(authStorageProvider);
    await storage.clearTokens();

    if (reason == ForcedKickOutReason.accountDeactivated) {
      final cachedWa = state.adminWhatsappNumber.isNotEmpty
          ? state.adminWhatsappNumber
          : (await storage.getAdminWhatsappNumber() ?? '');

      final deactivatedUser = (state.user ??
              const StudentUser(
                id: '',
                fullName: 'Murid Edunexa',
                email: '',
                role: 'STUDENT',
                status: 'DEACTIVATED',
              ))
          .copyWith(status: 'DEACTIVATED');

      state = AuthState.blocked(
        user: deactivatedUser,
        adminWhatsappNumber: cachedWa,
      );
      return;
    }

    state = const AuthState.unauthenticated(
      noticeMessage: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
    );
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);
