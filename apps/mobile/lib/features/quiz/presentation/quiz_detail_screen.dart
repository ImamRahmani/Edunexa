import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/status_badge.dart';
import '../data/quiz_draft_storage.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';

/// MOB-11 — Detail Pra-Latihan dengan CTA Dinamis & Guard Double-Tap (FR-008, FR-009, FR-011, AUD-M4A-001).
class QuizDetailScreen extends ConsumerStatefulWidget {
  const QuizDetailScreen({
    super.key,
    required this.packageId,
  });

  final String packageId;

  @override
  ConsumerState<QuizDetailScreen> createState() => _QuizDetailScreenState();
}

class _QuizDetailScreenState extends ConsumerState<QuizDetailScreen> {
  bool _loading = true;
  bool _starting = false;
  String? _errorMessage;
  StudentQuizDetailResponse? _detail;

  @override
  void initState() {
    super.initState();
    _loadDetail();
  }

  Future<void> _loadDetail() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final res = await ref
          .read(quizRepositoryProvider)
          .getPackageDetail(widget.packageId);
      if (!mounted) return;
      setState(() {
        _detail = res;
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
        _errorMessage = 'Gagal memuat detail paket latihan. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  Future<void> _handleStartOrResume() async {
    // Guard anti double-tap (AUD-M4A-001)
    if (_starting || _detail == null || !_detail!.canStart) return;

    setState(() => _starting = true);
    try {
      final session = await ref
          .read(quizRepositoryProvider)
          .startOrResumeQuiz(widget.packageId);
      if (!mounted) return;

      if (session.isAutoSubmitted) {
        final targetAttemptId =
            session.attemptId ?? session.result?.attemptId ?? '';
        if (targetAttemptId.isNotEmpty) {
          await ref.read(quizDraftStorageProvider).clearDraft(targetAttemptId);
        }
        if (!mounted) return;
        setState(() => _starting = false);
        await context.push(
          '/quizzes/attempts/$targetAttemptId/result',
          extra: QuizResultRouteArgs(
            attemptId: targetAttemptId,
            initialResult: session.result,
          ),
        );
        if (mounted) {
          _loadDetail();
        }
        return;
      }

      setState(() => _starting = false);
      await context.push(
        '/quizzes/${widget.packageId}/take',
        extra: QuizTakingRouteArgs(
          packageId: widget.packageId,
          initialSession: session,
        ),
      );
      if (mounted) {
        _loadDetail();
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _starting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.message),
          backgroundColor: AppColors.dangerText,
        ),
      );
      if (e.errorCode == 'DAILY_QUOTA_EXCEEDED') {
        _loadDetail();
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _starting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Gagal memulai sesi latihan. Silakan coba lagi.'),
          backgroundColor: AppColors.dangerText,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final detail = _detail;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Detail Latihan'),
        leading: IconButton(
          tooltip: 'Kembali',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: _loading
            ? Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  children: const [
                    SkeletonCard(lines: 4),
                    SizedBox(height: AppSpacing.md),
                    SkeletonCard(lines: 4),
                  ],
                ),
              )
            : _errorMessage != null || detail == null
                ? Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ErrorState(
                        title: 'Gagal memuat detail latihan',
                        message: _errorMessage ??
                            'Informasi paket latihan tidak tersedia.',
                        onRetry: _loadDetail,
                        onBack: () => context.pop(),
                      ),
                    ),
                  )
                : Column(
                    children: [
                      Expanded(
                        child: RefreshIndicator(
                          color: AppColors.primary500,
                          onRefresh: _loadDetail,
                          child: SingleChildScrollView(
                            physics: const AlwaysScrollableScrollPhysics(),
                            padding: const EdgeInsets.all(AppSpacing.md),
                            child: _buildBodyContent(context, detail),
                          ),
                        ),
                      ),
                      _buildBottomCtaBar(context, detail),
                    ],
                  ),
      ),
    );
  }

  Widget _buildBodyContent(
    BuildContext context,
    StudentQuizDetailResponse detail,
  ) {
    final textTheme = Theme.of(context).textTheme;
    final quiz = detail.quiz;
    final quota = detail.quota;
    final session = detail.inProgressAttempt;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Banner informasi bila sesi tertunda baru saja dikumpulkan otomatis saat dibuka kembali
        if (detail.autoSubmittedAttemptId != null &&
            detail.autoSubmittedAttemptId!.isNotEmpty) ...[
          Container(
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(
              color: AppColors.warningBg,
              borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
              border: Border.all(
                color: AppColors.warningIcon.withValues(alpha: 0.4),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const ExcludeSemantics(
                      child: Icon(
                        Icons.info_outline_rounded,
                        size: 20,
                        color: AppColors.warningText,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        'Sesi latihan Anda sebelumnya telah melewati batas waktu dan dikumpulkan otomatis.',
                        style: textTheme.bodySmall?.copyWith(
                          color: AppColors.warningText,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                OutlinedButton.icon(
                  onPressed: () {
                    context.push(
                      '/quizzes/attempts/${detail.autoSubmittedAttemptId}/result',
                      extra: QuizResultRouteArgs(
                        attemptId: detail.autoSubmittedAttemptId!,
                      ),
                    );
                  },
                  icon: const Icon(Icons.analytics_outlined, size: 18),
                  label: const Text('Lihat Hasil Sesi Sebelumnya'),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],

        // Header Paket
        Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.xs,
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
                    if (detail.ctaState == QuizCtaState.resume)
                      const StatusBadge(
                        variant: StatusBadgeVariant.warning,
                        label: 'Sedang Dikerjakan',
                      ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  quiz.title,
                  style: textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (quiz.description != null &&
                    quiz.description!.trim().isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    quiz.description!.trim(),
                    style: textTheme.bodyMedium,
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),

        // Kartu Ringkasan Informasi (Jumlah Soal, Durasi, Kuota Harian WITA)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Informasi Paket',
                  style: textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.md),
                _InfoMetricRow(
                  icon: Icons.help_outline_rounded,
                  label: 'Jumlah Soal',
                  value: '${quiz.questionCount} soal pilihan ganda',
                ),
                const Divider(height: 20, color: AppColors.borderSubtle),
                _InfoMetricRow(
                  icon: Icons.timer_outlined,
                  label: 'Durasi Timer',
                  value: formatDurationLabel(quiz.durationMinutes),
                ),
                const Divider(height: 20, color: AppColors.borderSubtle),
                _InfoMetricRow(
                  icon: Icons.repeat_rounded,
                  label: 'Sisa Kuota Hari Ini',
                  value:
                      '${quota.remainingQuotaToday}/${quota.dailyQuotaLimit} hari ini — reset ${quota.quotaResetLabel}',
                  valueColor: quota.remainingQuotaToday <= 0 &&
                          detail.ctaState != QuizCtaState.resume
                      ? AppColors.dangerText
                      : AppColors.textPrimary,
                ),
                if (session != null) ...[
                  const Divider(height: 20, color: AppColors.borderSubtle),
                  _InfoMetricRow(
                    icon: Icons.bookmark_added_outlined,
                    label: 'Progres Tersimpan',
                    value: session.remainingSeconds != null
                        ? '${session.answeredCount}/${quiz.questionCount} soal terjawab • Sisa ${formatCountdown(session.remainingSeconds!)}'
                        : '${session.answeredCount}/${quiz.questionCount} soal terjawab',
                    valueColor: AppColors.primary600,
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),

        // Daftar Topik yang Diujikan
        if (quiz.topics.isNotEmpty) ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Topik yang Diujikan (${quiz.topics.length})',
                    style: textTheme.titleMedium,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: quiz.topics
                        .map(
                          (topic) => Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 6,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.neutralBg,
                              borderRadius:
                                  BorderRadius.circular(AppSpacing.radiusPill),
                            ),
                            child: Text(
                              '${topic.topicTitle} (${topic.questionCount})',
                              style: textTheme.labelSmall?.copyWith(
                                color: AppColors.textPrimary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        )
                        .toList(growable: false),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],

        // Aturan Singkat Pengerjaan
        Card(
          color: AppColors.primary50.withValues(alpha: 0.65),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Aturan Pengerjaan',
                  style: textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary600,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                const _RuleBullet(
                  text:
                      'Setiap pilihan jawaban tersimpan otomatis ke perangkat dan server.',
                ),
                const SizedBox(height: 6),
                const _RuleBullet(
                  text:
                      'Jika aplikasi tertutup saat mengerjakan, sesi dapat dilanjutkan tanpa mengurangi kuota harian.',
                ),
                const SizedBox(height: 6),
                const _RuleBullet(
                  text:
                      'Soal kosong bernilai 0. Topik dengan skor di bawah 60% akan mendapat rekomendasi materi perbaikan.',
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildBottomCtaBar(
    BuildContext context,
    StudentQuizDetailResponse detail,
  ) {
    final textTheme = Theme.of(context).textTheme;
    final isQuotaExceeded = detail.ctaState == QuizCtaState.quotaExceeded;
    final isResume = detail.ctaState == QuizCtaState.resume;

    final String buttonLabel;
    if (_starting) {
      buttonLabel = isResume ? 'Melanjutkan Latihan...' : 'Memulai Latihan...';
    } else if (isResume) {
      buttonLabel = 'Lanjutkan Latihan';
    } else if (isQuotaExceeded) {
      buttonLabel = 'Mulai Latihan';
    } else {
      buttonLabel = 'Mulai Latihan';
    }

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(
          top: BorderSide(color: AppColors.borderSubtle),
        ),
      ),
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (isQuotaExceeded) ...[
            Container(
              padding: const EdgeInsets.symmetric(
                horizontal: 12,
                vertical: 10,
              ),
              decoration: BoxDecoration(
                color: AppColors.dangerBg,
                borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const ExcludeSemantics(
                    child: Icon(
                      Icons.block_rounded,
                      size: 18,
                      color: AppColors.dangerText,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      'Batas 3 percobaan hari ini tercapai. Reset pukul 00:00 WITA.',
                      style: textTheme.bodySmall?.copyWith(
                        color: AppColors.dangerText,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
          ] else if (isResume) ...[
            Text(
              'Melanjutkan sesi tertunda tidak mengurangi kuota harian Anda.',
              textAlign: TextAlign.center,
              style: textTheme.labelSmall?.copyWith(
                color: AppColors.primary600,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          ElevatedButton(
            onPressed: (_starting || !detail.canStart)
                ? null
                : _handleStartOrResume,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_starting) ...[
                  const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                ],
                Flexible(
                  child: Text(
                    buttonLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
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

class _InfoMetricRow extends StatelessWidget {
  const _InfoMetricRow({
    required this.icon,
    required this.label,
    required this.value,
    this.valueColor,
  });

  final IconData icon;
  final String label;
  final String value;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ExcludeSemantics(
          child: Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppColors.primary50,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: AppColors.primary500),
          ),
        ),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: textTheme.labelSmall?.copyWith(
                  color: AppColors.textSecondary,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                value,
                style: textTheme.bodyMedium?.copyWith(
                  color: valueColor ?? AppColors.textPrimary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _RuleBullet extends StatelessWidget {
  const _RuleBullet({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.only(top: 6),
          child: ExcludeSemantics(
            child: Icon(
              Icons.circle,
              size: 6,
              color: AppColors.primary600,
            ),
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Text(
            text,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: AppColors.textPrimary,
                ),
          ),
        ),
      ],
    );
  }
}
