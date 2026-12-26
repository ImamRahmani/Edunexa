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
import '../data/catalog_repository.dart';
import '../domain/catalog_models.dart';

class _CategoryVisual {
  const _CategoryVisual({
    required this.bg,
    required this.iconColor,
    required this.icon,
  });

  final Color bg;
  final Color iconColor;
  final IconData icon;
}

const List<_CategoryVisual> _subjectVisuals = [
  _CategoryVisual(
    bg: AppColors.categoryBlueBg,
    iconColor: AppColors.categoryBlueIcon,
    icon: Icons.menu_book_rounded,
  ),
  _CategoryVisual(
    bg: AppColors.categoryPinkBg,
    iconColor: AppColors.categoryPinkIcon,
    icon: Icons.auto_stories_rounded,
  ),
  _CategoryVisual(
    bg: AppColors.categoryYellowBg,
    iconColor: AppColors.categoryYellowIcon,
    icon: Icons.lightbulb_rounded,
  ),
  _CategoryVisual(
    bg: AppColors.categoryPurpleBg,
    iconColor: AppColors.categoryPurpleIcon,
    icon: Icons.school_rounded,
  ),
];

/// MOB-05 — Katalog: Filter Program Aktif & Daftar Mata Pelajaran (FR-005, AC-005).
class CatalogSubjectsScreen extends ConsumerStatefulWidget {
  const CatalogSubjectsScreen({super.key});

  @override
  ConsumerState<CatalogSubjectsScreen> createState() =>
      _CatalogSubjectsScreenState();
}

class _CatalogSubjectsScreenState extends ConsumerState<CatalogSubjectsScreen> {
  bool _loading = true;
  String? _errorMessage;
  List<ProgramItem> _activePrograms = const [];
  List<CatalogSubjectItem> _subjects = const [];
  String? _selectedProgramId;

  @override
  void initState() {
    super.initState();
    _loadSubjects();
  }

  Future<void> _loadSubjects({String? programId}) async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final res = await ref
          .read(catalogRepositoryProvider)
          .getSubjects(programId: programId);
      if (!mounted) return;
      setState(() {
        _activePrograms = res.activePrograms;
        _subjects = res.subjects;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Gagal memuat katalog mata pelajaran. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  void _onSelectProgram(String? programId) {
    if (_selectedProgramId == programId) return;
    setState(() {
      _selectedProgramId = programId;
    });
    _loadSubjects(programId: programId);
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Materi Belajar'),
        centerTitle: false,
      ),
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.primary500,
          onRefresh: () => _loadSubjects(programId: _selectedProgramId),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // Filter Chip Program Aktif (MOB-05)
              if (_activePrograms.isNotEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.md,
                      AppSpacing.sm,
                      AppSpacing.md,
                      AppSpacing.sm,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Program Aktif Anda',
                          style: textTheme.labelMedium?.copyWith(
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        SizedBox(
                          height: AppSpacing.minTouchTarget,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: _activePrograms.length > 1
                                ? _activePrograms.length + 1
                                : _activePrograms.length,
                            separatorBuilder: (_, __) =>
                                const SizedBox(width: AppSpacing.sm),
                            itemBuilder: (context, index) {
                              if (_activePrograms.length > 1 && index == 0) {
                                final selected = _selectedProgramId == null;
                                return _ProgramFilterChip(
                                  label: 'Semua',
                                  selected: selected,
                                  onTap: () => _onSelectProgram(null),
                                );
                              }
                              final programIndex = _activePrograms.length > 1
                                  ? index - 1
                                  : index;
                              final program = _activePrograms[programIndex];
                              final selected = _selectedProgramId == program.id ||
                                  (_activePrograms.length == 1 &&
                                      _selectedProgramId == null);
                              return _ProgramFilterChip(
                                label: program.name,
                                selected: selected,
                                onTap: () => _activePrograms.length == 1
                                    ? null
                                    : _onSelectProgram(program.id),
                              );
                            },
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

              // Konten utama (Loading / Error / Empty / List Mata Pelajaran)
              if (_loading)
                SliverPadding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  sliver: SliverList.separated(
                    itemCount: 4,
                    separatorBuilder: (_, __) =>
                        const SizedBox(height: AppSpacing.md),
                    itemBuilder: (_, __) => const SkeletonCard(lines: 3),
                  ),
                )
              else if (_errorMessage != null)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Center(
                      child: ErrorState(
                        title: 'Gagal memuat materi belajar',
                        message: _errorMessage!,
                        onRetry: () => _loadSubjects(programId: _selectedProgramId),
                      ),
                    ),
                  ),
                )
              else if (_subjects.isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Center(
                      child: EmptyState(
                        icon: Icons.menu_book_rounded,
                        title: 'Belum ada mata pelajaran',
                        description:
                            'Mata pelajaran untuk program aktif Anda belum tersedia saat ini.',
                        actionLabel: 'Muat Ulang',
                        onAction: () => _loadSubjects(programId: _selectedProgramId),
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
                    itemCount: _subjects.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(height: AppSpacing.md),
                    itemBuilder: (context, index) {
                      final subject = _subjects[index];
                      final visual =
                          _subjectVisuals[index % _subjectVisuals.length];
                      return _SubjectCard(
                        key: ValueKey(subject.id),
                        subject: subject,
                        visual: visual,
                        onTap: () {
                          context.push(
                            '/materials/subjects/${subject.id}/topics',
                            extra: subject.name,
                          );
                        },
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProgramFilterChip extends StatelessWidget {
  const _ProgramFilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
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
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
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

class _SubjectCard extends StatelessWidget {
  const _SubjectCard({
    super.key,
    required this.subject,
    required this.visual,
    required this.onTap,
  });

  final CatalogSubjectItem subject;
  final _CategoryVisual visual;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  color: visual.bg,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                ),
                child: ExcludeSemantics(
                  child: Icon(
                    visual.icon,
                    color: visual.iconColor,
                    size: 26,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primary50,
                        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                      ),
                      child: Text(
                        subject.program.name,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primary500,
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      subject.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleMedium,
                    ),
                    if (subject.description != null &&
                        subject.description!.trim().isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        subject.description!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: textTheme.bodySmall?.copyWith(
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.sm),
                    StatusBadge(
                      variant: subject.topicCount > 0
                          ? StatusBadgeVariant.success
                          : StatusBadgeVariant.neutral,
                      label: '${subject.topicCount} Bab/Topik',
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              const ExcludeSemantics(
                child: Icon(
                  Icons.chevron_right_rounded,
                  color: AppColors.textMuted,
                  size: 24,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
