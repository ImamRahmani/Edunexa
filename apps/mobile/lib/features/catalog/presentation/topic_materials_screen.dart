import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/soft_surface.dart';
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
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: AppColors.primary500,
                        fontWeight: FontWeight.w600,
                      ),
                ),
            ],
          ),
          bottom: TabBar(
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
                  separatorBuilder: (_, __) => const SizedBox(height: 14),
                  itemBuilder: (_, __) => const SkeletonCard(lines: 3),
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
                                  padding: const EdgeInsets.all(AppSpacing.md),
                                  child: const EmptyState(
                                    icon: Icons.ondemand_video_rounded,
                                    title: 'Belum ada Video YouTube',
                                    description:
                                        'Video pada topik ini belum tersedia.',
                                  ),
                                )
                              : ListView.separated(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  padding: const EdgeInsets.fromLTRB(
                                    AppSpacing.md,
                                    14,
                                    AppSpacing.md,
                                    AppSpacing.xl,
                                  ),
                                  itemCount: videos.length,
                                  separatorBuilder: (_, __) =>
                                      const SizedBox(height: 14),
                                  itemBuilder: (context, index) {
                                    final video = videos[index];
                                    return FadeSlideEntrance(
                                      child: _VideoListCard(
                                        key: ValueKey(video.id),
                                        indexNumber: index + 1,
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
                                      ),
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
                                  padding: const EdgeInsets.all(AppSpacing.md),
                                  child: const EmptyState(
                                    icon: Icons.picture_as_pdf_rounded,
                                    title: 'Belum ada Modul PDF',
                                    description:
                                        'Modul PDF pada topik ini belum tersedia.',
                                  ),
                                )
                              : ListView.separated(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  padding: const EdgeInsets.fromLTRB(
                                    AppSpacing.md,
                                    14,
                                    AppSpacing.md,
                                    AppSpacing.xl,
                                  ),
                                  itemCount: pdfs.length,
                                  separatorBuilder: (_, __) =>
                                      const SizedBox(height: 12),
                                  itemBuilder: (context, index) {
                                    final pdf = pdfs[index];
                                    return FadeSlideEntrance(
                                      child: _PdfListCard(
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

class _VideoListCard extends StatelessWidget {
  const _VideoListCard({
    super.key,
    required this.indexNumber,
    required this.video,
    required this.onTap,
  });

  final int indexNumber;
  final CatalogVideoItem video;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return SoftCard(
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
                    errorBuilder: (_, __, ___) => const _VideoThumbPlaceholder(),
                  )
                else
                  const _VideoThumbPlaceholder(),
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [
                        Colors.black.withValues(alpha: 0.08),
                        Colors.black.withValues(alpha: 0.42),
                      ],
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                    ),
                  ),
                ),
                // Tombol Putar ala Layar 4/5 EduLearn
                Center(
                  child: Container(
                    width: 54,
                    height: 54,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.94),
                      shape: BoxShape.circle,
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x380F172A),
                          blurRadius: 14,
                          offset: Offset(0, 4),
                        ),
                      ],
                    ),
                    child: const ExcludeSemantics(
                      child: Icon(
                        Icons.play_arrow_rounded,
                        color: AppColors.primary600,
                        size: 32,
                      ),
                    ),
                  ),
                ),
                Positioned(
                  top: 10,
                  left: 10,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.58),
                      borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                    ),
                    child: Text(
                      'Video $indexNumber',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 14, 14),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    video.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: textTheme.titleMedium,
                  ),
                ),
                const SizedBox(width: 8),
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
    );
  }
}

class _VideoThumbPlaceholder extends StatelessWidget {
  const _VideoThumbPlaceholder();

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF1E293B), Color(0xFF312E81)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      alignment: Alignment.center,
      child: ExcludeSemantics(
        child: Icon(
          Icons.ondemand_video_rounded,
          size: 44,
          color: Colors.white.withValues(alpha: 0.4),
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

    return SoftCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFFFCE7F3), Color(0xFFFFE4E6)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const ExcludeSemantics(
              child: Icon(
                Icons.picture_as_pdf_rounded,
                color: AppColors.categoryPinkIcon,
                size: 26,
              ),
            ),
          ),
          const SizedBox(width: 14),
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
                  'PDF · ${formatPdfFileSize(pdf.fileSizeBytes)}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.bodySmall,
                ),
              ],
            ),
          ),
          const SizedBox(width: 6),
          const ExcludeSemantics(
            child: Icon(
              Icons.chevron_right_rounded,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}
