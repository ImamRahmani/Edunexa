import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../app/router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/edu_illustrations.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/soft_surface.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../live_class/data/live_class_repository.dart';
import '../../live_class/domain/live_class_models.dart';
import '../../live_class/presentation/live_class_list_screen.dart';
import '../../quiz/domain/quiz_models.dart';
import '../../quiz/presentation/quiz_list_screen.dart';

/// MOB-04 — Beranda Murid Penuh (FEAT-001 s.d. FEAT-005).
/// Mengadaptasi estetika EduLearn (Hero Banner bergrafis, 4 pintasan pastel, kartu 2 kolom ber-thumbnail)
/// dengan guardrail ketat: tanpa lonceng, tanpa search bar global, tanpa rating bintang, tanpa emoji struktural.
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
              'Tidak dapat membuka Zoom. Salin Meeting ID di tab Live Class.',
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
            'Gagal membuka tautan Zoom. Salin Meeting ID di tab Live Class.',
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
          AppSpacing.xl,
        ),
        children: [
          // 1. Header Sapaan Ringkas + Avatar Profil 48x48dp (tanpa ikon lonceng)
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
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
                    const SizedBox(height: 6),
                    // 2. Chip Program Aktif ringkas (pengganti Search Bar)
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          if (activePrograms.isEmpty)
                            const _HomeProgramChip(label: 'Program belum aktif')
                          else
                            ...activePrograms.map(
                              (program) => Padding(
                                padding: const EdgeInsets.only(right: 6),
                                child: _HomeProgramChip(label: program.name),
                              ),
                            ),
                        ],
                      ),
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
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: const LinearGradient(
                        colors: [AppColors.primary400, AppColors.primary600],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      boxShadow: AppColors.shadowPrimary,
                    ),
                    child: Material(
                      color: Colors.transparent,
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
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),

          // 3. Hero Banner Dinamis (3 Prioritas)
          if (_loading)
            const Column(
              children: [
                SkeletonCard(lines: 4),
                SizedBox(height: AppSpacing.md),
                SkeletonCard(lines: 3),
              ],
            )
          else if (_error != null)
            ErrorState(
              title: 'Gagal Memuat Beranda',
              message: _error!,
              onRetry: _loadHome,
            )
          else
            FadeSlideEntrance(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _buildHeroBanner(context, _summary!),
                  const SizedBox(height: 22),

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
                  const SizedBox(height: 22),

                  // 5. Paket Latihan Terbaru (Grid 2 Kolom ber-thumbnail pastel, tanpa rating bintang)
                  _SectionHeaderRow(
                    title: 'Paket Latihan Terbaru',
                    actionLabel: 'Lihat Semua',
                    onActionTap: () => _openQuizListTab(0),
                  ),
                  const SizedBox(height: 10),
                  _buildLatestQuizGrid(context, _summary!.latestQuizPackages),
                  const SizedBox(height: 22),

                  // 6. 1 Kartu Live Class Terdekat (WITA)
                  _SectionHeaderRow(
                    title: 'Live Class Terdekat (WITA)',
                    actionLabel: 'Lihat Semua',
                    onActionTap: () => context.go(AppRoutes.liveClasses),
                  ),
                  const SizedBox(height: 10),
                  if (_summary!.nearestLiveClass != null)
                    StudentLiveClassCard(
                      item: _summary!.nearestLiveClass!,
                      showJoinControls: true,
                      featured: true,
                      onJoinTap: () => _joinZoom(_summary!.nearestLiveClass!),
                      onCopyTap: _copyToClipboard,
                    )
                  else
                    SoftCard(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: Row(
                        children: [
                          Container(
                            width: 48,
                            height: 48,
                            decoration: BoxDecoration(
                              color: AppColors.categoryYellowBg,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: const ExcludeSemantics(
                              child: Icon(
                                Icons.videocam_off_rounded,
                                color: AppColors.categoryYellowIcon,
                                size: 24,
                              ),
                            ),
                          ),
                          const SizedBox(width: AppSpacing.md),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Belum ada jadwal Live Class',
                                  style: textTheme.titleSmall,
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Jadwal sesi Zoom terbaru akan tampil di sini.',
                                  style: textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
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
        artworkVariant: HeroArtworkVariant.resume,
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
        artworkVariant: HeroArtworkVariant.live,
        badge: StatusBadge(
          variant: live.status == LiveClassStatus.live
              ? StatusBadgeVariant.live
              : StatusBadgeVariant.success,
          label: live.status == LiveClassStatus.live ? 'LIVE' : 'Dibuka H-15 Mnt',
        ),
        title: live.title,
        subtitle: '${live.timeRangeWita} · ${live.instructorName}',
        ctaKey: const Key('hero_join_zoom_button'),
        ctaLabel: 'Gabung Zoom',
        ctaIcon: Icons.videocam_rounded,
        onTap: () => _joinZoom(live),
      );
    }

    // Prioritas 3 (Default): Belajar Terarah -> MOB-05
    return _HeroBannerContainer(
      artworkVariant: HeroArtworkVariant.study,
      title: 'Belajar Terarah\nBersama Edunexa',
      subtitle: 'Video, PDF & latihan sesuai Program Anda.',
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
      return SoftCard(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: AppColors.categoryPinkBg,
                borderRadius: BorderRadius.circular(14),
              ),
              child: const ExcludeSemantics(
                child: Icon(
                  Icons.assignment_outlined,
                  color: AppColors.categoryPinkIcon,
                  size: 24,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Belum ada paket latihan',
                    style: textTheme.titleSmall,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Paket latihan terbaru akan muncul di sini.',
                    style: textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ],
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
              const SizedBox(width: 12),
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
        rows.add(const SizedBox(height: 12));
      }
    }

    return Column(children: rows);
  }
}

class _HeroBannerContainer extends StatelessWidget {
  const _HeroBannerContainer({
    required this.artworkVariant,
    this.badge,
    required this.title,
    required this.subtitle,
    required this.ctaKey,
    required this.ctaLabel,
    required this.ctaIcon,
    required this.onTap,
  });

  final HeroArtworkVariant artworkVariant;
  final Widget? badge;
  final String title;
  final String subtitle;
  final Key ctaKey;
  final String ctaLabel;
  final IconData ctaIcon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF5B54F1), AppColors.primary500, AppColors.primary700],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(AppSpacing.radiusHero),
        boxShadow: AppColors.shadowPrimary,
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          const Positioned.fill(
            child: ExcludeSemantics(
              child: CustomPaint(painter: SoftWavePainter(opacity: 0.11)),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 20, 16, 20),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (badge != null) ...[
                        badge!,
                        const SizedBox(height: 10),
                      ],
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 19,
                          fontWeight: FontWeight.w800,
                          height: 1.25,
                          letterSpacing: -0.2,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        subtitle,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 13,
                          height: 1.4,
                          color: Colors.white.withValues(alpha: 0.88),
                        ),
                      ),
                      const SizedBox(height: 14),
                      ElevatedButton(
                        key: ctaKey,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Colors.white,
                          foregroundColor: AppColors.primary600,
                          elevation: 0,
                          minimumSize: const Size(132, AppSpacing.minTouchTarget),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 18,
                            vertical: 11,
                          ),
                          textStyle: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        onPressed: onTap,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Flexible(
                              child: Text(
                                ctaLabel,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            const SizedBox(width: 6),
                            ExcludeSemantics(
                              child: Icon(ctaIcon, size: 17),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                HeroBannerArtwork(variant: artworkVariant),
              ],
            ),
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
            style: textTheme.titleLarge,
          ),
        ),
        TextButton(
          style: TextButton.styleFrom(
            minimumSize: const Size(
              AppSpacing.minTouchTarget,
              AppSpacing.minTouchTarget,
            ),
            foregroundColor: AppColors.primary500,
            padding: const EdgeInsets.symmetric(horizontal: 6),
          ),
          onPressed: onActionTap,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                actionLabel,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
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
    final timerText =
        pkg.durationMinutes != null ? '${pkg.durationMinutes} Mnt' : 'Bebas Waktu';

    return SoftCard(
      tapKey: Key('home_quiz_card_${pkg.id}'),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          QuizCardThumbBanner(
            colorIndex: colorIndex,
            programName: pkg.programName,
            hasInProgress: pkg.hasInProgressAttempt,
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    pkg.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      height: 1.32,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    '${pkg.questionCount} Soal · $timerText',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w500,
                      color: AppColors.textMuted,
                    ),
                  ),
                  const Spacer(),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      ExcludeSemantics(
                        child: Container(
                          width: 7,
                          height: 7,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: pkg.hasInProgressAttempt
                                ? AppColors.warningIcon
                                : (pkg.remainingQuotaToday > 0
                                    ? AppColors.successIcon
                                    : AppColors.dangerIcon),
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          pkg.hasInProgressAttempt
                              ? 'Sedang Dikerjakan'
                              : 'Kuota ${pkg.remainingQuotaToday}/${pkg.dailyQuotaLimit} WITA',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: pkg.hasInProgressAttempt
                                ? AppColors.warningText
                                : (pkg.remainingQuotaToday > 0
                                    ? AppColors.textSecondary
                                    : AppColors.dangerText),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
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
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.primary50,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          ExcludeSemantics(
            child: Container(
              width: 6,
              height: 6,
              decoration: const BoxDecoration(
                color: AppColors.primary500,
                shape: BoxShape.circle,
              ),
            ),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: AppColors.primary600,
            ),
          ),
        ],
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
      child: Semantics(
        button: true,
        label: label,
        child: InkWell(
          key: itemKey,
          borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 54,
                  height: 54,
                  decoration: BoxDecoration(
                    color: bg,
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: Colors.white,
                      width: 2,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: iconColor.withValues(alpha: 0.16),
                        blurRadius: 12,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: ExcludeSemantics(
                    child: Icon(icon, color: iconColor, size: 24),
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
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
      ),
    );
  }
}
