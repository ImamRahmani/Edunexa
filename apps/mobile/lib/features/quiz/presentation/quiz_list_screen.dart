import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/edu_illustrations.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/soft_surface.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/domain/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';

/// Provider koordinasi tab aktif pada MOB-10 (`0` = Paket Latihan, `1` = Riwayat Latihan)
/// agar pintasan `Riwayat` dari Beranda MOB-04 langsung membuka tab Riwayat.
class QuizListTargetTabNotifier extends Notifier<int> {
  @override
  int build() => 0;

  void selectTab(int index) {
    state = index.clamp(0, 1);
  }
}

final quizListTargetTabProvider =
    NotifierProvider<QuizListTargetTabNotifier, int>(
  QuizListTargetTabNotifier.new,
);

const List<IconData> _quizIcons = [
  Icons.assignment_rounded,
  Icons.quiz_rounded,
  Icons.fact_check_rounded,
  Icons.edit_note_rounded,
];

/// MOB-10 — Daftar Paket Latihan & Riwayat Latihan (FR-008, FR-011, FR-013, AC-008).
/// Mengadaptasi gaya "My Learning" EduLearn dengan tile berkarakter & indikator kuota visual.
class QuizListScreen extends ConsumerStatefulWidget {
  const QuizListScreen({super.key});

  @override
  ConsumerState<QuizListScreen> createState() => _QuizListScreenState();
}

class _QuizListScreenState extends ConsumerState<QuizListScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  bool _loadingPackages = true;
  String? _packagesError;
  List<StudentQuizListItem> _quizzes = const [];
  String? _selectedProgramId;

  bool _loadingHistory = true;
  String? _historyError;
  List<QuizAttemptHistoryItem> _history = const [];

  @override
  void initState() {
    super.initState();
    final initialIndex = ref.read(quizListTargetTabProvider).clamp(0, 1);
    _tabController = TabController(
      length: 2,
      vsync: this,
      initialIndex: initialIndex,
    );
    _loadPackages();
    _loadHistory();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadPackages({String? programId}) async {
    setState(() {
      _loadingPackages = true;
      _packagesError = null;
    });

    try {
      final res = await ref
          .read(quizRepositoryProvider)
          .listPackages(programId: programId);
      if (!mounted) return;
      setState(() {
        _quizzes = res.quizzes;
        _loadingPackages = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _packagesError = e.message;
        _loadingPackages = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _packagesError = 'Gagal memuat daftar paket latihan. Silakan coba lagi.';
        _loadingPackages = false;
      });
    }
  }

  Future<void> _loadHistory() async {
    setState(() {
      _loadingHistory = true;
      _historyError = null;
    });

    try {
      final res = await ref.read(quizRepositoryProvider).getAttemptHistory();
      if (!mounted) return;
      setState(() {
        _history = res.history;
        _loadingHistory = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _historyError = e.message;
        _loadingHistory = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _historyError = 'Gagal memuat riwayat latihan. Silakan coba lagi.';
        _loadingHistory = false;
      });
    }
  }

  void _onSelectProgram(String? programId) {
    if (_selectedProgramId == programId) return;
    setState(() {
      _selectedProgramId = programId;
    });
    _loadPackages(programId: programId);
  }

  Future<void> _openPackageDetail(StudentQuizListItem quiz) async {
    await context.push('/quizzes/${quiz.id}');
    if (!mounted) return;
    _loadPackages(programId: _selectedProgramId);
    _loadHistory();
  }

  Future<void> _openAttemptResult(QuizAttemptHistoryItem item) async {
    await context.push(
      '/quizzes/attempts/${item.attemptId}/result',
      extra: QuizResultRouteArgs(attemptId: item.attemptId),
    );
    if (!mounted) return;
    _loadPackages(programId: _selectedProgramId);
    _loadHistory();
  }

  @override
  Widget build(BuildContext context) {
    final activePrograms =
        ref.watch(authControllerProvider).user?.activePrograms ?? const [];

    ref.listen<int>(quizListTargetTabProvider, (_, nextTab) {
      final safeTab = nextTab.clamp(0, 1);
      if (_tabController.index != safeTab) {
        _tabController.animateTo(safeTab);
      }
      if (safeTab == 1) {
        _loadHistory();
      }
    });

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Latihan Soal'),
        centerTitle: false,
        bottom: TabBar(
          controller: _tabController,
          tabs: const [
            Tab(text: 'Paket Latihan'),
            Tab(text: 'Riwayat Latihan'),
          ],
        ),
      ),
      body: SafeArea(
        child: TabBarView(
          controller: _tabController,
          children: [
            _buildPackagesTab(context, activePrograms),
            _buildHistoryTab(context),
          ],
        ),
      ),
    );
  }

  Widget _buildPackagesTab(
    BuildContext context,
    List<ProgramItem> activePrograms,
  ) {
    return RefreshIndicator(
      color: AppColors.primary500,
      onRefresh: () => _loadPackages(programId: _selectedProgramId),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (activePrograms.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  14,
                  AppSpacing.md,
                  10,
                ),
                child: SizedBox(
                  height: AppSpacing.minTouchTarget,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: activePrograms.length > 1
                        ? activePrograms.length + 1
                        : activePrograms.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(width: AppSpacing.sm),
                    itemBuilder: (context, index) {
                      if (activePrograms.length > 1 && index == 0) {
                        return ProgramFilterPill(
                          label: 'Semua',
                          selected: _selectedProgramId == null,
                          onTap: () => _onSelectProgram(null),
                        );
                      }
                      final program = activePrograms[
                          activePrograms.length > 1 ? index - 1 : index];
                      final isSelected = activePrograms.length == 1
                          ? true
                          : _selectedProgramId == program.id;
                      return ProgramFilterPill(
                        label: program.name,
                        selected: isSelected,
                        onTap: activePrograms.length == 1
                            ? null
                            : () => _onSelectProgram(program.id),
                      );
                    },
                  ),
                ),
              ),
            ),
          if (_loadingPackages)
            SliverPadding(
              padding: const EdgeInsets.all(AppSpacing.md),
              sliver: SliverList.separated(
                itemCount: 3,
                separatorBuilder: (_, __) => const SizedBox(height: 12),
                itemBuilder: (_, __) => const SkeletonCard(lines: 2),
              ),
            )
          else if (_packagesError != null)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: ErrorState(
                    title: 'Gagal memuat paket latihan',
                    message: _packagesError!,
                    onRetry: () => _loadPackages(programId: _selectedProgramId),
                  ),
                ),
              ),
            )
          else if (_quizzes.isEmpty)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: EdgeInsets.all(AppSpacing.md),
                  child: EmptyState(
                    icon: Icons.assignment_outlined,
                    title: 'Belum ada paket latihan',
                    description: 'Paket latihan untuk program ini belum tersedia.',
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                4,
                AppSpacing.md,
                AppSpacing.xl,
              ),
              sliver: SliverList.separated(
                itemCount: _quizzes.length,
                separatorBuilder: (_, __) => const SizedBox(height: 12),
                itemBuilder: (context, index) {
                  final quiz = _quizzes[index];
                  return FadeSlideEntrance(
                    child: _QuizPackageCard(
                      key: ValueKey(quiz.id),
                      quiz: quiz,
                      colorIndex: index,
                      onTap: () => _openPackageDetail(quiz),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildHistoryTab(BuildContext context) {
    return RefreshIndicator(
      color: AppColors.primary500,
      onRefresh: _loadHistory,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (_loadingHistory)
            SliverPadding(
              padding: const EdgeInsets.all(AppSpacing.md),
              sliver: SliverList.separated(
                itemCount: 3,
                separatorBuilder: (_, __) => const SizedBox(height: 12),
                itemBuilder: (_, __) => const SkeletonCard(lines: 2),
              ),
            )
          else if (_historyError != null)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: ErrorState(
                    title: 'Gagal memuat riwayat latihan',
                    message: _historyError!,
                    onRetry: _loadHistory,
                  ),
                ),
              ),
            )
          else if (_history.isEmpty)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: EdgeInsets.all(AppSpacing.md),
                  child: EmptyState(
                    icon: Icons.history_rounded,
                    title: 'Belum ada riwayat latihan',
                    description: 'Hasil latihan yang selesai akan muncul di sini.',
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                14,
                AppSpacing.md,
                AppSpacing.xl,
              ),
              sliver: SliverList.separated(
                itemCount: _history.length,
                separatorBuilder: (_, __) => const SizedBox(height: 12),
                itemBuilder: (context, index) {
                  final item = _history[index];
                  return FadeSlideEntrance(
                    child: _QuizHistoryCard(
                      key: ValueKey(item.attemptId),
                      item: item,
                      onTap: () => _openAttemptResult(item),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _QuizPackageCard extends StatelessWidget {
  const _QuizPackageCard({
    super.key,
    required this.quiz,
    required this.colorIndex,
    required this.onTap,
  });

  final StudentQuizListItem quiz;
  final int colorIndex;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final quotaEmpty = quiz.remainingQuotaToday <= 0 && !quiz.hasInProgress;
    final quotaRatio = quiz.dailyQuotaLimit > 0
        ? (quiz.remainingQuotaToday / quiz.dailyQuotaLimit).clamp(0.0, 1.0)
        : 0.0;

    return SoftCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SubjectVisualTile(
            colorIndex: colorIndex,
            icon: _quizIcons[colorIndex % _quizIcons.length],
            size: 56,
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    ProgramTagPill(label: quiz.program.name),
                    if (quiz.hasInProgress)
                      const StatusBadge(
                        variant: StatusBadgeVariant.warning,
                        label: 'Sedang Dikerjakan',
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  quiz.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.titleMedium,
                ),
                const SizedBox(height: 4),
                Text(
                  '${quiz.questionCount} Soal · ${formatDurationLabel(quiz.durationMinutes)}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.bodySmall,
                ),
                const SizedBox(height: 10),
                ClipRRect(
                  borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                  child: LinearProgressIndicator(
                    value: quotaRatio,
                    minHeight: 5,
                    backgroundColor: AppColors.neutralBg,
                    valueColor: AlwaysStoppedAnimation<Color>(
                      quotaEmpty ? AppColors.dangerIcon : AppColors.primary500,
                    ),
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  quotaEmpty
                      ? 'Kuota habis (0/${quiz.dailyQuotaLimit}) · Reset ${quiz.quotaResetLabel}'
                      : 'Sisa ${quiz.remainingQuotaToday}/${quiz.dailyQuotaLimit} hari ini · ${quiz.quotaResetLabel}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: quotaEmpty
                        ? AppColors.dangerText
                        : AppColors.textMuted,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 4),
          const Padding(
            padding: EdgeInsets.only(top: 16),
            child: ExcludeSemantics(
              child: Icon(
                Icons.chevron_right_rounded,
                color: AppColors.textMuted,
                size: 22,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _QuizHistoryCard extends StatelessWidget {
  const _QuizHistoryCard({
    super.key,
    required this.item,
    required this.onTap,
  });

  final QuizAttemptHistoryItem item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final passed = !item.hasWeakTopics;

    return SoftCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Container(
            constraints: const BoxConstraints(minWidth: 64, minHeight: 64),
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: passed
                    ? const [Color(0xFFDCFCE7), Color(0xFFBBF7D0)]
                    : const [Color(0xFFFEE2E2), Color(0xFFFECACA)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(16),
            ),
            alignment: Alignment.center,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    '${item.totalScore}',
                    maxLines: 1,
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      height: 1.05,
                      color: passed
                          ? AppColors.successText
                          : AppColors.dangerText,
                    ),
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Skor',
                  maxLines: 1,
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: passed
                        ? AppColors.successText
                        : AppColors.dangerText,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.packageTitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.titleSmall?.copyWith(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  item.submittedAtWita,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.labelSmall,
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    StatusBadge(
                      variant: passed
                          ? StatusBadgeVariant.success
                          : StatusBadgeVariant.danger,
                      label: item.statusLabel,
                    ),
                    if (item.autoSubmitted)
                      const StatusBadge(
                        variant: StatusBadgeVariant.neutral,
                        label: 'Otomatis',
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 4),
          const ExcludeSemantics(
            child: Icon(
              Icons.chevron_right_rounded,
              color: AppColors.textMuted,
              size: 22,
            ),
          ),
        ],
      ),
    );
  }
}
