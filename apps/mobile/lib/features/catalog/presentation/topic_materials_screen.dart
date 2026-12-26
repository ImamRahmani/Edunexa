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

/// MOB-07 — Detail Topik: 2 Tab (`Video YouTube` & `Modul PDF`) + Empty State (FR-005, AC-005).
class TopicMaterialsScreen extends ConsumerStatefulWidget {
  const TopicMaterialsScreen({
    super.key,
    required this.topicId,
    this.initialTopicTitle,
  });

  final String topicId;
  final String? initialTopicTitle;

  @override
  ConsumerState<TopicMaterialsScreen> createState() =>
      _TopicMaterialsScreenState();
}

class _TopicMaterialsScreenState extends ConsumerState<TopicMaterialsScreen> {
  bool _loading = true;
  String? _errorMessage;
  CatalogTopicMaterialsResponse? _data;

  @override
  void initState() {
    super.initState();
    _loadMaterials();
  }

  Future<void> _loadMaterials() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final res = await ref
          .read(catalogRepositoryProvider)
          .getTopicMaterials(widget.topicId);
      if (!mounted) return;
      setState(() {
        _data = res;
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
        _errorMessage = 'Gagal memuat materi topik. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final topicTitle =
        _data?.topic.title ?? widget.initialTopicTitle ?? 'Materi Topik';
    final subjectName = _data?.topic.subject.name;
    final videos = _data?.videos ?? const <CatalogVideoItem>[];
    final pdfs = _data?.pdfModules ?? const <CatalogPdfItem>[];

    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: AppColors.canvas,
        appBar: AppBar(
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                topicTitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              if (subjectName != null && subjectName.isNotEmpty)
                Text(
                  subjectName,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                ),
            ],
          ),
          bottom: TabBar(
            labelColor: AppColors.primary500,
            unselectedLabelColor: AppColors.textSecondary,
            indicatorColor: AppColors.primary500,
            indicatorWeight: 3,
            labelStyle: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
            tabs: [
              Tab(
                height: AppSpacing.minTouchTarget,
                text: 'Video YouTube (${videos.length})',
              ),
              Tab(
                height: AppSpacing.minTouchTarget,
                text: 'Modul PDF (${pdfs.length})',
              ),
            ],
          ),
        ),
        body: SafeArea(
          child: _loading
              ? ListView.separated(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  itemCount: 3,
                  separatorBuilder: (_, __) =>
                      const SizedBox(height: AppSpacing.md),
                  itemBuilder: (_, __) => const SkeletonCard(lines: 4),
                )
              : _errorMessage != null
                  ? SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ErrorState(
                        title: 'Gagal memuat materi topik',
                        message: _errorMessage!,
                        onRetry: _loadMaterials,
                        onBack: () => context.pop(),
                      ),
                    )
                  : TabBarView(
                      children: [
                        // Tab 1: Video YouTube
                        RefreshIndicator(
                          color: AppColors.primary500,
                          onRefresh: _loadMaterials,
                          child: videos.isEmpty
                              ? SingleChildScrollView(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  padding: const EdgeInsets.all(
                                    AppSpacing.md,
                                  ),
                                  child: const EmptyState(
                                    icon: Icons.ondemand_video_rounded,
                                    title: 'Belum ada Video YouTube',
                                    description:
                                        'Belum ada video YouTube terbit pada topik ini.',
                                  ),
                                )
                              : ListView.separated(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  padding: const EdgeInsets.all(
                                    AppSpacing.md,
                                  ),
                                  itemCount: videos.length,
                                  separatorBuilder: (_, __) =>
                                      const SizedBox(height: AppSpacing.md),
                                  itemBuilder: (context, index) {
                                    final video = videos[index];
                                    return _VideoListCard(
                                      key: ValueKey(video.id),
                                      video: video,
                                      onTap: () {
                                        context.push(
                                          '/materials/videos/${video.id}',
                                          extra: VideoPlayerRouteArgs(
                                            video: video,
                                            topicTitle: topicTitle,
                                            siblingVideos: videos,
                                            fromRemediation: false,
                                          ),
                                        );
                                      },
                                    );
                                  },
                                ),
                        ),

                        // Tab 2: Modul PDF
                        RefreshIndicator(
                          color: AppColors.primary500,
                          onRefresh: _loadMaterials,
                          child: pdfs.isEmpty
                              ? SingleChildScrollView(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  padding: const EdgeInsets.all(
                                    AppSpacing.md,
                                  ),
                                  child: const EmptyState(
                                    icon: Icons.picture_as_pdf_rounded,
                                    title: 'Belum ada Modul PDF',
                                    description:
                                        'Belum ada modul ringkasan PDF terbit pada topik ini.',
                                  ),
                                )
                              : ListView.separated(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  padding: const EdgeInsets.all(
                                    AppSpacing.md,
                                  ),
                                  itemCount: pdfs.length,
                                  separatorBuilder: (_, __) =>
                                      const SizedBox(height: AppSpacing.md),
                                  itemBuilder: (context, index) {
                                    final pdf = pdfs[index];
                                    return _PdfListCard(
                                      key: ValueKey(pdf.id),
                                      pdf: pdf,
                                      onTap: () {
                                        context.push(
                                          '/materials/pdfs/${pdf.id}',
                                          extra: PdfViewerRouteArgs(
                                            pdf: pdf,
                                            topicTitle: topicTitle,
                                            fromRemediation: false,
                                          ),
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

class _VideoListCard extends StatelessWidget {
  const _VideoListCard({
    super.key,
    required this.video,
    required this.onTap,
  });

  final CatalogVideoItem video;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 16 / 9,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (video.thumbnailUrl.isNotEmpty)
                    Image.network(
                      video.thumbnailUrl,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => _VideoThumbPlaceholder(),
                    )
                  else
                    const _VideoThumbPlaceholder(),
                  Container(
                    color: Colors.black.withValues(alpha: 0.25),
                    alignment: Alignment.center,
                    child: Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        color: AppColors.primary500.withValues(alpha: 0.92),
                        shape: BoxShape.circle,
                      ),
                      child: const ExcludeSemantics(
                        child: Icon(
                          Icons.play_arrow_rounded,
                          color: Colors.white,
                          size: 32,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          video.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: textTheme.titleMedium,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Ketuk untuk memutar video di aplikasi',
                          style: textTheme.bodySmall?.copyWith(
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  const ExcludeSemantics(
                    child: Icon(
                      Icons.chevron_right_rounded,
                      color: AppColors.textMuted,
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
}

class _VideoThumbPlaceholder extends StatelessWidget {
  const _VideoThumbPlaceholder();

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.primary50,
      alignment: Alignment.center,
      child: const ExcludeSemantics(
        child: Icon(
          Icons.ondemand_video_rounded,
          size: 44,
          color: AppColors.primary500,
        ),
      ),
    );
  }
}

class _PdfListCard extends StatelessWidget {
  const _PdfListCard({
    super.key,
    required this.pdf,
    required this.onTap,
  });

  final CatalogPdfItem pdf;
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
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: AppColors.categoryPinkBg,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                ),
                child: const ExcludeSemantics(
                  child: Icon(
                    Icons.picture_as_pdf_rounded,
                    color: AppColors.categoryPinkIcon,
                    size: 26,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      pdf.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${pdf.originalFilename} • ${formatPdfFileSize(pdf.fileSizeBytes)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.bodySmall?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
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
