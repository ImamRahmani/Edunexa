import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:pdfrx/pdfrx.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../data/catalog_repository.dart';
import '../data/pdf_download_saver.dart';
import '../domain/catalog_models.dart';

/// Builder opsional untuk mengganti widget PdfViewer native PDFium saat widget test di Dart VM.
typedef PdfViewerWidgetBuilder = Widget Function(
  BuildContext context,
  Uint8List bytes,
  CatalogPdfItem pdf,
  void Function(int page, int total) onPageChanged,
);

final pdfViewerWidgetBuilderProvider =
    Provider<PdfViewerWidgetBuilder?>((ref) => null);

/// MOB-09 — Pembaca PDF dalam aplikasi (`pdfrx`) + Unduh ke Downloads Android (`MediaStore`)
/// dengan penanganan error + tombol Coba Lagi (FR-007, AC-007, ADR-006).
class PdfViewerScreen extends ConsumerStatefulWidget {
  const PdfViewerScreen({
    super.key,
    required this.args,
  });

  final PdfViewerRouteArgs args;

  @override
  ConsumerState<PdfViewerScreen> createState() => _PdfViewerScreenState();
}

class _PdfViewerScreenState extends ConsumerState<PdfViewerScreen> {
  final PdfViewerController _pdfController = PdfViewerController();

  bool _loading = true;
  bool _downloading = false;
  String? _errorMessage;
  Uint8List? _pdfBytes;
  int _currentPage = 1;
  int _totalPages = 0;

  @override
  void initState() {
    super.initState();
    _loadPdf();
  }

  Future<void> _loadPdf() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final bytes = await ref
          .read(catalogRepositoryProvider)
          .fetchPdfBytes(widget.args.pdf.id);
      if (!mounted) return;
      setState(() {
        _pdfBytes = bytes;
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
        _errorMessage =
            'Gagal memuat berkas PDF. Periksa koneksi internet Anda lalu coba lagi.';
        _loading = false;
      });
    }
  }

  Future<void> _downloadPdf() async {
    if (_downloading) return;
    setState(() => _downloading = true);

    try {
      final bytes = _pdfBytes ??
          await ref
              .read(catalogRepositoryProvider)
              .fetchPdfBytes(widget.args.pdf.id, download: true);
      final savedPath = await ref.read(pdfDownloadSaverProvider).savePdf(
            fileName: widget.args.pdf.originalFilename,
            bytes: bytes,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('PDF berhasil disimpan ke $savedPath'),
          backgroundColor: AppColors.successText,
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.message),
          backgroundColor: AppColors.dangerText,
          action: SnackBarAction(
            label: 'Coba Lagi',
            textColor: Colors.white,
            onPressed: _downloadPdf,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            e.toString().replaceFirst('Exception: ', '').trim().isNotEmpty
                ? e.toString().replaceFirst('Exception: ', '').trim()
                : 'Gagal mengunduh file PDF. Silakan coba lagi.',
          ),
          backgroundColor: AppColors.dangerText,
          action: SnackBarAction(
            label: 'Coba Lagi',
            textColor: Colors.white,
            onPressed: _downloadPdf,
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _downloading = false);
      }
    }
  }

  void _zoomIn() {
    if (_pdfController.isReady) {
      _pdfController.zoomUp();
    }
  }

  void _zoomOut() {
    if (_pdfController.isReady) {
      _pdfController.zoomDown();
    }
  }

  @override
  Widget build(BuildContext context) {
    final customBuilder = ref.watch(pdfViewerWidgetBuilderProvider);
    final pdf = widget.args.pdf;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Kembali',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.pop(),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              pdf.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            Text(
              widget.args.fromRemediation
                  ? 'Modul Perbaikan • ${widget.args.topicTitle} • ${formatPdfFileSize(pdf.fileSizeBytes)}'
                  : '${widget.args.topicTitle} • ${formatPdfFileSize(pdf.fileSizeBytes)}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AppColors.textSecondary,
                  ),
            ),
          ],
        ),
      ),
      body: SafeArea(
        child: _loading
            ? Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  children: const [
                    SkeletonCard(lines: 6),
                    SizedBox(height: AppSpacing.md),
                    SkeletonCard(lines: 6),
                  ],
                ),
              )
            : _errorMessage != null || _pdfBytes == null
                ? Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ErrorState(
                        title: 'Gagal memuat modul PDF',
                        message: _errorMessage ??
                            'Berkas PDF tidak dapat ditampilkan saat ini.',
                        onRetry: _loadPdf,
                        onBack: () => context.pop(),
                      ),
                    ),
                  )
                : Column(
                    children: [
                      Expanded(
                        child: customBuilder != null
                            ? customBuilder(
                                context,
                                _pdfBytes!,
                                pdf,
                                (page, total) {
                                  if (!mounted) return;
                                  setState(() {
                                    _currentPage = page;
                                    _totalPages = total;
                                  });
                                },
                              )
                            : PdfViewer.data(
                                _pdfBytes!,
                                sourceName: 'edunexa-pdf-${pdf.id}',
                                controller: _pdfController,
                                params: PdfViewerParams(
                                  backgroundColor: AppColors.canvas,
                                  onDocumentChanged: (doc) {
                                    if (!mounted) return;
                                    setState(() {
                                      _totalPages = doc?.pages.length ?? 0;
                                    });
                                  },
                                  onPageChanged: (pageNumber) {
                                    if (!mounted || pageNumber == null) return;
                                    setState(() {
                                      _currentPage = pageNumber;
                                    });
                                  },
                                  errorBannerBuilder:
                                      (context, error, stackTrace, documentRef) {
                                    return Center(
                                      child: Padding(
                                        padding: const EdgeInsets.all(
                                          AppSpacing.md,
                                        ),
                                        child: ErrorState(
                                          title: 'PDF tidak dapat dirender',
                                          message:
                                              'Terjadi kendala saat menampilkan halaman PDF.',
                                          onRetry: _loadPdf,
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                      ),

                      // Bar Kontrol Bawah: Nomor Halaman, Zoom, dan Tombol Pill Unduh PDF
                      Container(
                        decoration: const BoxDecoration(
                          color: AppColors.surface,
                          border: Border(
                            top: BorderSide(color: AppColors.borderSubtle),
                          ),
                        ),
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                          vertical: AppSpacing.sm,
                        ),
                        child: Row(
                          children: [
                            // Kontrol Zoom & Halaman
                            IconButton(
                              tooltip: 'Perkecil halaman',
                              onPressed: _zoomOut,
                              icon: const Icon(Icons.zoom_out_rounded),
                            ),
                            Expanded(
                              child: Text(
                                _totalPages > 0
                                    ? 'Hal. $_currentPage / $_totalPages'
                                    : 'Siap dibaca',
                                textAlign: TextAlign.center,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: Theme.of(context)
                                    .textTheme
                                    .labelMedium
                                    ?.copyWith(color: AppColors.textPrimary),
                              ),
                            ),
                            IconButton(
                              tooltip: 'Perbesar halaman',
                              onPressed: _zoomIn,
                              icon: const Icon(Icons.zoom_in_rounded),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            ElevatedButton.icon(
                              onPressed: _downloading ? null : _downloadPdf,
                              style: ElevatedButton.styleFrom(
                                shape: const StadiumBorder(),
                                minimumSize: const Size(
                                  124,
                                  AppSpacing.minTouchTarget,
                                ),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: AppSpacing.md,
                                ),
                              ),
                              icon: _downloading
                                  ? const SizedBox(
                                      width: 16,
                                      height: 16,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Icon(
                                      Icons.download_rounded,
                                      size: 18,
                                    ),
                              label: Text(
                                _downloading ? 'Menyimpan...' : 'Unduh PDF',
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
