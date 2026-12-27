import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/edu_illustrations.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/soft_surface.dart';
import '../../../core/widgets/status_badge.dart';
import '../../catalog/domain/catalog_models.dart';
import '../data/quiz_draft_storage.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';

/// MOB-13 — Hasil Evaluasi, Animated Score Ring & Rule-Based Smart Remediation
/// (FR-012–FR-017, BR-008, AC-012–AC-017).
class QuizResultScreen extends ConsumerStatefulWidget {
  const QuizResultScreen({
    super.key,
    required this.args,
  });

  final QuizResultRouteArgs args;

  @override
  ConsumerState<QuizResultScreen> createState() => _QuizResultScreenState();
}

class _QuizResultScreenState extends ConsumerState<QuizResultScreen> {
  bool _loading = false;
  bool _retrying = false;
  String? _errorMessage;
  QuizResultData? _result;

  @override
  void initState() {
    super.initState();
    if (widget.args.initialResult != null) {
      _result = widget.args.initialResult;
    } else {
      _loadResult();
    }
  }

  Future<void> _loadResult() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final res = await ref
          .read(quizRepositoryProvider)
          .getAttemptResult(widget.args.attemptId);
      if (!mounted) return;
      setState(() {
        _result = res;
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
        _errorMessage = 'Gagal memuat hasil evaluasi. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  void _openReview(QuizResultData result) {
    context.push(
      '/quizzes/attempts/${result.attemptId}/review',
      extra: QuizReviewRouteArgs(
        attemptId: result.attemptId,
        initialResult: result,
      ),
    );
  }

  void _openRemediationVideo(
    RemediationTopicBlock topic,
    RemediationVideoItem video,
  ) {
    final catalogVideo = CatalogVideoItem(
      id: video.id,
      topicId: topic.topicId,
      title: video.title,
      youtubeUrl: video.youtubeUrl,
      youtubeVideoId: video.youtubeVideoId,
      thumbnailUrl:
          'https://img.youtube.com/vi/${video.youtubeVideoId}/hqdefault.jpg',
      displayOrder: video.displayOrder,
    );

    // Wajib menggunakan context.push dengan fromRemediation: true agar Back kembali ke MOB-13.
    context.push(
      '/materials/videos/${video.id}',
      extra: VideoPlayerRouteArgs(
        video: catalogVideo,
        topicTitle: topic.topicTitle,
        fromRemediation: true,
      ),
    );
  }

  void _openRemediationPdf(
    RemediationTopicBlock topic,
    RemediationPdfItem pdf,
  ) {
    final catalogPdf = CatalogPdfItem(
      id: pdf.id,
      topicId: topic.topicId,
      title: pdf.title,
      originalFilename: pdf.originalFilename,
      fileSizeBytes: pdf.fileSizeBytes,
      displayOrder: pdf.displayOrder,
      streamPath: pdf.streamPath,
    );

    // Wajib menggunakan context.push dengan fromRemediation: true agar Back kembali ke MOB-13.
    context.push(
      '/materials/pdfs/${pdf.id}',
      extra: PdfViewerRouteArgs(
        pdf: catalogPdf,
        topicTitle: topic.topicTitle,
        fromRemediation: true,
      ),
    );
  }

  Future<void> _handleRetryQuiz(QuizResultData result) async {
    if (_retrying || !result.canRetry) return;
    setState(() => _retrying = true);

    try {
      final session = await ref
          .read(quizRepositoryProvider)
          .startOrResumeQuiz(result.packageId);
      if (!mounted) return;

      if (session.isAutoSubmitted) {
        final targetId = session.attemptId ?? session.result?.attemptId ?? '';
        if (targetId.isNotEmpty) {
          await ref.read(quizDraftStorageProvider).clearDraft(targetId);
        }
        if (!mounted) return;
        setState(() => _retrying = false);
        context.pushReplacement(
          '/quizzes/attempts/$targetId/result',
          extra: QuizResultRouteArgs(
            attemptId: targetId,
            initialResult: session.result,
          ),
        );
        return;
      }

      setState(() => _retrying = false);
      context.pushReplacement(
        '/quizzes/${result.packageId}/take',
        extra: QuizTakingRouteArgs(
          packageId: result.packageId,
          initialSession: session,
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _retrying = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.message),
          backgroundColor: AppColors.dangerText,
        ),
      );
      _loadResult();
    } catch (_) {
      if (!mounted) return;
      setState(() => _retrying = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Gagal memulai latihan ulang. Silakan coba lagi.'),
          backgroundColor: AppColors.dangerText,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Hasil Evaluasi'),
        leading: IconButton(
          tooltip: 'Kembali',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Column(
                  children: [
                    SkeletonCard(lines: 4),
                    SizedBox(height: AppSpacing.md),
                    SkeletonCard(lines: 3),
                    SizedBox(height: AppSpacing.md),
                    SkeletonCard(lines: 3),
                  ],
                ),
              )
            : _errorMessage != null || result == null
                ? Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ErrorState(
                        title: 'Gagal memuat hasil evaluasi',
                        message:
                            _errorMessage ?? 'Data hasil tidak ditemukan.',
                        onRetry: _loadResult,
                        onBack: () => context.pop(),
                      ),
                    ),
                  )
                : Column(
                    children: [
                      Expanded(
                        child: RefreshIndicator(
                          color: AppColors.primary500,
                          onRefresh: _loadResult,
                          child: SingleChildScrollView(
                            physics: const AlwaysScrollableScrollPhysics(),
                            padding: const EdgeInsets.fromLTRB(
                              AppSpacing.md,
                              8,
                              AppSpacing.md,
                              AppSpacing.lg,
                            ),
                            child: FadeSlideEntrance(
                              child: _buildResultContent(context, result),
                            ),
                          ),
                        ),
                      ),
                      _buildFooterRetryBar(context, result),
                    ],
                  ),
      ),
    );
  }

  Widget _buildResultContent(BuildContext context, QuizResultData result) {
    final textTheme = Theme.of(context).textTheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // 1. Banner Opsional Auto-Submitted (AC-010)
        if (result.autoSubmitted) ...[
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.warningBg,
              borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.timer_off_outlined,
                    size: 18,
                    color: AppColors.warningText,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    result.autoSubmittedBanner ??
                        'Waktu pengerjaan habis. Jawaban Anda dikumpulkan secara otomatis.',
                    style: textTheme.bodySmall?.copyWith(
                      color: AppColors.warningText,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
        ],

        // 2. Kartu Skor Total dengan Animated Score Ring (inspirasi Layar 9 EduLearn)
        SoftCard(
          padding: const EdgeInsets.fromLTRB(20, 22, 20, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(child: ProgramTagPill(label: result.programName)),
              const SizedBox(height: 8),
              Text(
                result.packageTitle,
                textAlign: TextAlign.center,
                style: textTheme.titleLarge,
              ),
              const SizedBox(height: 3),
              Text(
                result.submittedAtWita,
                textAlign: TextAlign.center,
                style: textTheme.labelSmall,
              ),
              const SizedBox(height: 18),

              Center(
                child: AnimatedScoreRing(
                  score: result.summary.totalScore,
                  allPassed: result.allTopicsPassed,
                ),
              ),
              const SizedBox(height: 12),

              Center(
                child: StatusBadge(
                  variant: result.allTopicsPassed
                      ? StatusBadgeVariant.success
                      : StatusBadgeVariant.danger,
                  label: result.allTopicsPassed
                      ? 'Lulus Semua Topik'
                      : 'Perlu Perbaikan',
                ),
              ),
              const SizedBox(height: 18),

              Row(
                children: [
                  Expanded(
                    child: _SummaryCountBox(
                      label: 'Benar',
                      count: result.summary.correctCount,
                      bgColor: AppColors.successBg,
                      fgColor: AppColors.successText,
                      icon: Icons.check_circle_rounded,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _SummaryCountBox(
                      label: 'Salah',
                      count: result.summary.wrongCount,
                      bgColor: AppColors.dangerBg,
                      fgColor: AppColors.dangerText,
                      icon: Icons.cancel_rounded,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _SummaryCountBox(
                      label: 'Kosong',
                      count: result.summary.unansweredCount,
                      bgColor: AppColors.neutralBg,
                      fgColor: AppColors.neutralText,
                      icon: Icons.remove_circle_rounded,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              OutlinedButton.icon(
                onPressed: () => _openReview(result),
                icon: const Icon(Icons.menu_book_rounded, size: 18),
                label: const Text('Lihat Pembahasan Lengkap'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 22),

        // 3. Rincian Skor per Topik (>= 60% Hijau Lulus, < 60% Merah Lemah)
        Text('Rincian Skor per Topik', style: textTheme.titleLarge),
        const SizedBox(height: 10),
        SoftCard(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              for (var i = 0; i < result.topicScores.length; i++) ...[
                _TopicScoreRow(topic: result.topicScores[i]),
                if (i < result.topicScores.length - 1)
                  const Divider(height: 24),
              ],
            ],
          ),
        ),
        const SizedBox(height: 22),

        // 4. Smart Remediation (BR-008, AC-014–AC-017)
        if (result.allTopicsPassed)
          _AppreciationCard(
            message: result.appreciationMessage ??
                'Selamat! Seluruh topik pada latihan ini telah memenuhi target (≥ 60%).',
          )
        else ...[
          Row(
            children: [
              Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(
                  color: AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const ExcludeSemantics(
                  child: Icon(
                    Icons.auto_fix_high_rounded,
                    size: 17,
                    color: AppColors.dangerIcon,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text('Perlu Diperbaiki', style: textTheme.titleLarge),
              ),
            ],
          ),
          const SizedBox(height: 10),
          ...result.remediation.map(
            (block) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: _RemediationTopicCard(
                key: ValueKey('rem_${block.topicId}'),
                block: block,
                onTapVideo: (video) => _openRemediationVideo(block, video),
                onTapPdf: (pdf) => _openRemediationPdf(block, pdf),
              ),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildFooterRetryBar(BuildContext context, QuizResultData result) {
    final textTheme = Theme.of(context).textTheme;
    final buttonText = _retrying
        ? 'Memulai Latihan...'
        : 'Kerjakan Ulang (Sisa Kuota: ${result.quota.remainingQuotaToday}/${result.quota.dailyQuotaLimit})';

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        boxShadow: AppColors.shadowNav,
      ),
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, 12, AppSpacing.md, 16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (!result.canRetry &&
              result.retryBlockedReason != null &&
              result.retryBlockedReason!.isNotEmpty) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: AppColors.neutralBg,
                borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const ExcludeSemantics(
                    child: Icon(
                      Icons.info_outline_rounded,
                      size: 18,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      result.retryBlockedReason!,
                      style: textTheme.bodySmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
          ],
          DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
              boxShadow: (_retrying || !result.canRetry)
                  ? null
                  : AppColors.shadowPrimary,
            ),
            child: ElevatedButton(
              onPressed: (_retrying || !result.canRetry)
                  ? null
                  : () => _handleRetryQuiz(result),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (_retrying) ...[
                    const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(
                      buttonText,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SummaryCountBox extends StatelessWidget {
  const _SummaryCountBox({
    required this.label,
    required this.count,
    required this.bgColor,
    required this.fgColor,
    required this.icon,
  });

  final String label;
  final int count;
  final Color bgColor;
  final Color fgColor;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 11, horizontal: 6),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        children: [
          ExcludeSemantics(child: Icon(icon, size: 18, color: fgColor)),
          const SizedBox(height: 4),
          Text(
            '$count',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: fgColor,
            ),
          ),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: fgColor,
            ),
          ),
        ],
      ),
    );
  }
}

class _TopicScoreRow extends StatelessWidget {
  const _TopicScoreRow({required this.topic});

  final QuizTopicScoreItem topic;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final passed = !topic.isWeak;
    final barColor = passed ? AppColors.successIcon : AppColors.dangerIcon;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    topic.topicTitle,
                    style: textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (topic.subjectName.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      '${topic.subjectName} · ${topic.correctCount}/${topic.totalCount} benar',
                      style: textTheme.labelSmall,
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 8),
            StatusBadge(
              variant: passed
                  ? StatusBadgeVariant.success
                  : StatusBadgeVariant.danger,
              label: '${topic.score}% • ${topic.statusLabel}',
            ),
          ],
        ),
        const SizedBox(height: 10),
        ClipRRect(
          borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
          child: LinearProgressIndicator(
            value: (topic.score / 100).clamp(0.0, 1.0),
            minHeight: 8,
            backgroundColor: AppColors.surfaceSoft,
            valueColor: AlwaysStoppedAnimation<Color>(barColor),
          ),
        ),
      ],
    );
  }
}

class _AppreciationCard extends StatelessWidget {
  const _AppreciationCard({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return SoftCard(
      color: AppColors.successBg,
      borderColor: AppColors.successIcon.withValues(alpha: 0.25),
      shadows: const [],
      padding: const EdgeInsets.all(22),
      child: Column(
        children: [
          const LayeredEmblem(
            icon: Icons.workspace_premium_rounded,
            bgColor: Colors.white,
            iconColor: AppColors.successIcon,
            size: 68,
          ),
          const SizedBox(height: 12),
          Text(
            'Hasil Sangat Baik!',
            textAlign: TextAlign.center,
            style: textTheme.titleLarge?.copyWith(
              color: AppColors.successText,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: textTheme.bodyMedium?.copyWith(
              color: AppColors.successText,
            ),
          ),
        ],
      ),
    );
  }
}

class _RemediationTopicCard extends StatelessWidget {
  const _RemediationTopicCard({
    super.key,
    required this.block,
    required this.onTapVideo,
    required this.onTapPdf,
  });

  final RemediationTopicBlock block;
  final void Function(RemediationVideoItem video) onTapVideo;
  final void Function(RemediationPdfItem pdf) onTapPdf;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return SoftCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      block.topicTitle,
                      style: textTheme.titleMedium,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${block.subjectName} · Skor ${block.score}% (${block.correctCount}/${block.totalCount})',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.dangerText,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              const StatusBadge(
                variant: StatusBadgeVariant.danger,
                label: 'Lemah',
              ),
            ],
          ),
          const SizedBox(height: 12),

          if (block.hasVideos && block.videos.isNotEmpty) ...[
            ...block.videos.map(
              (video) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Material(
                  key: ValueKey('rem_video_${video.id}'),
                  color: AppColors.primary50,
                  borderRadius: BorderRadius.circular(14),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => onTapVideo(video),
                    child: Container(
                      constraints: const BoxConstraints(
                        minHeight: AppSpacing.minTouchTarget,
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 10,
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 36,
                            height: 36,
                            decoration: const BoxDecoration(
                              color: AppColors.primary500,
                              shape: BoxShape.circle,
                            ),
                            child: const ExcludeSemantics(
                              child: Icon(
                                Icons.play_arrow_rounded,
                                size: 22,
                                color: Colors.white,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  video.title,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: textTheme.titleSmall,
                                ),
                                const Text(
                                  'Tonton Video Perbaikan',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.primary600,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const ExcludeSemantics(
                            child: Icon(
                              Icons.chevron_right_rounded,
                              color: AppColors.primary500,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ] else ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.surfaceSoft,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  const ExcludeSemantics(
                    child: Icon(
                      Icons.videocam_off_outlined,
                      size: 18,
                      color: AppColors.textMuted,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      block.fallbackMessage ??
                          'Video perbaikan untuk topik ini belum tersedia',
                      style: textTheme.bodySmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (block.pdfModules.isNotEmpty) ...[
              const SizedBox(height: 10),
              ...block.pdfModules.map(
                (pdf) => Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Material(
                    key: ValueKey('rem_pdf_${pdf.id}'),
                    color: AppColors.categoryPinkBg.withValues(alpha: 0.55),
                    borderRadius: BorderRadius.circular(14),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => onTapPdf(pdf),
                      child: Container(
                        constraints: const BoxConstraints(
                          minHeight: AppSpacing.minTouchTarget,
                        ),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 36,
                              height: 36,
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const ExcludeSemantics(
                                child: Icon(
                                  Icons.picture_as_pdf_rounded,
                                  size: 20,
                                  color: AppColors.categoryPinkIcon,
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    pdf.title,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: textTheme.titleSmall,
                                  ),
                                  Text(
                                    'Modul PDF · ${formatPdfFileSize(pdf.fileSizeBytes)}',
                                    style: textTheme.labelSmall,
                                  ),
                                ],
                              ),
                            ),
                            const ExcludeSemantics(
                              child: Icon(
                                Icons.chevron_right_rounded,
                                color: AppColors.categoryPinkIcon,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}
