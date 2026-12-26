import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../data/catalog_repository.dart';
import '../domain/catalog_models.dart';

/// MOB-06 — Katalog: Daftar Bab/Topik berurutan + badge jumlah Video & PDF Terbit (FR-005).
class CatalogTopicsScreen extends ConsumerStatefulWidget {
  const CatalogTopicsScreen({
    super.key,
    required this.subjectId,
    this.initialSubjectName,
  });

  final String subjectId;
  final String? initialSubjectName;

  @override
  ConsumerState<CatalogTopicsScreen> createState() =>
      _CatalogTopicsScreenState();
}

class _CatalogTopicsScreenState extends ConsumerState<CatalogTopicsScreen> {
  bool _loading = true;
  String? _errorMessage;
  CatalogSubjectSummary? _subject;
  List<CatalogTopicItem> _topics = const [];

  @override
  void initState() {
    super.initState();
    _loadTopics();
  }

  Future<void> _loadTopics() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final res = await ref
          .read(catalogRepositoryProvider)
          .getTopicsBySubject(widget.subjectId);
      if (!mounted) return;
      setState(() {
        _subject = res.subject;
        _topics = res.topics;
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
        _errorMessage = 'Gagal memuat daftar bab/topik. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = _subject?.name ?? widget.initialSubjectName ?? 'Daftar Bab/Topik';
    final programName = _subject?.program.name;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            if (programName != null && programName.isNotEmpty)
              Text(
                'Program $programName',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: AppColors.textSecondary,
                    ),
              ),
          ],
        ),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.primary500,
          onRefresh: _loadTopics,
          child: _buildBody(context),
        ),
      ),
    );
  }

  Widget _buildBody(BuildContext context) {
    if (_loading) {
      return ListView.separated(
        padding: const EdgeInsets.all(AppSpacing.md),
        itemCount: 4,
        separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.md),
        itemBuilder: (_, __) => const SkeletonCard(lines: 3),
      );
    }

    if (_errorMessage != null) {
      return SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(AppSpacing.md),
        child: ErrorState(
          title: 'Gagal memuat Bab/Topik',
          message: _errorMessage!,
          onRetry: _loadTopics,
          onBack: () => context.pop(),
        ),
      );
    }

    if (_topics.isEmpty) {
      return SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(AppSpacing.md),
        child: EmptyState(
          icon: Icons.folder_open_rounded,
          title: 'Belum ada Bab/Topik',
          description:
              'Belum ada bab atau topik pembelajaran tersedia pada mata pelajaran ini.',
          actionLabel: 'Muat Ulang',
          onAction: _loadTopics,
        ),
      );
    }

    return ListView.separated(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(AppSpacing.md),
      itemCount: _topics.length,
      separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.md),
      itemBuilder: (context, index) {
        final topic = _topics[index];
        return _TopicCard(
          key: ValueKey(topic.id),
          indexNumber: index + 1,
          topic: topic,
          onTap: () {
            context.push(
              '/materials/topics/${topic.id}',
              extra: topic.title,
            );
          },
        );
      },
    );
  }
}

class _TopicCard extends StatelessWidget {
  const _TopicCard({
    super.key,
    required this.indexNumber,
    required this.topic,
    required this.onTap,
  });

  final int indexNumber;
  final CatalogTopicItem topic;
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
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppColors.primary50,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                ),
                alignment: Alignment.center,
                child: Text(
                  '$indexNumber',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary500,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      topic.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleMedium,
                    ),
                    if (topic.description != null &&
                        topic.description!.trim().isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        topic.description!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: textTheme.bodySmall?.copyWith(
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.sm),
                    Wrap(
                      spacing: AppSpacing.sm,
                      runSpacing: AppSpacing.xs,
                      children: [
                        _MaterialCountChip(
                          icon: Icons.play_circle_outline_rounded,
                          label: '${topic.publishedVideoCount} Video',
                          bg: AppColors.categoryBlueBg,
                          fg: AppColors.categoryBlueIcon,
                        ),
                        _MaterialCountChip(
                          icon: Icons.picture_as_pdf_rounded,
                          label: '${topic.publishedPdfCount} PDF',
                          bg: AppColors.categoryPinkBg,
                          fg: AppColors.categoryPinkIcon,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              const Padding(
                padding: EdgeInsets.only(top: 10),
                child: ExcludeSemantics(
                  child: Icon(
                    Icons.chevron_right_rounded,
                    color: AppColors.textMuted,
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

class _MaterialCountChip extends StatelessWidget {
  const _MaterialCountChip({
    required this.icon,
    required this.label,
    required this.bg,
    required this.fg,
  });

  final IconData icon;
  final String label;
  final Color bg;
  final Color fg;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          ExcludeSemantics(child: Icon(icon, size: 14, color: fg)),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}
