import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../app/router.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/presentation/auth_controller.dart';

/// Kerangka Beranda Murid (MOB-04 sementara hingga TASK-020 agregasi penuh).
/// Mengunci guardrails design.md: tanpa ikon lonceng, tanpa search bar global, tanpa rating bintang.
class FoundationHomeScreen extends ConsumerWidget {
  const FoundationHomeScreen({super.key});

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return 'M';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first.substring(0, 1)}${parts[1].substring(0, 1)}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final textTheme = Theme.of(context).textTheme;
    final authState = ref.watch(authControllerProvider);
    final user = authState.user;
    final displayName = user?.fullName.isNotEmpty == true ? user!.fullName : 'Murid Edunexa';
    final activePrograms = user?.activePrograms ?? const [];

    return ListView(
      padding: const EdgeInsets.all(AppSpacing.md),
      children: [
        // Header sapaan + avatar 48x48dp menuju MOB-16 (tanpa ikon lonceng sesuai design.md)
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Halo, $displayName',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Siap belajar terarah hari ini? (WITA)',
                    style: textTheme.bodyMedium,
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Semantics(
              button: true,
              label: 'Buka Profil Murid',
              excludeSemantics: true,
              child: SizedBox(
                width: AppSpacing.minTouchTarget,
                height: AppSpacing.minTouchTarget,
                child: Material(
                  color: AppColors.primary50,
                  shape: const CircleBorder(),
                  child: InkWell(
                    key: const Key('profile_avatar_button'),
                    customBorder: const CircleBorder(),
                    onTap: () => context.push(AppRoutes.profile),
                    child: Center(
                      child: Text(
                        _initials(displayName),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary600,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.md),

        // Baris Program Aktif (pengganti Search Bar sesuai design.md)
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              Text('Program Aktif:', style: textTheme.labelSmall),
              const SizedBox(width: AppSpacing.sm),
              if (activePrograms.isEmpty)
                const _ProgramChip(label: 'Belum ditetapkan')
              else
                ...activePrograms.map(
                  (program) => Padding(
                    padding: const EdgeInsets.only(right: AppSpacing.sm),
                    child: _ProgramChip(label: program.name),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),

        // Hero Banner Royal Indigo (radius 20dp)
        Container(
          padding: const EdgeInsets.all(AppSpacing.lg),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [AppColors.primary500, AppColors.primary600],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.circular(AppSpacing.radiusHero),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const StatusBadge(
                variant: StatusBadgeVariant.success,
                label: 'Akun Aktif · Edunexa Home',
              ),
              const SizedBox(height: AppSpacing.md),
              const Text(
                'Belajar Terarah Bersama Edunexa',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  height: 1.35,
                  color: Colors.white,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                'Akses materi video, ringkasan PDF, latihan soal, dan jadwal Live Class WITA sesuai Program aktif Anda.',
                style: TextStyle(
                  fontSize: 14,
                  height: 1.5,
                  color: Colors.white.withValues(alpha: 0.9),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.white,
                  foregroundColor: AppColors.primary500,
                ),
                onPressed: () => context.go(AppRoutes.materials),
                child: const Text('Buka Materi'),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),

        // 4 Pintasan Bulat Pastel Sebaris (Materi, Latihan, Live Class, Riwayat)
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _ShortcutItem(
              label: 'Materi',
              icon: Icons.menu_book_rounded,
              bg: AppColors.categoryBlueBg,
              iconColor: AppColors.categoryBlueIcon,
              onTap: () => context.go(AppRoutes.materials),
            ),
            _ShortcutItem(
              label: 'Latihan',
              icon: Icons.assignment_rounded,
              bg: AppColors.categoryPinkBg,
              iconColor: AppColors.categoryPinkIcon,
              onTap: () => context.go(AppRoutes.quizzes),
            ),
            _ShortcutItem(
              label: 'Live Class',
              icon: Icons.videocam_rounded,
              bg: AppColors.categoryYellowBg,
              iconColor: AppColors.categoryYellowIcon,
              onTap: () => context.go(AppRoutes.liveClasses),
            ),
            _ShortcutItem(
              label: 'Riwayat',
              icon: Icons.history_rounded,
              bg: AppColors.categoryPurpleBg,
              iconColor: AppColors.categoryPurpleIcon,
              onTap: () => context.go(AppRoutes.quizzes),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.lg),

        Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Tahap Pengembangan Berikutnya', style: textTheme.titleMedium),
                const SizedBox(height: 6),
                Text(
                  'Katalog materi 4 tingkat, latihan soal dengan Smart Remediation, dan jadwal Live Class dinamis akan dilengkapi pada Milestone 3–5.',
                  style: textTheme.bodyMedium,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _ProgramChip extends StatelessWidget {
  const _ProgramChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.primary50,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
      ),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: AppColors.primary600,
        ),
      ),
    );
  }
}

class _ShortcutItem extends StatelessWidget {
  const _ShortcutItem({
    required this.label,
    required this.icon,
    required this.bg,
    required this.iconColor,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final Color bg;
  final Color iconColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: AppSpacing.minTouchTarget,
                height: AppSpacing.minTouchTarget,
                decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
                child: ExcludeSemantics(
                  child: Icon(icon, size: 24, color: iconColor),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
