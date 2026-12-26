import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../app/router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../live_class/data/live_class_repository.dart';
import '../../live_class/domain/live_class_models.dart';
import '../../live_class/presentation/live_class_list_screen.dart';
import '../../quiz/domain/quiz_models.dart';
import '../../quiz/presentation/quiz_list_screen.dart';

/// MOB-04 — Beranda Murid Penuh (FEAT-001 s.d. FEAT-005).
/// Guardrails: tanpa ikon lonceng, tanpa search bar global, tanpa rating bintang,
/// tanpa emoji struktural, 100% Bahasa Indonesia baku + acuan WITA.
class StudentHomeScreen extends ConsumerStatefulWidget {
  const StudentHomeScreen({super.key});

  @override
  ConsumerState<StudentHomeScreen> createState() => _StudentHomeScreenState();
}

class _StudentHomeScreenState extends ConsumerState<StudentHomeScreen> {
  bool _loading = true;
  String? _error;
  StudentHomeSummary? _summary;

  @override
  void initState() {
    super.initState();
    _loadHome();
  }

  Future<void> _loadHome() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final summary = await ref.read(liveClassRepositoryProvider).getHomeSummary();
      if (!mounted) return;
      setState(() {
        _summary = summary;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat ringkasan beranda. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  String _initials(String name) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'M';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first.substring(0, 1)}${parts[1].substring(0, 1)}'
        .toUpperCase();
  }

  Future<void> _openQuizListTab(int tabIndex) async {
    ref.read(quizListTargetTabProvider.notifier).selectTab(tabIndex);
    context.go(AppRoutes.quizzes);
  }

  Future<void> _openQuizPackage(String packageId) async {
    await context.push('/quizzes/$packageId');
    if (!mounted) return;
    _loadHome();
  }

  Future<void> _resumeInProgressQuiz(HomeInProgressAttempt attempt) async {
    await context.push(
      '/quizzes/${attempt.packageId}/take',
      extra: QuizTakingRouteArgs(packageId: attempt.packageId),
    );
    if (!mounted) return;
    _loadHome();
  }

  Future<void> _joinZoom(StudentLiveClassItem item) async {
    final rawUrl = item.zoomUrl;
    if (!item.canJoin || rawUrl == null || rawUrl.isEmpty) return;

    final uri = Uri.tryParse(rawUrl);
    if (uri == null) return;

    try {
      final launched = await ref.read(zoomLauncherProvider)(uri);
      if (!launched && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Tidak dapat membuka aplikasi Zoom. Buka tab Live Class untuk menyalin Meeting ID.',
            ),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Gagal membuka tautan Zoom. Buka tab Live Class untuk menyalin Meeting ID.',
          ),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  Future<void> _copyToClipboard(String label, String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label berhasil disalin.'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(authControllerProvider).user;
    final displayName = _summary?.studentName.isNotEmpty == true
        ? _summary!.studentName
        : (authUser?.fullName.isNotEmpty == true ? authUser!.fullName : 'Murid Edunexa');
    final activePrograms = _summary != null && _summary!.activePrograms.isNotEmpty
        ? _summary!.activePrograms
        : (authUser?.activePrograms ?? const []);

    return RefreshIndicator(
      color: AppColors.primary500,
      onRefresh: _loadHome,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.md,
          AppSpacing.md,
          AppSpacing.md,
          AppSpacing.lg,
        ),
        children: [
          // 1. Header sapaan + Avatar Profil 48x48dp (tanpa ikon lonceng)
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

          // 2. Baris chip Program Aktif (pengganti Search Bar)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                Text('Program Aktif:', style: textTheme.labelSmall),
                const SizedBox(width: AppSpacing.sm),
                if (activePrograms.isEmpty)
                  const _HomeProgramChip(label: 'Belum ditetapkan')
                else
                  ...activePrograms.map(
                    (program) => Padding(
                      padding: const EdgeInsets.only(right: AppSpacing.sm),
                      child: _HomeProgramChip(label: program.name),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          // 3. Hero Banner Dinamis (3 Prioritas)
          if (_loading)
            const SkeletonCard(lines: 4)
          else if (_error != null)
            ErrorState(
              title: 'Gagal Memuat Beranda',
              message: _error!,
              onRetry: _loadHome,
            )
          else ...[
            _buildHeroBanner(context, _summary!),
            const SizedBox(height: AppSpacing.lg),

            // 4. 4 Pintasan Bulat Pastel Sebaris (Materi, Latihan, Live Class, Riwayat)
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _HomeShortcutItem(
                  itemKey: const Key('shortcut_materi'),
                  label: 'Materi',
                  icon: Icons.menu_book_rounded,
                  bg: AppColors.categoryBlueBg,
                  iconColor: AppColors.categoryBlueIcon,
                  onTap: () => context.go(AppRoutes.materials),
                ),
                _HomeShortcutItem(
                  itemKey: const Key('shortcut_latihan'),
                  label: 'Latihan',
                  icon: Icons.assignment_rounded,
                  bg: AppColors.categoryPinkBg,
                  iconColor: AppColors.categoryPinkIcon,
                  onTap: () => _openQuizListTab(0),
                ),
                _HomeShortcutItem(
                  itemKey: const Key('shortcut_live_class'),
                  label: 'Live Class',
                  icon: Icons.videocam_rounded,
                  bg: AppColors.categoryYellowBg,
                  iconColor: AppColors.categoryYellowIcon,
                  onTap: () => context.go(AppRoutes.liveClasses),
                ),
                _HomeShortcutItem(
                  itemKey: const Key('shortcut_riwayat'),
                  label: 'Riwayat',
                  icon: Icons.history_rounded,
                  bg: AppColors.categoryPurpleBg,
                  iconColor: AppColors.categoryPurpleIcon,
                  onTap: () => _openQuizListTab(1),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),

            // 5. Paket Latihan Terbaru (Grid 2 Kolom, maks 4 kartu, tanpa rating bintang)
            _SectionHeaderRow(
              title: 'Paket Latihan Terbaru',
              actionLabel: 'Lihat Semua',
              onActionTap: () => _openQuizListTab(0),
            ),
            const SizedBox(height: AppSpacing.sm),
            _buildLatestQuizGrid(context, _summary!.latestQuizPackages),
            const SizedBox(height: AppSpacing.lg),

            // 6. 1 Kartu Live Class Terdekat (WITA)
            _SectionHeaderRow(
              title: 'Live Class Terdekat (WITA)',
              actionLabel: 'Lihat Semua',
              onActionTap: () => context.go(AppRoutes.liveClasses),
            ),
            const SizedBox(height: AppSpacing.sm),
            if (_summary!.nearestLiveClass != null)
              StudentLiveClassCard(
                item: _summary!.nearestLiveClass!,
                showJoinControls: true,
                onJoinTap: () => _joinZoom(_summary!.nearestLiveClass!),
                onCopyTap: _copyToClipboard,
              )
            else
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: const BoxDecoration(
                          color: AppColors.categoryYellowBg,
                          shape: BoxShape.circle,
                        ),
                        child: const ExcludeSemantics(
                          child: Icon(
                            Icons.videocam_off_rounded,
                            color: AppColors.categoryYellowIcon,
                            size: 22,
                          ),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Belum ada jadwal Live Class mendatang',
                              style: textTheme.titleSmall,
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'Jadwal sesi Zoom baru untuk Program aktif Anda akan muncul di sini.',
                              style: textTheme.bodySmall?.copyWith(
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }

  Widget _buildHeroBanner(BuildContext context, StudentHomeSummary summary) {
    // Prioritas 1: Lanjutkan Latihan Tertunda -> MOB-12
    if (summary.heroPriority == HomeHeroPriority.resumeQuiz &&
        summary.inProgressAttempt != null) {
      final attempt = summary.inProgressAttempt!;
      return _HeroBannerContainer(
        badge: const StatusBadge(
          variant: StatusBadgeVariant.warning,
          label: 'Sedang Dikerjakan',
        ),
        title: 'Lanjutkan Latihan Tertunda',
        subtitle:
            '${attempt.packageTitle} · ${attempt.answeredCount}/${attempt.questionCount} soal terjawab',
        ctaKey: const Key('hero_resume_quiz_button'),
        ctaLabel: 'Lanjutkan',
        ctaIcon: Icons.play_arrow_rounded,
        onTap: () => _resumeInProgressQuiz(attempt),
      );
    }

    // Prioritas 2: Live Class H-15 mnt / LIVE -> Gabung Zoom
    if (summary.heroPriority == HomeHeroPriority.liveClass &&
        summary.activeLiveClass != null) {
      final live = summary.activeLiveClass!;
      return _HeroBannerContainer(
        badge: StatusBadge(
          variant: live.status == LiveClassStatus.live
              ? StatusBadgeVariant.live
              : StatusBadgeVariant.success,
          label: live.status == LiveClassStatus.live ? 'LIVE' : 'Dibuka H-15 Mnt',
        ),
        title: live.title,
        subtitle: '${live.programName} · ${live.timeRangeWita} · ${live.instructorName}',
        ctaKey: const Key('hero_join_zoom_button'),
        ctaLabel: 'Gabung Zoom',
        ctaIcon: Icons.videocam_rounded,
        onTap: () => _joinZoom(live),
      );
    }

    // Prioritas 3 (Default): Belajar Terarah -> MOB-05
    return _HeroBannerContainer(
      badge: const StatusBadge(
        variant: StatusBadgeVariant.success,
        label: 'Akun Aktif · Edunexa Home',
      ),
      title: 'Belajar Terarah Bersama Edunexa',
      subtitle:
          'Akses materi video, ringkasan PDF, latihan soal, dan jadwal Live Class WITA sesuai Program aktif Anda.',
      ctaKey: const Key('hero_open_materials_button'),
      ctaLabel: 'Buka Materi',
      ctaIcon: Icons.arrow_forward_rounded,
      onTap: () => context.go(AppRoutes.materials),
    );
  }

  Widget _buildLatestQuizGrid(
    BuildContext context,
    List<HomeQuizPackageCard> packages,
  ) {
    final textTheme = Theme.of(context).textTheme;
    if (packages.isEmpty) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: const BoxDecoration(
                  color: AppColors.categoryPinkBg,
                  shape: BoxShape.circle,
                ),
                child: const ExcludeSemantics(
                  child: Icon(
                    Icons.assignment_outlined,
                    color: AppColors.categoryPinkIcon,
                    size: 22,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Belum ada paket latihan terbit',
                      style: textTheme.titleSmall,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Paket latihan terbaru untuk Program aktif Anda akan muncul di sini.',
                      style: textTheme.bodySmall?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }

    final limited = packages.take(4).toList();
    final rows = <Widget>[];
    for (var i = 0; i < limited.length; i += 2) {
      final left = limited[i];
      final right = i + 1 < limited.length ? limited[i + 1] : null;
      rows.add(
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: _LatestQuizCard(
                  pkg: left,
                  colorIndex: i,
                  onTap: () => _openQuizPackage(left.id),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: right != null
                    ? _LatestQuizCard(
                        pkg: right,
                        colorIndex: i + 1,
                        onTap: () => _openQuizPackage(right.id),
                      )
                    : const SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
      if (i + 2 < limited.length) {
        rows.add(const SizedBox(height: AppSpacing.sm));
      }
    }

    return Column(children: rows);
  }
}

class _HeroBannerContainer extends StatelessWidget {
  const _HeroBannerContainer({
    required this.badge,
    required this.title,
    required this.subtitle,
    required this.ctaKey,
    required this.ctaLabel,
    required this.ctaIcon,
    required this.onTap,
  });

  final Widget badge;
  final String title;
  final String subtitle;
  final Key ctaKey;
  final String ctaLabel;
  final IconData ctaIcon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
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
          badge,
          const SizedBox(height: AppSpacing.md),
          Text(
            title,
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              height: 1.35,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            subtitle,
            style: TextStyle(
              fontSize: 14,
              height: 1.5,
              color: Colors.white.withValues(alpha: 0.92),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          ElevatedButton.icon(
            key: ctaKey,
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.white,
              foregroundColor: AppColors.primary500,
              minimumSize: const Size(140, AppSpacing.minTouchTarget),
            ),
            onPressed: onTap,
            icon: Icon(ctaIcon, size: 18),
            label: Text(ctaLabel),
          ),
        ],
      ),
    );
  }
}

class _SectionHeaderRow extends StatelessWidget {
  const _SectionHeaderRow({
    required this.title,
    required this.actionLabel,
    required this.onActionTap,
  });

  final String title;
  final String actionLabel;
  final VoidCallback onActionTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: textTheme.titleMedium,
          ),
        ),
        TextButton(
          style: TextButton.styleFrom(
            minimumSize: const Size(
              AppSpacing.minTouchTarget,
              AppSpacing.minTouchTarget,
            ),
            foregroundColor: AppColors.primary500,
            padding: const EdgeInsets.symmetric(horizontal: 8),
          ),
          onPressed: onActionTap,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                actionLabel,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(width: 2),
              const ExcludeSemantics(
                child: Icon(Icons.arrow_forward_rounded, size: 15),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _LatestQuizCard extends StatelessWidget {
  const _LatestQuizCard({
    required this.pkg,
    required this.colorIndex,
    required this.onTap,
  });

  final HomeQuizPackageCard pkg;
  final int colorIndex;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final (bg, iconColor) = switch (colorIndex % 4) {
      0 => (AppColors.categoryBlueBg, AppColors.categoryBlueIcon),
      1 => (AppColors.categoryPinkBg, AppColors.categoryPinkIcon),
      2 => (AppColors.categoryYellowBg, AppColors.categoryYellowIcon),
      _ => (AppColors.categoryPurpleBg, AppColors.categoryPurpleIcon),
    };

    final timerText =
        pkg.durationMinutes != null ? '${pkg.durationMinutes} Mnt' : 'Tanpa Timer';

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('home_quiz_card_${pkg.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: bg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: ExcludeSemantics(
                      child: Icon(
                        Icons.assignment_rounded,
                        size: 20,
                        color: iconColor,
                      ),
                    ),
                  ),
                  Flexible(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primary50,
                        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                      ),
                      child: Text(
                        pkg.programName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primary600,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                pkg.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  height: 1.35,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                '${pkg.questionCount} Soal · $timerText',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                ),
              ),
              const Spacer(),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                decoration: BoxDecoration(
                  color: pkg.remainingQuotaToday > 0
                      ? AppColors.canvas
                      : AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  pkg.hasInProgressAttempt
                      ? 'Sedang Dikerjakan'
                      : 'Kuota ${pkg.remainingQuotaToday}/${pkg.dailyQuotaLimit} WITA',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: pkg.hasInProgressAttempt
                        ? AppColors.primary600
                        : (pkg.remainingQuotaToday > 0
                            ? AppColors.textSecondary
                            : AppColors.dangerText),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HomeProgramChip extends StatelessWidget {
  const _HomeProgramChip({required this.label});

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

class _HomeShortcutItem extends StatelessWidget {
  const _HomeShortcutItem({
    required this.itemKey,
    required this.label,
    required this.icon,
    required this.bg,
    required this.iconColor,
    required this.onTap,
  });

  final Key itemKey;
  final String label;
  final IconData icon;
  final Color bg;
  final Color iconColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        key: itemKey,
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
