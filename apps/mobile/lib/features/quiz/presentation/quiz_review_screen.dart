import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/status_badge.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';
import 'widgets/authenticated_quiz_image.dart';

/// MOB-14 — Pembahasan Soal Lengkap dengan Navigasi Nomor Berkode Warna,
/// Perbandingan Jawaban Kamu vs Kunci Jawaban Benar, dan Pembahasan Bertahap
/// (FR-012, FR-013, AC-012, AC-013).
class QuizReviewScreen extends ConsumerStatefulWidget {
  const QuizReviewScreen({
    super.key,
    required this.args,
  });

  final QuizReviewRouteArgs args;

  @override
  ConsumerState<QuizReviewScreen> createState() => _QuizReviewScreenState();
}

class _QuizReviewScreenState extends ConsumerState<QuizReviewScreen> {
  final ScrollController _scrollController = ScrollController();

  bool _loading = false;
  String? _errorMessage;
  QuizResultData? _result;
  late int _currentIndex;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.args.initialQuestionIndex;
    if (widget.args.initialResult != null) {
      _result = widget.args.initialResult;
    } else {
      _loadResult();
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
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
        if (_currentIndex >= res.reviewItems.length) {
          _currentIndex = 0;
        }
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
        _errorMessage = 'Gagal memuat pembahasan soal. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  void _selectQuestion(int index) {
    final items = _result?.reviewItems ?? const [];
    if (index < 0 || index >= items.length) return;
    setState(() {
      _currentIndex = index;
    });
    if (_scrollController.hasClients) {
      _scrollController.jumpTo(0);
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    final items = result?.reviewItems ?? const [];

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Pembahasan Soal'),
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
                    SkeletonCard(lines: 2),
                    SizedBox(height: AppSpacing.md),
                    SkeletonCard(lines: 6),
                  ],
                ),
              )
            : _errorMessage != null || result == null
                ? Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: ErrorState(
                        title: 'Gagal memuat pembahasan',
                        message: _errorMessage ??
                            'Data pembahasan soal tidak tersedia.',
                        onRetry: _loadResult,
                        onBack: () => context.pop(),
                      ),
                    ),
                  )
                : items.isEmpty
                    ? const Center(
                        child: Padding(
                          padding: EdgeInsets.all(AppSpacing.md),
                          child: EmptyState(
                            icon: Icons.menu_book_outlined,
                            title: 'Pembahasan tidak tersedia',
                            description:
                                'Butir soal untuk sesi evaluasi ini tidak ditemukan.',
                          ),
                        ),
                      )
                    : Column(
                        children: [
                          _buildNumberStrip(context, items),
                          Expanded(
                            child: _buildReviewBody(
                              context,
                              items[_currentIndex],
                              items.length,
                            ),
                          ),
                          _buildFooterNav(context, items.length),
                        ],
                      ),
      ),
    );
  }

  Widget _buildNumberStrip(
    BuildContext context,
    List<QuizReviewItem> items,
  ) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(
          bottom: BorderSide(color: AppColors.borderSubtle),
        ),
      ),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.sm,
        AppSpacing.md,
        AppSpacing.sm,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Wrap(
            spacing: AppSpacing.md,
            runSpacing: 4,
            children: [
              _ReviewLegendChip(
                color: AppColors.successIcon,
                label: 'Benar',
              ),
              _ReviewLegendChip(
                color: AppColors.dangerIcon,
                label: 'Salah',
              ),
              _ReviewLegendChip(
                color: AppColors.neutralIcon,
                label: 'Kosong',
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          SizedBox(
            height: AppSpacing.minTouchTarget,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(width: AppSpacing.sm),
              itemBuilder: (context, index) {
                final item = items[index];
                final isCurrent = index == _currentIndex;

                final (
                  Color bgColor,
                  Color fgColor,
                  Color borderColor,
                  IconData statusIcon,
                  String statusWord,
                ) = item.isCorrect
                    ? (
                        AppColors.successBg,
                        AppColors.successText,
                        AppColors.successIcon,
                        Icons.check_rounded,
                        'Benar',
                      )
                    : item.isUnanswered
                        ? (
                            AppColors.neutralBg,
                            AppColors.neutralText,
                            AppColors.borderSubtle,
                            Icons.remove_rounded,
                            'Kosong',
                          )
                        : (
                            AppColors.dangerBg,
                            AppColors.dangerText,
                            AppColors.dangerIcon,
                            Icons.close_rounded,
                            'Salah',
                          );

                return Semantics(
                  button: true,
                  selected: isCurrent,
                  label: 'Soal nomor ${item.number}, status $statusWord',
                  child: Material(
                    key: ValueKey('review_num_${item.number}'),
                    color: bgColor,
                    borderRadius:
                        BorderRadius.circular(AppSpacing.radiusControl),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => _selectQuestion(index),
                      child: Container(
                        constraints: const BoxConstraints(
                          minWidth: AppSpacing.minTouchTarget,
                          minHeight: AppSpacing.minTouchTarget,
                        ),
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        decoration: BoxDecoration(
                          borderRadius:
                              BorderRadius.circular(AppSpacing.radiusControl),
                          border: Border.all(
                            color: isCurrent
                                ? AppColors.primary500
                                : borderColor,
                            width: isCurrent ? 2.5 : 1,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              '${item.number}',
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: fgColor,
                              ),
                            ),
                            const SizedBox(width: 3),
                            ExcludeSemantics(
                              child: Icon(statusIcon, size: 14, color: fgColor),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildReviewBody(
    BuildContext context,
    QuizReviewItem item,
    int totalCount,
  ) {
    final textTheme = Theme.of(context).textTheme;
    final badgeVariant = item.isCorrect
        ? StatusBadgeVariant.success
        : item.isUnanswered
            ? StatusBadgeVariant.neutral
            : StatusBadgeVariant.danger;
    final badgeLabel = item.isCorrect
        ? 'Jawaban Benar'
        : item.isUnanswered
            ? 'Tidak Dijawab'
            : 'Jawaban Salah';

    return SingleChildScrollView(
      controller: _scrollController,
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header Soal, Topik & Status
          Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.xs,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                'Soal ${item.number} dari $totalCount',
                style: textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              StatusBadge(variant: badgeVariant, label: badgeLabel),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: AppColors.primary50,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                ),
                child: Text(
                  item.topicTitle,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.primary600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),

          // Teks Bacaan Panjang jika ada
          if (item.passageText != null &&
              item.passageText!.trim().isNotEmpty) ...[
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                border: Border.all(color: AppColors.borderSubtle),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Teks Bacaan',
                    style: textTheme.labelSmall?.copyWith(
                      color: AppColors.primary600,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Text(
                    item.passageText!.trim(),
                    style: textTheme.bodyLarge?.copyWith(
                      fontSize: 15,
                      height: 1.6,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.md),
          ],

          // Teks Pertanyaan
          Text(
            item.questionText,
            style: textTheme.bodyLarge?.copyWith(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              height: 1.55,
              color: AppColors.textPrimary,
            ),
          ),

          // Gambar Soal Terautentikasi (ketuk untuk zoom)
          if (item.questionImagePath != null &&
              item.questionImagePath!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            AuthenticatedQuizImage(
              imagePath: item.questionImagePath!,
              semanticLabel: 'Gambar soal nomor ${item.number}',
            ),
          ],
          const SizedBox(height: AppSpacing.md),

          // Ringkasan Perbandingan Jawaban Kamu vs Kunci Jawaban Benar
          Row(
            children: [
              Expanded(
                child: _AnswerComparisonBox(
                  title: 'Jawaban Kamu',
                  value: item.selectedOption ?? 'Kosong',
                  bgColor: item.isCorrect
                      ? AppColors.successBg
                      : item.isUnanswered
                          ? AppColors.neutralBg
                          : AppColors.dangerBg,
                  fgColor: item.isCorrect
                      ? AppColors.successText
                      : item.isUnanswered
                          ? AppColors.neutralText
                          : AppColors.dangerText,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: _AnswerComparisonBox(
                  title: 'Kunci Jawaban Benar',
                  value: item.correctOption,
                  bgColor: AppColors.successBg,
                  fgColor: AppColors.successText,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),

          // Daftar Opsi Jawaban dengan Sorotan Visual
          ...item.options.map((opt) {
            final isCorrectOpt = opt.label == item.correctOption;
            final isUserSelected = opt.label == item.selectedOption;

            final Color bgColor;
            final Color borderColor;
            final Color circleBg;
            final Color circleFg;
            String? tagLabel;
            Color? tagColor;

            if (isCorrectOpt) {
              bgColor = AppColors.successBg.withValues(alpha: 0.65);
              borderColor = AppColors.successIcon;
              circleBg = AppColors.successIcon;
              circleFg = Colors.white;
              tagLabel =
                  isUserSelected ? 'Jawaban Kamu • Kunci Benar' : 'Kunci Benar';
              tagColor = AppColors.successText;
            } else if (isUserSelected) {
              bgColor = AppColors.dangerBg.withValues(alpha: 0.65);
              borderColor = AppColors.dangerIcon;
              circleBg = AppColors.dangerIcon;
              circleFg = Colors.white;
              tagLabel = 'Jawaban Kamu';
              tagColor = AppColors.dangerText;
            } else {
              bgColor = AppColors.surface;
              borderColor = AppColors.borderSubtle;
              circleBg = AppColors.neutralBg;
              circleFg = AppColors.textPrimary;
            }

            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Container(
                padding: const EdgeInsets.all(AppSpacing.md),
                decoration: BoxDecoration(
                  color: bgColor,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                  border: Border.all(
                    color: borderColor,
                    width: (isCorrectOpt || isUserSelected) ? 1.5 : 1,
                  ),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: circleBg,
                        shape: BoxShape.circle,
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        opt.label,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: circleFg,
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            opt.text,
                            style: textTheme.bodyLarge?.copyWith(
                              fontSize: 15,
                              height: 1.45,
                              fontWeight: (isCorrectOpt || isUserSelected)
                                  ? FontWeight.w600
                                  : FontWeight.w400,
                            ),
                          ),
                          if (tagLabel != null) ...[
                            const SizedBox(height: 4),
                            Text(
                              tagLabel,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: tagColor,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
          const SizedBox(height: AppSpacing.md),

          // Kotak Pembahasan Langkah demi Langkah
          Container(
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(
              color: AppColors.primary50.withValues(alpha: 0.65),
              borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
              border: Border.all(
                color: AppColors.primary500.withValues(alpha: 0.3),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const ExcludeSemantics(
                      child: Icon(
                        Icons.lightbulb_outline_rounded,
                        size: 20,
                        color: AppColors.primary600,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        'Pembahasan Langkah demi Langkah',
                        style: textTheme.titleSmall?.copyWith(
                          color: AppColors.primary600,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  item.explanationText.trim().isNotEmpty
                      ? item.explanationText.trim()
                      : 'Pembahasan belum tersedia untuk butir soal ini.',
                  style: textTheme.bodyLarge?.copyWith(
                    fontSize: 15,
                    height: 1.6,
                    color: AppColors.textPrimary,
                  ),
                ),
                if (item.explanationImagePath != null &&
                    item.explanationImagePath!.isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.md),
                  AuthenticatedQuizImage(
                    imagePath: item.explanationImagePath!,
                    semanticLabel:
                        'Gambar pembahasan soal nomor ${item.number}',
                    caption: 'Ketuk gambar pembahasan untuk memperbesar',
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
      ),
    );
  }

  Widget _buildFooterNav(BuildContext context, int totalCount) {
    final isFirst = _currentIndex == 0;
    final isLast = _currentIndex == totalCount - 1;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(
          top: BorderSide(color: AppColors.borderSubtle),
        ),
      ),
      padding: const EdgeInsets.all(AppSpacing.sm),
      child: Row(
        children: [
          Expanded(
            child: OutlinedButton.icon(
              onPressed:
                  isFirst ? null : () => _selectQuestion(_currentIndex - 1),
              icon: const Icon(Icons.arrow_back_rounded, size: 18),
              label: const Text(
                'Sebelumnya',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: ElevatedButton.icon(
              onPressed: isLast
                  ? () => context.pop()
                  : () => _selectQuestion(_currentIndex + 1),
              icon: Icon(
                isLast ? Icons.check_rounded : Icons.arrow_forward_rounded,
                size: 18,
              ),
              label: Text(
                isLast ? 'Selesai' : 'Selanjutnya',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AnswerComparisonBox extends StatelessWidget {
  const _AnswerComparisonBox({
    required this.title,
    required this.value,
    required this.bgColor,
    required this.fgColor,
  });

  final String title;
  final String value;
  final Color bgColor;
  final Color fgColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: fgColor,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: fgColor,
            ),
          ),
        ],
      ),
    );
  }
}

class _ReviewLegendChip extends StatelessWidget {
  const _ReviewLegendChip({
    required this.color,
    required this.label,
  });

  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 10,
          height: 10,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: 6),
        Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: AppColors.textSecondary,
              ),
        ),
      ],
    );
  }
}
