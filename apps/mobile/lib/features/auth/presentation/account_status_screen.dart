import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../app/router.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/status_badge.dart';
import 'auth_controller.dart';

/// MOB-03 — Layar Status Akun tanpa Bottom Navigation Bar (FR-003, FR-004, AC-001, AC-003, AC-004).
/// Mendukung status: PENDING (Menunggu Persetujuan), REJECTED (Ditolak + alasan), DEACTIVATED (Dinonaktifkan).
class AccountStatusScreen extends ConsumerWidget {
  const AccountStatusScreen({super.key});

  String _sanitizeWaDigits(String raw) {
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    if (digits.startsWith('0')) {
      return '62${digits.substring(1)}';
    }
    return digits;
  }

  Future<void> _openWhatsapp(BuildContext context, String rawNumber) async {
    final digits = _sanitizeWaDigits(rawNumber);
    if (digits.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Nomor WhatsApp Admin belum tersedia.')),
      );
      return;
    }

    final uri = Uri.parse(
      'https://wa.me/$digits?text=${Uri.encodeComponent('Halo Admin Edunexa Home, saya ingin menanyakan status akun murid saya.')}',
    );

    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Tidak dapat membuka WhatsApp. Anda dapat menyalin nomor Admin di bawah.'),
        ),
      );
    }
  }

  Future<void> _copyAdminNumber(BuildContext context, String rawNumber) async {
    if (rawNumber.trim().isEmpty) return;
    await Clipboard.setData(ClipboardData(text: rawNumber.trim()));
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Nomor WhatsApp Admin ($rawNumber) berhasil disalin.')),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final textTheme = Theme.of(context).textTheme;
    final authState = ref.watch(authControllerProvider);
    final user = authState.user;
    final status = user?.status ?? 'PENDING';
    final rejectionReason = user?.rejectionReason?.trim();
    final adminWa = authState.adminWhatsappNumber;

    final (icon, iconBg, iconColor, badgeVariant, badgeLabel, title, description) =
        switch (status) {
          'REJECTED' => (
            Icons.cancel_outlined,
            AppColors.dangerBg,
            AppColors.dangerIcon,
            StatusBadgeVariant.danger,
            'Ditolak',
            'Pendaftaran Akun Ditolak',
            'Mohon periksa alasan penolakan dari Admin di bawah ini. Anda dapat mengajukan pendaftaran ulang menggunakan alamat email yang sama.',
          ),
          'DEACTIVATED' => (
            Icons.block_rounded,
            AppColors.neutralBg,
            AppColors.neutralIcon,
            StatusBadgeVariant.neutral,
            'Dinonaktifkan',
            'Akun Anda Dinonaktifkan',
            'Akses materi, latihan soal, dan jadwal Live Class sedang dihentikan oleh Admin Edunexa. Hubungi Admin untuk informasi lebih lanjut.',
          ),
          _ => (
            Icons.hourglass_top_rounded,
            AppColors.warningBg,
            AppColors.warningIcon,
            StatusBadgeVariant.warning,
            'Menunggu Persetujuan',
            'Akun Menunggu Verifikasi Admin',
            'Pendaftaran Anda telah diterima. Admin Edunexa akan memverifikasi data dan mengaktifkan Program belajar Anda terlebih dahulu.',
          ),
        };

    return Scaffold(
      backgroundColor: AppColors.canvas,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Center(
                        child: Container(
                          width: 68,
                          height: 68,
                          decoration: BoxDecoration(
                            color: iconBg,
                            shape: BoxShape.circle,
                          ),
                          child: ExcludeSemantics(
                            child: Icon(icon, size: 34, color: iconColor),
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      Center(
                        child: StatusBadge(
                          variant: badgeVariant,
                          label: badgeLabel,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        title,
                        textAlign: TextAlign.center,
                        style: textTheme.headlineMedium,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        description,
                        textAlign: TextAlign.center,
                        style: textTheme.bodyMedium,
                      ),

                      if (status == 'REJECTED' &&
                          rejectionReason != null &&
                          rejectionReason.isNotEmpty) ...[
                        const SizedBox(height: AppSpacing.md),
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: AppColors.dangerBg,
                            borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                            border: Border.all(
                              color: AppColors.dangerIcon.withValues(alpha: 0.35),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Alasan Penolakan dari Admin:',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.dangerText,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                rejectionReason,
                                style: const TextStyle(
                                  fontSize: 14,
                                  height: 1.45,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.dangerText,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],

                      const SizedBox(height: AppSpacing.lg),

                      if (status == 'REJECTED') ...[
                        ElevatedButton.icon(
                          icon: const Icon(Icons.refresh_rounded, size: 20),
                          label: const Text('Daftar Ulang'),
                          onPressed: () {
                            final prefillEmail = user?.email ?? '';
                            ref.read(authControllerProvider.notifier).returnToLogin();
                            final encoded = Uri.encodeQueryComponent(prefillEmail);
                            context.go('${AppRoutes.register}?email=$encoded');
                          },
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        OutlinedButton.icon(
                          icon: const Icon(Icons.chat_bubble_outline_rounded, size: 20),
                          label: const Text('Hubungi Admin via WhatsApp'),
                          onPressed: () => _openWhatsapp(context, adminWa),
                        ),
                      ] else ...[
                        ElevatedButton.icon(
                          icon: const Icon(Icons.chat_bubble_outline_rounded, size: 20),
                          label: const Text('Hubungi Admin via WhatsApp'),
                          onPressed: () => _openWhatsapp(context, adminWa),
                        ),
                      ],

                      if (adminWa.isNotEmpty) ...[
                        const SizedBox(height: AppSpacing.sm),
                        OutlinedButton.icon(
                          icon: const Icon(Icons.copy_rounded, size: 18),
                          label: Text('Salin Nomor Admin ($adminWa)'),
                          onPressed: () => _copyAdminNumber(context, adminWa),
                        ),
                      ],

                      const SizedBox(height: AppSpacing.sm),
                      TextButton(
                        style: TextButton.styleFrom(
                          minimumSize: const Size(
                            AppSpacing.minTouchTarget,
                            AppSpacing.minTouchTarget,
                          ),
                        ),
                        onPressed: () {
                          ref.read(authControllerProvider.notifier).returnToLogin();
                          context.go(AppRoutes.login);
                        },
                        child: Text(
                          status == 'REJECTED' ? 'Kembali ke Halaman Masuk' : 'Keluar',
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
