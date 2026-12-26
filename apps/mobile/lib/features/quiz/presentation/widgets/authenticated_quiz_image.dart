import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/api_exception.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../data/quiz_repository.dart';

/// Menampilkan gambar soal/pembahasan privat dari `/api/v1/media/images/:key`
/// melalui `dioProvider` terautentikasi (ADR-006) dengan fitur ketuk untuk zoom.
class AuthenticatedQuizImage extends ConsumerStatefulWidget {
  const AuthenticatedQuizImage({
    super.key,
    required this.imagePath,
    required this.semanticLabel,
    this.caption = 'Ketuk gambar untuk memperbesar',
    this.maxHeight = 220,
  });

  final String imagePath;
  final String semanticLabel;
  final String caption;
  final double maxHeight;

  @override
  ConsumerState<AuthenticatedQuizImage> createState() =>
      _AuthenticatedQuizImageState();
}

class _AuthenticatedQuizImageState
    extends ConsumerState<AuthenticatedQuizImage> {
  Uint8List? _bytes;
  bool _loading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant AuthenticatedQuizImage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.imagePath != widget.imagePath) {
      _load();
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
      _bytes = null;
    });

    try {
      final bytes = await ref
          .read(quizRepositoryProvider)
          .fetchMediaImageBytes(widget.imagePath);
      if (!mounted) return;
      setState(() {
        _bytes = bytes;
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
        _errorMessage = 'Gagal memuat gambar. Periksa koneksi Anda.';
        _loading = false;
      });
    }
  }

  void _openZoomDialog(Uint8List bytes) {
    showDialog<void>(
      context: context,
      barrierColor: Colors.black.withValues(alpha: 0.9),
      builder: (dialogContext) {
        return Dialog.fullscreen(
          backgroundColor: Colors.black,
          child: SafeArea(
            child: Stack(
              children: [
                Positioned.fill(
                  child: InteractiveViewer(
                    minScale: 1,
                    maxScale: 4,
                    child: Center(
                      child: Image.memory(
                        bytes,
                        fit: BoxFit.contain,
                        semanticLabel: widget.semanticLabel,
                      ),
                    ),
                  ),
                ),
                Positioned(
                  top: AppSpacing.sm,
                  right: AppSpacing.sm,
                  child: Material(
                    color: Colors.black.withValues(alpha: 0.65),
                    shape: const CircleBorder(),
                    child: IconButton(
                      tooltip: 'Tutup pratinjau gambar',
                      color: Colors.white,
                      icon: const Icon(Icons.close_rounded),
                      onPressed: () => Navigator.of(dialogContext).pop(),
                    ),
                  ),
                ),
                Positioned(
                  left: AppSpacing.md,
                  right: AppSpacing.md,
                  bottom: AppSpacing.md,
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.65),
                        borderRadius:
                            BorderRadius.circular(AppSpacing.radiusPill),
                      ),
                      child: const Text(
                        'Cubit layar untuk memperbesar atau memperkecil gambar',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Container(
        height: 150,
        decoration: BoxDecoration(
          color: AppColors.neutralBg,
          borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
          border: Border.all(color: AppColors.borderSubtle),
        ),
        child: const Center(
          child: SizedBox(
            width: 24,
            height: 24,
            child: CircularProgressIndicator(
              strokeWidth: 2.5,
              color: AppColors.primary500,
            ),
          ),
        ),
      );
    }

    if (_errorMessage != null || _bytes == null) {
      return Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.dangerBg.withValues(alpha: 0.45),
          borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
          border: Border.all(color: AppColors.dangerIcon.withValues(alpha: 0.3)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.broken_image_rounded,
                    size: 20,
                    color: AppColors.dangerText,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    _errorMessage ?? 'Gambar tidak dapat ditampilkan.',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AppColors.dangerText,
                          fontWeight: FontWeight.w500,
                        ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            OutlinedButton.icon(
              onPressed: _load,
              icon: const Icon(Icons.refresh_rounded, size: 18),
              label: const Text('Muat Ulang Gambar'),
            ),
          ],
        ),
      );
    }

    final bytes = _bytes!;
    return Semantics(
      button: true,
      label: '${widget.semanticLabel}. ${widget.caption}',
      child: Material(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _openZoomDialog(bytes),
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
              border: Border.all(color: AppColors.borderSubtle),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ConstrainedBox(
                  constraints: BoxConstraints(
                    minHeight: 80,
                    maxHeight: widget.maxHeight,
                  ),
                  child: Container(
                    color: AppColors.canvas,
                    padding: const EdgeInsets.all(AppSpacing.sm),
                    child: Image.memory(
                      bytes,
                      fit: BoxFit.contain,
                      semanticLabel: widget.semanticLabel,
                    ),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                    vertical: AppSpacing.sm,
                  ),
                  decoration: const BoxDecoration(
                    color: AppColors.surface,
                    border: Border(
                      top: BorderSide(color: AppColors.borderSubtle),
                    ),
                  ),
                  child: Row(
                    children: [
                      const ExcludeSemantics(
                        child: Icon(
                          Icons.zoom_in_rounded,
                          size: 16,
                          color: AppColors.primary500,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          widget.caption,
                          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                                color: AppColors.primary600,
                                fontWeight: FontWeight.w600,
                              ),
                        ),
                      ),
                    ],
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
