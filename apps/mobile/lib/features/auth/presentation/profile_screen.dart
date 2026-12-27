import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/soft_surface.dart';
import '../../../core/widgets/status_badge.dart';
import 'auth_controller.dart';

/// MOB-16 — Profil Murid (FR-004), mengadaptasi gaya bersih Layar 10 EduLearn tanpa gamifikasi/streak.
class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _loggingOut = false;

  String _initials(String name) {
    final parts =
        name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return 'M';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first.substring(0, 1)}${parts[1].substring(0, 1)}'
        .toUpperCase();
  }

  Future<void> _confirmLogout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Keluar dari Akun?'),
        content: const Text(
          'Anda perlu masuk kembali untuk mengakses materi dan latihan.',
        ),
        actions: [
          TextButton(
            style: TextButton.styleFrom(
              minimumSize: const Size(
                AppSpacing.minTouchTarget,
                AppSpacing.minTouchTarget,
              ),
            ),
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.dangerIcon,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Ya, Keluar'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    setState(() => _loggingOut = true);
    try {
      await ref.read(authControllerProvider.notifier).logout();
    } finally {
      if (mounted) {
        setState(() => _loggingOut = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final authState = ref.watch(authControllerProvider);
    final user = authState.user;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Profil Murid'),
        leading: IconButton(
          tooltip: 'Kembali',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: FadeSlideEntrance(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, 12, AppSpacing.md, 28),
            children: [
              // Header profil terbuka bersih ala Layar 10 EduLearn
              Column(
                children: [
                  Container(
                    width: 84,
                    height: 84,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFF6366F1), AppColors.primary600],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 3),
                      boxShadow: AppColors.shadowPrimary,
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      _initials(user?.fullName ?? 'Murid'),
                      style: const TextStyle(
                        fontSize: 28,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    user?.fullName ?? 'Murid Edunexa',
                    textAlign: TextAlign.center,
                    style: textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 6),
                  const StatusBadge(
                    variant: StatusBadgeVariant.success,
                    label: 'Akun Aktif',
                  ),
                  if (user != null && user.activePrograms.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 8,
                      runSpacing: 8,
                      children: user.activePrograms
                          .map((p) => ProgramTagPill(label: p.name))
                          .toList(),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 24),

              // Kartu Informasi Akun bersih
              SoftCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _InfoRow(
                      icon: Icons.mail_outline_rounded,
                      iconBg: AppColors.categoryBlueBg,
                      iconColor: AppColors.categoryBlueIcon,
                      label: 'Email',
                      value: user?.email ?? '—',
                    ),
                    const Divider(height: 24),
                    _InfoRow(
                      icon: Icons.phone_android_rounded,
                      iconBg: AppColors.categoryPinkBg,
                      iconColor: AppColors.categoryPinkIcon,
                      label: 'Nomor HP / WhatsApp',
                      value: (user?.phone != null && user!.phone!.isNotEmpty)
                          ? user.phone!
                          : '—',
                    ),
                    if (user == null || user.activePrograms.isEmpty) ...[
                      const Divider(height: 24),
                      _InfoRow(
                        icon: Icons.layers_outlined,
                        iconBg: AppColors.categoryPurpleBg,
                        iconColor: AppColors.categoryPurpleIcon,
                        label: 'Program Aktif',
                        value: 'Belum ditetapkan Admin',
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 20),

              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.dangerText,
                  backgroundColor: AppColors.surface,
                  side: BorderSide(
                    color: AppColors.dangerIcon.withValues(alpha: 0.35),
                  ),
                  minimumSize: const Size(
                    double.infinity,
                    AppSpacing.minTouchTarget,
                  ),
                ),
                icon: const Icon(Icons.logout_rounded, size: 20),
                label: Text(_loggingOut ? 'Keluar...' : 'Keluar (Logout)'),
                onPressed: _loggingOut ? null : _confirmLogout,
              ),
              const SizedBox(height: 14),

              Text(
                'Zona waktu acuan jadwal & kuota: WITA (UTC+8)',
                textAlign: TextAlign.center,
                style: textTheme.labelSmall,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: iconBg,
            borderRadius: BorderRadius.circular(12),
          ),
          child: ExcludeSemantics(
            child: Icon(icon, size: 20, color: iconColor),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: textTheme.labelSmall),
              const SizedBox(height: 2),
              Text(
                value,
                style: textTheme.bodyLarge?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
