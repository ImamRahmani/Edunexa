import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:youtube_player_iframe/youtube_player_iframe.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../domain/catalog_models.dart';

/// Builder opsional untuk mengganti widget WebView YouTube saat pengujian unit/widget.
typedef VideoPlayerEmbedBuilder = Widget Function(
  BuildContext context,
  CatalogVideoItem video,
  VoidCallback onError,
);

final videoPlayerEmbedBuilderProvider =
    Provider<VideoPlayerEmbedBuilder?>((ref) => null);

/// MOB-08 — Pemutar Video YouTube tertanam (16:9), tombol Buka di YouTube,
/// dan penanganan error callback rapi tanpa crash (FR-006, AC-006).
class VideoPlayerScreen extends ConsumerStatefulWidget {
  const VideoPlayerScreen({
    super.key,
    required this.args,
  });

  final VideoPlayerRouteArgs args;

  @override
  ConsumerState<VideoPlayerScreen> createState() => _VideoPlayerScreenState();
}

class _VideoPlayerScreenState extends ConsumerState<VideoPlayerScreen> {
  late CatalogVideoItem _currentVideo;
  YoutubePlayerController? _controller;
  StreamSubscription<YoutubePlayerValue>? _valueSubscription;
  bool _hasPlayerError = false;
  bool _openingExternal = false;

  @override
  void initState() {
    super.initState();
    _currentVideo = widget.args.video;
    _initPlayerIfNeeded();
  }

  void _initPlayerIfNeeded() {
    _disposeController();

    if (!isValidYoutubeVideoId(_currentVideo.youtubeVideoId)) {
      setState(() {
        _hasPlayerError = true;
      });
      return;
    }

    final customBuilder = ref.read(videoPlayerEmbedBuilderProvider);
    if (customBuilder != null) {
      setState(() {
        _hasPlayerError = false;
      });
      return;
    }

    try {
      final controller = YoutubePlayerController(
        params: const YoutubePlayerParams(
          showFullscreenButton: true,
          enableCaption: true,
          strictRelatedVideos: true,
        ),
        onWebResourceError: (_) {
          _markPlayerError();
        },
        key: _currentVideo.youtubeVideoId,
      );

      _valueSubscription = controller.stream.listen(
        (value) {
          if (value.hasError) {
            _markPlayerError();
          }
        },
        onError: (_) {
          _markPlayerError();
        },
      );

      controller.cueVideoById(videoId: _currentVideo.youtubeVideoId);

      setState(() {
        _controller = controller;
        _hasPlayerError = false;
      });
    } catch (_) {
      _markPlayerError();
    }
  }

  void _markPlayerError() {
    if (!mounted || _hasPlayerError) return;
    setState(() {
      _hasPlayerError = true;
    });
  }

  void _disposeController() {
    _valueSubscription?.cancel();
    _valueSubscription = null;
    _controller?.close();
    _controller = null;
  }

  @override
  void dispose() {
    _disposeController();
    super.dispose();
  }

  void _selectVideo(CatalogVideoItem next) {
    if (next.id == _currentVideo.id) return;
    setState(() {
      _currentVideo = next;
      _hasPlayerError = false;
    });
    _initPlayerIfNeeded();
  }

  Future<void> _openInYoutube() async {
    if (_openingExternal) return;
    final uri = Uri.tryParse(_currentVideo.youtubeUrl) ??
        Uri.parse('https://www.youtube.com/watch?v=${_currentVideo.youtubeVideoId}');

    setState(() => _openingExternal = true);
    try {
      final launched = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (!launched && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Tidak dapat membuka aplikasi YouTube di perangkat ini.'),
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Gagal membuka tautan YouTube eksternal.'),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _openingExternal = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final customBuilder = ref.watch(videoPlayerEmbedBuilderProvider);
    final siblingVideos = widget.args.siblingVideos
        .where((v) => v.id != _currentVideo.id)
        .toList(growable: false);

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Text(
          widget.args.fromRemediation
              ? 'Video Perbaikan Topik'
              : 'Pemutar Video',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        leading: IconButton(
          tooltip: 'Kembali',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Area Pemutar 16:9 atau Error Callback Rapi (AC-006)
              if (_hasPlayerError)
                Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: ErrorState(
                    title: 'Video tidak tersedia saat ini',
                    message:
                        'Tautan video YouTube rusak, telah dihapus, atau tidak dapat diputar di dalam aplikasi.',
                    onBack: () => context.pop(),
                    backLabel: 'Kembali',
                  ),
                )
              else
                AspectRatio(
                  aspectRatio: 16 / 9,
                  child: Container(
                    color: Colors.black,
                    child: customBuilder != null
                        ? customBuilder(context, _currentVideo, _markPlayerError)
                        : _controller != null
                            ? YoutubePlayer(
                                controller: _controller!,
                                aspectRatio: 16 / 9,
                              )
                            : const Center(
                                child: CircularProgressIndicator(
                                  color: Colors.white,
                                ),
                              ),
                  ),
                ),

              // Informasi Video & Tombol Buka di YouTube
              Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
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
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const ExcludeSemantics(
                            child: Icon(
                              Icons.folder_copy_rounded,
                              size: 14,
                              color: AppColors.primary500,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              widget.args.topicTitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primary500,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      _currentVideo.title,
                      style: textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                        fontSize: 18,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    // Tombol Sekunder Buka di YouTube (min touch target >= 48dp)
                    OutlinedButton.icon(
                      onPressed: _openingExternal ? null : _openInYoutube,
                      icon: const Icon(Icons.open_in_new_rounded, size: 18),
                      label: Text(
                        _openingExternal
                            ? 'Membuka YouTube...'
                            : 'Buka di YouTube',
                      ),
                    ),

                    if (widget.args.fromRemediation) ...[
                      const SizedBox(height: AppSpacing.md),
                      Container(
                        padding: const EdgeInsets.all(AppSpacing.md),
                        decoration: BoxDecoration(
                          color: AppColors.primary50,
                          borderRadius:
                              BorderRadius.circular(AppSpacing.radiusControl),
                        ),
                        child: Text(
                          'Tekan tombol Kembali di kiri atas untuk langsung kembali ke halaman Hasil Evaluasi & Smart Remediation.',
                          style: textTheme.bodySmall?.copyWith(
                            color: AppColors.primary600,
                          ),
                        ),
                      ),
                    ],

                    // Daftar Video Lain pada Topik yang Sama (disembunyikan saat dari Remediasi)
                    if (!widget.args.fromRemediation &&
                        siblingVideos.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.lg),
                      Text(
                        'Video Lain pada Topik Ini',
                        style: textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      ListView.separated(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemCount: siblingVideos.length,
                        separatorBuilder: (_, __) =>
                            const SizedBox(height: AppSpacing.sm),
                        itemBuilder: (context, index) {
                          final item = siblingVideos[index];
                          return Card(
                            key: ValueKey(item.id),
                            clipBehavior: Clip.antiAlias,
                            child: InkWell(
                              onTap: () => _selectVideo(item),
                              child: Padding(
                                padding: const EdgeInsets.all(AppSpacing.sm),
                                child: Row(
                                  children: [
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(8),
                                      child: SizedBox(
                                        width: 96,
                                        height: 54,
                                        child: item.thumbnailUrl.isNotEmpty
                                            ? Image.network(
                                                item.thumbnailUrl,
                                                fit: BoxFit.cover,
                                                errorBuilder: (_, __, ___) =>
                                                    Container(
                                                  color: AppColors.primary50,
                                                  child: const Icon(
                                                    Icons.ondemand_video_rounded,
                                                    color: AppColors.primary500,
                                                  ),
                                                ),
                                              )
                                            : Container(
                                                color: AppColors.primary50,
                                                child: const Icon(
                                                  Icons.ondemand_video_rounded,
                                                  color: AppColors.primary500,
                                                ),
                                              ),
                                      ),
                                    ),
                                    const SizedBox(width: AppSpacing.md),
                                    Expanded(
                                      child: Text(
                                        item.title,
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: textTheme.titleSmall?.copyWith(
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                    const ExcludeSemantics(
                                      child: Icon(
                                        Icons.play_circle_outline_rounded,
                                        color: AppColors.primary500,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
