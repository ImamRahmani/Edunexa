import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../../app/router.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/status_badge.dart';

/// Kerangka Beranda Murid (fondasi MOB-04 untuk TASK-005).
/// Mengunci guardrails design.md: tanpa ikon lonceng, tanpa search bar global, tanpa rating bintang.
class FoundationHomeScreen extends StatefulWidget {
  const FoundationHomeScreen({super.key});

  @override
  State<FoundationHomeScreen> createState() => _FoundationHomeScreenState();
}

class _FoundationHomeScreenState extends State<FoundationHomeScreen> {
  String _statePreview = 'ready';

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return ListView(
      padding: const EdgeInsets.all(AppSpacing.md),
      children: [
        // Header sapaan + avatar 48x48dp (tanpa ikon lonceng sesuai design.md)
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Halo, Murid Edunexa', style: textTheme.headlineMedium),
                  const SizedBox(height: 2),
                  Text(
                    'Siap belajar terarah hari ini? (WITA)',
                    style: textTheme.bodyMedium,
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            SizedBox(
              width: AppSpacing.minTouchTarget,
              height: AppSpacing.minTouchTarget,
              child: Material(
                color: AppColors.primary50,
                shape: const CircleBorder(),
                child: InkWell(
                  customBorder: const CircleBorder(),
                  onTap: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Profil Murid (MOB-16) akan diaktifkan pada Milestone 2.'),
                      ),
                    );
                  },
                  child: const Center(
                    child: Icon(
                      Icons.person_rounded,
                      color: AppColors.primary500,
                      semanticLabel: 'Profil Murid',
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
              _ProgramChip(label: 'SMA'),
              const SizedBox(width: AppSpacing.sm),
              _ProgramChip(label: 'IELTS'),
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
                variant: StatusBadgeVariant.neutral,
                label: 'Fondasi M1 · TASK-005',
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
                'Akses materi video, ringkasan PDF, latihan soal, dan jadwal Live Class WITA.',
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

        // Pratinjau Komponen Reusable UI States
        Text('Standar Komponen UI States', style: textTheme.titleLarge),
        const SizedBox(height: AppSpacing.sm),
        const Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            StatusBadge(variant: StatusBadgeVariant.success, label: 'Lulus >= 60%'),
            StatusBadge(variant: StatusBadgeVariant.danger, label: 'Perlu Diperbaiki'),
            StatusBadge(variant: StatusBadgeVariant.live, label: 'LIVE'),
            StatusBadge(variant: StatusBadgeVariant.warning, label: 'Menunggu'),
            StatusBadge(variant: StatusBadgeVariant.neutral, label: 'Arsip'),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ChoiceChip(
              label: const Text('Siap'),
              selected: _statePreview == 'ready',
              onSelected: (_) => setState(() => _statePreview = 'ready'),
            ),
            ChoiceChip(
              label: const Text('Memuat'),
              selected: _statePreview == 'loading',
              onSelected: (_) => setState(() => _statePreview = 'loading'),
            ),
            ChoiceChip(
              label: const Text('Kosong'),
              selected: _statePreview == 'empty',
              onSelected: (_) => setState(() => _statePreview = 'empty'),
            ),
            ChoiceChip(
              label: const Text('Error'),
              selected: _statePreview == 'error',
              onSelected: (_) => setState(() => _statePreview = 'error'),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.md),

        if (_statePreview == 'loading')
          const SkeletonCard(lines: 3)
        else if (_statePreview == 'empty')
          EmptyState(
            title: 'Belum ada materi terbit',
            description: 'Materi belajar akan tampil di sini setelah diterbitkan pengelola.',
            actionLabel: 'Kembali',
            onAction: () => setState(() => _statePreview = 'ready'),
          )
        else if (_statePreview == 'error')
          ErrorState(
            message: 'Koneksi ke server terputus. Periksa internet Anda lalu coba lagi.',
            onRetry: () => setState(() => _statePreview = 'ready'),
          )
        else
          Card(
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Design System Siap Digunakan', style: textTheme.titleMedium),
                  const SizedBox(height: 6),
                  Text(
                    'Tema Royal Indigo, tipografi Plus Jakarta Sans, touch target >= 48dp, dan navigasi 4 tab aktif tanpa overflow pada lebar 360px.',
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
