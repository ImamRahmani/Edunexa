import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/status_badge.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';

/// Rute hasil sementara untuk melengkapi alur submit/auto-submit TASK-016.
/// Akan diperluas penuh menjadi MOB-13 (Smart Remediation) + MOB-14 pada TASK-017.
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
        _errorMessage = 'Gagal memuat hasil latihan. Silakan coba lagi.';
        _loading = false;
      });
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
            : _errorMessage != null || result == null
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ErrorState(
                        title: 'Gagal memuat hasil latihan',
                        message: _errorMessage ?? 'Data hasil tidak ditemukan.',
                        onRetry: _loadResult,
                        onBack: () => context.pop(),
                      ),
                    ),
                  )
                : SingleChildScrollView(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (result.autoSubmitted) ...[
                          Container(
                            padding: const EdgeInsets.all(AppSpacing.md),
                            decoration: BoxDecoration(
                              color: AppColors.warningBg,
                              borderRadius: BorderRadius.circular(
                                AppSpacing.radiusControl,
                              ),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const ExcludeSemantics(
                                  child: Icon(
                                    Icons.timer_off_outlined,
                                    size: 20,
                                    color: AppColors.warningText,
                                  ),
                                ),
                                const SizedBox(width: AppSpacing.sm),
                                Expanded(
                                  child: Text(
                                    result.autoSubmittedBanner ??
                                        'Waktu pengerjaan telah habis. Jawaban terakhir Anda dikumpulkan otomatis.',
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall
                                        ?.copyWith(
                                          color: AppColors.warningText,
                                          fontWeight: FontWeight.w600,
                                        ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                        ],
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(AppSpacing.lg),
                            child: Column(
                              children: [
                                Text(
                                  result.packageTitle,
                                  textAlign: TextAlign.center,
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleMedium
                                      ?.copyWith(fontWeight: FontWeight.w700),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  result.submittedAtWita,
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  '${result.summary.totalScore}',
                                  style: const TextStyle(
                                    fontSize: 48,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.primary500,
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.xs),
                                StatusBadge(
                                  variant: result.allTopicsPassed
                                      ? StatusBadgeVariant.success
                                      : StatusBadgeVariant.danger,
                                  label: result.allTopicsPassed
                                      ? 'Lulus'
                                      : 'Perlu Perbaikan',
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  'Benar ${result.summary.correctCount} • Salah ${result.summary.wrongCount} • Kosong ${result.summary.unansweredCount}',
                                  style: Theme.of(context)
                                      .textTheme
                                      .bodyMedium
                                      ?.copyWith(
                                        color: AppColors.textPrimary,
                                        fontWeight: FontWeight.w600,
                                      ),
                                ),
                              ],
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
