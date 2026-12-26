import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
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

/// MOB-10 — Daftar Paket Latihan & Riwayat Latihan (FR-008, FR-011, FR-013, AC-008).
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
    // Segarkan status kuota, sesi tertunda, dan riwayat setelah kembali.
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
          labelColor: AppColors.primary500,
          unselectedLabelColor: AppColors.textSecondary,
          indicatorColor: AppColors.primary500,
          indicatorWeight: 2.5,
          labelStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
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
    final textTheme = Theme.of(context).textTheme;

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
                  AppSpacing.md,
                  AppSpacing.md,
                  AppSpacing.sm,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Filter Program Aktif',
                      style: textTheme.labelMedium?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    SizedBox(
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
                            return _QuizProgramChip(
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
                          return _QuizProgramChip(
                            label: program.name,
                            selected: isSelected,
                            onTap: activePrograms.length == 1
                                ? null
                                : () => _onSelectProgram(program.id),
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (_loadingPackages)
            SliverPadding(
              padding: const EdgeInsets.all(AppSpacing.md),
              sliver: SliverList.separated(
                itemCount: 3,
                separatorBuilder: (_, __) =>
                    const SizedBox(height: AppSpacing.md),
                itemBuilder: (_, __) => const SkeletonCard(lines: 3),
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
                    title: 'Belum ada paket latihan terbit',
                    description:
                        'Paket latihan untuk program ini belum tersedia. Silakan periksa kembali nanti.',
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.sm,
                AppSpacing.md,
                AppSpacing.lg,
              ),
              sliver: SliverList.separated(
                itemCount: _quizzes.length,
                separatorBuilder: (_, __) =>
                    const SizedBox(height: AppSpacing.md),
                itemBuilder: (context, index) {
                  final quiz = _quizzes[index];
                  return _QuizPackageCard(
                    key: ValueKey(quiz.id),
                    quiz: quiz,
                    onTap: () => _openPackageDetail(quiz),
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
                separatorBuilder: (_, __) =>
                    const SizedBox(height: AppSpacing.md),
                itemBuilder: (_, __) => const SkeletonCard(lines: 3),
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
                    description:
                        'Hasil latihan yang sudah selesai dikumpulkan akan tercatat secara otomatis di sini.',
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.md,
                AppSpacing.md,
                AppSpacing.lg,
              ),
              sliver: SliverList.separated(
                itemCount: _history.length,
                separatorBuilder: (_, __) =>
                    const SizedBox(height: AppSpacing.md),
                itemBuilder: (context, index) {
                  final item = _history[index];
                  return _QuizHistoryCard(
                    key: ValueKey(item.attemptId),
                    item: item,
                    onTap: () => _openAttemptResult(item),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _QuizProgramChip extends StatelessWidget {
  const _QuizProgramChip({
    required this.label,
    required this.selected,
    this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: 'Filter program $label',
      child: Material(
        color: selected ? AppColors.primary500 : AppColors.surface,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
          child: Container(
            constraints: const BoxConstraints(
              minHeight: AppSpacing.minTouchTarget,
            ),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
              border: Border.all(
                color: selected ? AppColors.primary500 : AppColors.borderSubtle,
              ),
            ),
            alignment: Alignment.center,
            child: Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: selected ? Colors.white : AppColors.textPrimary,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _QuizPackageCard extends StatelessWidget {
  const _QuizPackageCard({
    super.key,
    required this.quiz,
    required this.onTap,
  });

  final StudentQuizListItem quiz;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final quotaEmpty = quiz.remainingQuotaToday <= 0 && !quiz.hasInProgress;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Program + Status Sedang Dikerjakan
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.xs,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.primary50,
                      borderRadius:
                          BorderRadius.circular(AppSpacing.radiusPill),
                    ),
                    child: Text(
                      quiz.program.name,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary600,
                      ),
                    ),
                  ),
                  if (quiz.hasInProgress)
                    const StatusBadge(
                      variant: StatusBadgeVariant.warning,
                      label: 'Sedang Dikerjakan',
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),

              // Judul Paket
              Text(
                quiz.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),

              // Metadata Soal & Timer
              Wrap(
                spacing: AppSpacing.md,
                runSpacing: AppSpacing.xs,
                children: [
                  _MetaInlineItem(
                    icon: Icons.help_outline_rounded,
                    text: '${quiz.questionCount} Soal',
                  ),
                  _MetaInlineItem(
                    icon: Icons.timer_outlined,
                    text: formatDurationLabel(quiz.durationMinutes),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              const Divider(height: 1, color: AppColors.borderSubtle),
              const SizedBox(height: AppSpacing.sm),

              // Indikator Kuota Harian WITA & Aksi
              Row(
                children: [
                  Expanded(
                    child: Text(
                      quotaEmpty
                          ? 'Kuota habis (0/${quiz.dailyQuotaLimit}) • Reset ${quiz.quotaResetLabel}'
                          : 'Sisa ${quiz.remainingQuotaToday}/${quiz.dailyQuotaLimit} hari ini (${quiz.quotaResetLabel})',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.labelSmall?.copyWith(
                        color: quotaEmpty
                            ? AppColors.dangerText
                            : AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  const ExcludeSemantics(
                    child: Icon(
                      Icons.chevron_right_rounded,
                      color: AppColors.primary500,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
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

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // Kotak Skor Total (min 64x64 + FittedBox agar skor 100 & font besar bebas overflow)
              Container(
                constraints: const BoxConstraints(minWidth: 64, minHeight: 64),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                decoration: BoxDecoration(
                  color: passed ? AppColors.successBg : AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                ),
                alignment: Alignment.center,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        '${item.totalScore}',
                        maxLines: 1,
                        style: TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                          height: 1.1,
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
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: passed
                            ? AppColors.successText
                            : AppColors.dangerText,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.md),

              // Detail Riwayat
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.packageTitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      item.submittedAtWita,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.labelSmall?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: AppSpacing.xs,
                      runSpacing: AppSpacing.xs,
                      crossAxisAlignment: WrapCrossAlignment.center,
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
              const SizedBox(width: AppSpacing.xs),
              const ExcludeSemantics(
                child: Icon(
                  Icons.chevron_right_rounded,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MetaInlineItem extends StatelessWidget {
  const _MetaInlineItem({
    required this.icon,
    required this.text,
  });

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        ExcludeSemantics(
          child: Icon(icon, size: 16, color: AppColors.textSecondary),
        ),
        const SizedBox(width: 4),
        Text(
          text,
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: AppColors.textSecondary,
                fontWeight: FontWeight.w500,
              ),
        ),
      ],
    );
  }
}
