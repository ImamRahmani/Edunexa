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
import '../data/quiz_draft_storage.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';

/// MOB-11 — Detail Pra-Latihan dengan ringkasan visual cepat & Guard Double-Tap (FR-008, FR-009, FR-011).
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
        if (mounted) _loadDetail();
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
      if (mounted) _loadDetail();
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
            ? const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Column(
                  children: [
                    SkeletonCard(lines: 4),
                    SizedBox(height: AppSpacing.md),
                    SkeletonCard(lines: 3),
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
                            padding: const EdgeInsets.fromLTRB(
                              AppSpacing.md,
                              8,
                              AppSpacing.md,
                              AppSpacing.lg,
                            ),
                            child: FadeSlideEntrance(
                              child: _buildBodyContent(context, detail),
                            ),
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
    final quotaBlocked = quota.remainingQuotaToday <= 0 &&
        detail.ctaState != QuizCtaState.resume;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (detail.autoSubmittedAttemptId != null &&
            detail.autoSubmittedAttemptId!.isNotEmpty) ...[
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.warningBg,
              borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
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
                        'Sesi sebelumnya melewati batas waktu dan dikumpulkan otomatis.',
                        style: textTheme.bodySmall?.copyWith(
                          color: AppColors.warningText,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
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
                  label: const Text('Lihat Hasil Sebelumnya'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
        ],

        // Hero Header Paket (tanpa kotak bertumpuk)
        Container(
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF5B54F1), AppColors.primary600],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.circular(AppSpacing.radiusHero),
            boxShadow: AppColors.shadowPrimary,
          ),
          clipBehavior: Clip.antiAlias,
          child: Stack(
            children: [
              const Positioned.fill(
                child: ExcludeSemantics(
                  child: CustomPaint(painter: SoftWavePainter(opacity: 0.12)),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        ProgramTagPill(label: quiz.program.name, inverted: true),
                        if (detail.ctaState == QuizCtaState.resume)
                          const StatusBadge(
                            variant: StatusBadgeVariant.warning,
                            label: 'Sedang Dikerjakan',
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(
                      quiz.title,
                      style: const TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                        height: 1.25,
                        color: Colors.white,
                      ),
                    ),
                    if (quiz.description != null &&
                        quiz.description!.trim().isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Text(
                        quiz.description!.trim(),
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 13.5,
                          height: 1.45,
                          color: Colors.white.withValues(alpha: 0.9),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // 3 Kartu Metrik Sejajar (Soal | Durasi | Kuota) — cepat dipindai
        Row(
          children: [
            Expanded(
              child: _StatTile(
                icon: Icons.help_outline_rounded,
                iconBg: AppColors.categoryBlueBg,
                iconColor: AppColors.categoryBlueIcon,
                value: '${quiz.questionCount}',
                label: 'Soal',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _StatTile(
                icon: Icons.timer_outlined,
                iconBg: AppColors.categoryPinkBg,
                iconColor: AppColors.categoryPinkIcon,
                value: quiz.durationMinutes != null
                    ? '${quiz.durationMinutes} Mnt'
                    : 'Bebas',
                label: 'Durasi',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _StatTile(
                icon: Icons.repeat_rounded,
                iconBg: quotaBlocked
                    ? AppColors.dangerBg
                    : AppColors.categoryPurpleBg,
                iconColor: quotaBlocked
                    ? AppColors.dangerIcon
                    : AppColors.categoryPurpleIcon,
                value: '${quota.remainingQuotaToday}/${quota.dailyQuotaLimit}',
                label: 'Kuota WITA',
                valueColor: quotaBlocked ? AppColors.dangerText : null,
              ),
            ),
          ],
        ),

        if (session != null) ...[
          const SizedBox(height: 14),
          SoftCard(
            color: AppColors.primary50,
            borderColor: AppColors.primary500.withValues(alpha: 0.25),
            shadows: const [],
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.bookmark_added_rounded,
                    size: 20,
                    color: AppColors.primary600,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    session.remainingSeconds != null
                        ? 'Progres: ${session.answeredCount}/${quiz.questionCount} soal · Sisa ${formatCountdown(session.remainingSeconds!)}'
                        : 'Progres: ${session.answeredCount}/${quiz.questionCount} soal terjawab',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primary600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],

        // Daftar Topik yang Diujikan
        if (quiz.topics.isNotEmpty) ...[
          const SizedBox(height: 18),
          Text(
            'Topik Diujikan',
            style: textTheme.titleMedium,
          ),
          const SizedBox(height: 10),
          SoftCard(
            padding: const EdgeInsets.all(14),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: quiz.topics
                  .map(
                    (topic) => Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 7,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.surfaceSoft,
                        borderRadius:
                            BorderRadius.circular(AppSpacing.radiusPill),
                      ),
                      child: Text(
                        '${topic.topicTitle} · ${topic.questionCount}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                  )
                  .toList(growable: false),
            ),
          ),
        ],

        // 1 baris info ringkas (menggantikan kotak 3 paragraf aturan)
        const SizedBox(height: 16),
        Row(
          children: [
            const ExcludeSemantics(
              child: Icon(
                Icons.cloud_done_outlined,
                size: 16,
                color: AppColors.textMuted,
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Tersimpan otomatis · Reset kuota ${quota.quotaResetLabel}',
                style: textTheme.labelSmall,
              ),
            ),
          ],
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
    } else {
      buttonLabel = 'Mulai Latihan';
    }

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
          if (isQuotaExceeded) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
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
                  const SizedBox(width: 8),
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
            const SizedBox(height: 10),
          ],
          DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
              boxShadow:
                  (_starting || !detail.canStart) ? null : AppColors.shadowPrimary,
            ),
            child: ElevatedButton(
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
                    const SizedBox(width: 8),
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
          ),
        ],
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.value,
    required this.label,
    this.valueColor,
  });

  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String value;
  final String label;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return SoftCard(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14),
      child: Column(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: iconBg,
              borderRadius: BorderRadius.circular(11),
            ),
            child: ExcludeSemantics(
              child: Icon(icon, size: 19, color: iconColor),
            ),
          ),
          const SizedBox(height: 8),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              value,
              maxLines: 1,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: valueColor ?? AppColors.textPrimary,
              ),
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w500,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}
