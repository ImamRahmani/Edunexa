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
import '../../auth/domain/auth_models.dart';
import '../data/catalog_repository.dart';
import '../domain/catalog_models.dart';

const List<IconData> _subjectIcons = [
  Icons.menu_book_rounded,
  Icons.auto_stories_rounded,
  Icons.lightbulb_rounded,
  Icons.school_rounded,
];

/// MOB-05 — Katalog: Filter Program Aktif & Daftar Mata Pelajaran (FR-005, AC-005).
/// Mengadaptasi gaya "Explore Courses" EduLearn (filter chip langsung + ikon tile berkarakter).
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
              // Filter Chip Program langsung tanpa label atas (ala EduLearn Explore)
              if (_activePrograms.isNotEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.md,
                      AppSpacing.sm,
                      AppSpacing.md,
                      12,
                    ),
                    child: SizedBox(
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
                            return ProgramFilterPill(
                              label: 'Semua',
                              selected: _selectedProgramId == null,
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
                          return ProgramFilterPill(
                            label: program.name,
                            selected: selected,
                            onTap: _activePrograms.length == 1
                                ? null
                                : () => _onSelectProgram(program.id),
                          );
                        },
                      ),
                    ),
                  ),
                ),

              if (_loading)
                SliverPadding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  sliver: SliverList.separated(
                    itemCount: 4,
                    separatorBuilder: (_, __) => const SizedBox(height: 12),
                    itemBuilder: (_, __) => const SkeletonCard(lines: 2),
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
                            'Mata pelajaran untuk program ini belum tersedia.',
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
                    4,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  sliver: SliverList.separated(
                    itemCount: _subjects.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 12),
                    itemBuilder: (context, index) {
                      final subject = _subjects[index];
                      final icon = _subjectIcons[index % _subjectIcons.length];
                      return FadeSlideEntrance(
                        child: _SubjectCard(
                          key: ValueKey(subject.id),
                          subject: subject,
                          colorIndex: index,
                          icon: icon,
                          onTap: () {
                            context.push(
                              '/materials/subjects/${subject.id}/topics',
                              extra: subject.name,
                            );
                          },
                        ),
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

class _SubjectCard extends StatelessWidget {
  const _SubjectCard({
    super.key,
    required this.subject,
    required this.colorIndex,
    required this.icon,
    required this.onTap,
  });

  final CatalogSubjectItem subject;
  final int colorIndex;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return SoftCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          SubjectVisualTile(
            colorIndex: colorIndex,
            icon: icon,
            size: 60,
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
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
                    style: textTheme.bodySmall,
                  ),
                ],
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    ProgramTagPill(label: subject.program.name),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const ExcludeSemantics(
                          child: Icon(
                            Icons.layers_outlined,
                            size: 14,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(width: 4),
                        Text(
                          '${subject.topicCount} Bab/Topik',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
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
