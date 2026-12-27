import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../data/quiz_draft_storage.dart';
import '../data/quiz_repository.dart';
import '../domain/quiz_models.dart';
import 'widgets/authenticated_quiz_image.dart';

/// Durasi debounce Hybrid Auto-Save (~500 ms sesuai ADR-004). Dapat dioverride pada unit/widget test.
final quizAutoSaveDebounceProvider = Provider<Duration>(
  (_) => const Duration(milliseconds: 500),
);

/// Interval retry antrean luring ketika koneksi sempat terputus.
final quizOfflineRetryIntervalProvider = Provider<Duration>(
  (_) => const Duration(seconds: 5),
);

enum _SyncStatus { idle, saving, saved, offlineQueued }

/// MOB-12 — Layar Pengerjaan Paket Latihan Full-Screen (FR-009, FR-010, FR-012, ADR-004).
class QuizTakingScreen extends ConsumerStatefulWidget {
  const QuizTakingScreen({
    super.key,
    required this.args,
  });

  final QuizTakingRouteArgs args;

  @override
  ConsumerState<QuizTakingScreen> createState() => _QuizTakingScreenState();
}

class _QuizTakingScreenState extends ConsumerState<QuizTakingScreen>
    with WidgetsBindingObserver {
  final ScrollController _scrollController = ScrollController();

  bool _loading = true;
  String? _loadError;
  QuizTakingAttemptInfo? _attempt;
  List<QuizTakingQuestion> _questions = const [];
  final Map<String, String?> _answers = {};
  final Map<String, String?> _pendingSync = {};

  int _currentIndex = 0;
  _SyncStatus _syncStatus = _SyncStatus.idle;
  bool _syncInFlight = false;
  bool _submitting = false;
  bool _autoSubmitTriggered = false;
  bool _allowImmediatePop = false;

  Timer? _debounceTimer;
  Timer? _retryTimer;
  Timer? _countdownTimer;
  DateTime? _pausedWallTime;
  int? _remainingSeconds;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _initSession();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (_remainingSeconds == null || _autoSubmitTriggered || _submitting) {
      return;
    }
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive) {
      _pausedWallTime ??= DateTime.now();
    } else if (state == AppLifecycleState.resumed) {
      final pausedAt = _pausedWallTime;
      _pausedWallTime = null;
      if (pausedAt != null) {
        final elapsedSec = DateTime.now().difference(pausedAt).inSeconds;
        if (elapsedSec > 0 && mounted) {
          final next = (_remainingSeconds! - elapsedSec).clamp(0, 1 << 30);
          setState(() => _remainingSeconds = next);
          if (next <= 0) {
            _countdownTimer?.cancel();
            _handleTimerExpired();
          }
        }
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _debounceTimer?.cancel();
    _retryTimer?.cancel();
    _countdownTimer?.cancel();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _initSession() async {
    setState(() {
      _loading = true;
      _loadError = null;
    });

    try {
      final session = widget.args.initialSession ??
          await ref
              .read(quizRepositoryProvider)
              .startOrResumeQuiz(widget.args.packageId);

      if (!mounted) return;

      if (session.isAutoSubmitted) {
        final targetId = session.attemptId ?? session.result?.attemptId ?? '';
        if (targetId.isNotEmpty) {
          await ref.read(quizDraftStorageProvider).clearDraft(targetId);
        }
        if (!mounted) return;
        _navigateToResult(targetId, initialResult: session.result);
        return;
      }

      final attempt = session.attempt;
      if (attempt == null || session.questions.isEmpty) {
        setState(() {
          _loadError = 'Data soal untuk sesi latihan ini tidak tersedia.';
          _loading = false;
        });
        return;
      }

      // Gabungkan jawaban server dengan antrean lokal yang belum sempat terkirim (Hybrid Auto-Save)
      final localDraft =
          await ref.read(quizDraftStorageProvider).readDraft(attempt.id);
      if (!mounted) return;

      final validQuestionIds =
          session.questions.map((q) => q.questionId).toSet();

      _answers
        ..clear()
        ..addAll(session.savedAnswers);
      _pendingSync.clear();

      for (final entry in localDraft.pendingSync.entries) {
        if (validQuestionIds.contains(entry.key)) {
          _answers[entry.key] = entry.value;
          _pendingSync[entry.key] = entry.value;
        }
      }

      final hasSavedAnything = _answers.values.any((v) => v != null);

      setState(() {
        _attempt = attempt;
        _questions = session.questions;
        _currentIndex = 0;
        _syncStatus = _pendingSync.isNotEmpty
            ? _SyncStatus.saving
            : hasSavedAnything
                ? _SyncStatus.saved
                : _SyncStatus.idle;
        _loading = false;
      });

      _startCountdownIfNeeded(attempt.remainingSeconds);

      if (_pendingSync.isNotEmpty) {
        _flushPendingAnswers();
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loadError = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loadError = 'Gagal memuat sesi latihan. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  void _startCountdownIfNeeded(int? initialRemainingSeconds) {
    _countdownTimer?.cancel();
    if (initialRemainingSeconds == null) {
      setState(() {
        _remainingSeconds = null;
      });
      return;
    }

    if (initialRemainingSeconds <= 0) {
      setState(() {
        _remainingSeconds = 0;
      });
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _handleTimerExpired();
      });
      return;
    }

    setState(() {
      _remainingSeconds = initialRemainingSeconds;
    });

    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || _remainingSeconds == null) return;
      final nextSeconds = _remainingSeconds! > 0 ? _remainingSeconds! - 1 : 0;

      if (nextSeconds != _remainingSeconds) {
        setState(() {
          _remainingSeconds = nextSeconds;
        });
      }

      if (nextSeconds <= 0) {
        _countdownTimer?.cancel();
        _handleTimerExpired();
      }
    });
  }

  void _syncServerRemainingSeconds(int? serverRemainingSeconds) {
    if (serverRemainingSeconds == null || !mounted) return;
    if (serverRemainingSeconds <= 0) {
      _countdownTimer?.cancel();
      setState(() {
        _remainingSeconds = 0;
      });
      _handleTimerExpired();
      return;
    }
    setState(() {
      _remainingSeconds = serverRemainingSeconds;
    });
  }

  /// Hybrid Auto-Save: 0 ms update UI + simpan lokal SharedPreferences,
  /// lalu debounced ~500 ms PUT ke server + antrean batch retry jika luring.
  void _onSelectOption(QuizTakingQuestion question, String optionLabel) {
    final attempt = _attempt;
    if (attempt == null || _submitting || _autoSubmitTriggered) return;

    final normalized = optionLabel.trim().toUpperCase();
    if (_answers[question.questionId] == normalized) {
      return;
    }

    setState(() {
      _answers[question.questionId] = normalized;
      _pendingSync[question.questionId] = normalized;
      _syncStatus = _SyncStatus.saving;
    });

    // Simpan ke penyimpanan lokal segera (0 ms)
    ref.read(quizDraftStorageProvider).saveLocalAnswer(
          attemptId: attempt.id,
          questionId: question.questionId,
          selectedOption: normalized,
        );

    _debounceTimer?.cancel();
    _debounceTimer = Timer(ref.read(quizAutoSaveDebounceProvider), () {
      _flushPendingAnswers();
    });
  }

  Future<void> _flushPendingAnswers({bool silentOnError = false}) async {
    final attempt = _attempt;
    if (attempt == null || _pendingSync.isEmpty || _syncInFlight) return;

    _syncInFlight = true;
    final batch = Map<String, String?>.from(_pendingSync);

    if (mounted) {
      setState(() {
        _syncStatus = _SyncStatus.saving;
      });
    }

    try {
      final res = await ref.read(quizRepositoryProvider).saveAnswers(
            attemptId: attempt.id,
            answers: batch,
          );

      await ref.read(quizDraftStorageProvider).markSynced(
            attemptId: attempt.id,
            syncedBatch: batch,
          );

      for (final entry in batch.entries) {
        if (_pendingSync[entry.key] == entry.value) {
          _pendingSync.remove(entry.key);
        }
      }

      _retryTimer?.cancel();
      _retryTimer = null;

      if (mounted) {
        _syncServerRemainingSeconds(res.remainingSeconds);
        setState(() {
          _syncStatus = _pendingSync.isEmpty
              ? _SyncStatus.saved
              : _SyncStatus.saving;
        });
      }
    } on ApiException catch (e) {
      if (e.errorCode == 'ATTEMPT_TIME_EXPIRED' ||
          e.errorCode == 'ATTEMPT_ALREADY_SUBMITTED') {
        _syncInFlight = false;
        await _handleServerExpiredOrSubmitted(attempt.id);
        return;
      }

      if (mounted && !silentOnError) {
        setState(() {
          _syncStatus = _SyncStatus.offlineQueued;
        });
        _scheduleOfflineRetry();
      }
    } catch (_) {
      if (mounted && !silentOnError) {
        setState(() {
          _syncStatus = _SyncStatus.offlineQueued;
        });
        _scheduleOfflineRetry();
      }
    } finally {
      _syncInFlight = false;
    }

    // Jika murid memilih jawaban lain saat request sebelumnya masih berjalan, langsung kirim lagi.
    if (mounted && _pendingSync.isNotEmpty && _syncStatus != _SyncStatus.offlineQueued) {
      _flushPendingAnswers(silentOnError: silentOnError);
    }
  }

  void _scheduleOfflineRetry() {
    if (_retryTimer != null) return;
    _retryTimer = Timer.periodic(
      ref.read(quizOfflineRetryIntervalProvider),
      (_) {
        if (!mounted || _pendingSync.isEmpty || _submitting) {
          _retryTimer?.cancel();
          _retryTimer = null;
          return;
        }
        _flushPendingAnswers();
      },
    );
  }

  Future<void> _handleServerExpiredOrSubmitted(String attemptId) async {
    if (_autoSubmitTriggered) return;
    _autoSubmitTriggered = true;
    _debounceTimer?.cancel();
    _retryTimer?.cancel();
    _countdownTimer?.cancel();

    await ref.read(quizDraftStorageProvider).clearDraft(attemptId);

    QuizResultData? result;
    try {
      result = await ref.read(quizRepositoryProvider).getAttemptResult(attemptId);
    } catch (_) {
      // Halaman hasil akan memuat ulang berdasarkan attemptId bila perlu.
    }

    if (!mounted) return;
    _navigateToResult(attemptId, initialResult: result);
  }

  Future<void> _handleTimerExpired() async {
    final attempt = _attempt;
    if (attempt == null || _autoSubmitTriggered || _submitting) return;

    _autoSubmitTriggered = true;
    _debounceTimer?.cancel();
    _retryTimer?.cancel();
    _countdownTimer?.cancel();

    if (!mounted) return;

    // Dialog non-interuptif sesuai design.md §5.2
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => const PopScope(
        canPop: false,
        child: AlertDialog(
          title: Text('Waktu Pengerjaan Habis'),
          content: Row(
            children: [
              SizedBox(
                width: 24,
                height: 24,
                child: CircularProgressIndicator(
                  strokeWidth: 2.5,
                  color: AppColors.primary500,
                ),
              ),
              SizedBox(width: AppSpacing.md),
              Expanded(
                child: Text(
                  'Mengumpulkan jawaban terakhir Anda secara otomatis...',
                ),
              ),
            ],
          ),
        ),
      ),
    );

    // Best-effort kirim sisa antrean lokal sebelum submit
    if (_pendingSync.isNotEmpty) {
      await _flushPendingAnswers(silentOnError: true);
    }

    QuizResultData? result;
    try {
      result = await ref.read(quizRepositoryProvider).submitAttempt(attempt.id);
    } catch (_) {
      try {
        result =
            await ref.read(quizRepositoryProvider).getAttemptResult(attempt.id);
      } catch (_) {
        // Biarkan halaman hasil menangani retry bila koneksi terputus total.
      }
    }

    await ref.read(quizDraftStorageProvider).clearDraft(attempt.id);
    if (!mounted) return;

    // Tutup dialog progress
    Navigator.of(context, rootNavigator: true).pop();
    _navigateToResult(attempt.id, initialResult: result);
  }

  Future<void> _confirmAndSubmit() async {
    final attempt = _attempt;
    if (attempt == null || _submitting || _autoSubmitTriggered) return;

    final answeredCount = _questions
        .where((q) => _answers[q.questionId] != null)
        .length;
    final unansweredCount = _questions.length - answeredCount;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) {
        return AlertDialog(
          title: const Text('Selesaikan Latihan?'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Terjawab: $answeredCount dari ${_questions.length} soal.',
                style: Theme.of(dialogContext).textTheme.bodyMedium?.copyWith(
                      color: AppColors.textPrimary,
                      fontWeight: FontWeight.w600,
                    ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                unansweredCount > 0
                    ? 'Masih ada $unansweredCount soal belum dijawab. Soal yang kosong bernilai 0. Yakin ingin mengumpulkan sekarang?'
                    : 'Semua soal sudah terjawab. Yakin ingin mengumpulkan latihan sekarang?',
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Periksa Lagi'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: const Text('Kumpulkan'),
            ),
          ],
        );
      },
    );

    if (confirmed != true || !mounted) return;
    await _submitNow();
  }

  Future<void> _submitNow() async {
    final attempt = _attempt;
    if (attempt == null || _submitting || _autoSubmitTriggered) return;

    setState(() => _submitting = true);
    _debounceTimer?.cancel();
    _retryTimer?.cancel();

    try {
      // Pastikan seluruh jawaban luring terkirim lebih dulu
      if (_pendingSync.isNotEmpty) {
        await ref.read(quizRepositoryProvider).saveAnswers(
              attemptId: attempt.id,
              answers: Map<String, String?>.from(_pendingSync),
            );
        await ref.read(quizDraftStorageProvider).markSynced(
              attemptId: attempt.id,
              syncedBatch: Map<String, String?>.from(_pendingSync),
            );
        _pendingSync.clear();
      }

      final result =
          await ref.read(quizRepositoryProvider).submitAttempt(attempt.id);
      _countdownTimer?.cancel();
      await ref.read(quizDraftStorageProvider).clearDraft(attempt.id);
      if (!mounted) return;

      _navigateToResult(attempt.id, initialResult: result);
    } on ApiException catch (e) {
      if (e.errorCode == 'ATTEMPT_TIME_EXPIRED' ||
          e.errorCode == 'ATTEMPT_ALREADY_SUBMITTED') {
        await _handleServerExpiredOrSubmitted(attempt.id);
        return;
      }
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.message),
          backgroundColor: AppColors.dangerText,
        ),
      );
    } catch (_) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Gagal mengumpulkan latihan. Periksa koneksi internet lalu coba lagi.',
          ),
          backgroundColor: AppColors.dangerText,
        ),
      );
    }
  }

  void _navigateToResult(
    String attemptId, {
    QuizResultData? initialResult,
  }) {
    _allowImmediatePop = true;
    context.pushReplacement(
      '/quizzes/attempts/$attemptId/result',
      extra: QuizResultRouteArgs(
        attemptId: attemptId,
        initialResult: initialResult,
      ),
    );
  }

  Future<void> _handleExitAttempt() async {
    if (_submitting || _autoSubmitTriggered) return;

    final shouldLeave = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Keluar Sementara?'),
        content: const Text(
          'Progres jawaban Anda tersimpan otomatis. Anda dapat melanjutkan sesi ini nanti tanpa mengurangi kuota harian.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Lanjut Mengerjakan'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Keluar'),
          ),
        ],
      ),
    );

    if (shouldLeave == true && mounted) {
      // Best-effort flush sebelum keluar
      if (_pendingSync.isNotEmpty) {
        unawaited(_flushPendingAnswers(silentOnError: true));
      }
      setState(() => _allowImmediatePop = true);
      context.pop();
    }
  }

  void _goToQuestion(int index) {
    if (index < 0 || index >= _questions.length) return;
    setState(() {
      _currentIndex = index;
    });
    if (_scrollController.hasClients) {
      _scrollController.jumpTo(0);
    }
  }

  void _openQuestionNavigatorSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppSpacing.radiusHero),
        ),
      ),
      builder: (sheetContext) {
        final answeredCount =
            _questions.where((q) => _answers[q.questionId] != null).length;

        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.lg,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Daftar Soal',
                            style: Theme.of(sheetContext)
                                .textTheme
                                .titleLarge
                                ?.copyWith(fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Terjawab $answeredCount dari ${_questions.length} soal',
                            style: Theme.of(sheetContext).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Tutup daftar soal',
                      onPressed: () => Navigator.of(sheetContext).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),

                // Legenda status soal
                const Wrap(
                  spacing: AppSpacing.md,
                  runSpacing: AppSpacing.xs,
                  children: [
                    _LegendDot(
                      color: AppColors.primary500,
                      label: 'Aktif',
                    ),
                    _LegendDot(
                      color: AppColors.successIcon,
                      label: 'Terjawab',
                    ),
                    _LegendDot(
                      color: AppColors.borderSubtle,
                      label: 'Belum Dijawab',
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),

                ConstrainedBox(
                  constraints: BoxConstraints(
                    maxHeight: MediaQuery.of(sheetContext).size.height * 0.48,
                  ),
                  child: GridView.builder(
                    shrinkWrap: true,
                    itemCount: _questions.length,
                    gridDelegate:
                        const SliverGridDelegateWithMaxCrossAxisExtent(
                      maxCrossAxisExtent: 58,
                      mainAxisSpacing: 8,
                      crossAxisSpacing: 8,
                      childAspectRatio: 1,
                    ),
                    itemBuilder: (context, index) {
                      final q = _questions[index];
                      final isCurrent = index == _currentIndex;
                      final isAnswered = _answers[q.questionId] != null;

                      final Color bgColor;
                      final Color borderColor;
                      final Color textColor;

                      if (isCurrent) {
                        bgColor = AppColors.primary500;
                        borderColor = AppColors.primary500;
                        textColor = Colors.white;
                      } else if (isAnswered) {
                        bgColor = AppColors.successBg;
                        borderColor = AppColors.successIcon;
                        textColor = AppColors.successText;
                      } else {
                        bgColor = AppColors.neutralBg;
                        borderColor = AppColors.borderSubtle;
                        textColor = AppColors.textPrimary;
                      }

                      return Semantics(
                        button: true,
                        selected: isCurrent,
                        label:
                            'Soal ${q.number}, ${isAnswered ? "sudah dijawab" : "belum dijawab"}',
                        child: Material(
                          color: bgColor,
                          borderRadius:
                              BorderRadius.circular(AppSpacing.radiusControl),
                          child: InkWell(
                            borderRadius:
                                BorderRadius.circular(AppSpacing.radiusControl),
                            onTap: () {
                              Navigator.of(sheetContext).pop();
                              _goToQuestion(index);
                            },
                            child: Container(
                              constraints: const BoxConstraints(
                                minWidth: AppSpacing.minTouchTarget,
                                minHeight: AppSpacing.minTouchTarget,
                              ),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(
                                  AppSpacing.radiusControl,
                                ),
                                border: Border.all(
                                  color: borderColor,
                                  width: isCurrent ? 2 : 1,
                                ),
                              ),
                              alignment: Alignment.center,
                              child: Text(
                                '${q.number}',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                  color: textColor,
                                ),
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
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final attempt = _attempt;

    return PopScope(
      canPop: _allowImmediatePop || _loading || _loadError != null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !_allowImmediatePop) {
          _handleExitAttempt();
        }
      },
      child: Scaffold(
        backgroundColor: AppColors.canvas,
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
              : _loadError != null || attempt == null || _questions.isEmpty
                  ? Center(
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.all(AppSpacing.md),
                        child: ErrorState(
                          title: 'Sesi latihan tidak dapat dimuat',
                          message: _loadError ??
                              'Soal tidak tersedia untuk sesi ini.',
                          onRetry: _initSession,
                          onBack: () {
                            _allowImmediatePop = true;
                            context.pop();
                          },
                        ),
                      ),
                    )
                  : Column(
                      children: [
                        _buildHeader(context, attempt),
                        Expanded(
                          child: _buildQuestionCanvas(
                            context,
                            _questions[_currentIndex],
                          ),
                        ),
                        _buildFooter(context),
                      ],
                    ),
        ),
      ),
    );
  }

  Widget _buildHeader(BuildContext context, QuizTakingAttemptInfo attempt) {
    final textTheme = Theme.of(context).textTheme;
    final hasTimer = _remainingSeconds != null;
    final isUrgent = hasTimer && _remainingSeconds! < 60;
    final answeredCount =
        _questions.where((q) => _answers[q.questionId] != null).length;
    final progressValue =
        _questions.isEmpty ? 0.0 : (_currentIndex + 1) / _questions.length;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        boxShadow: AppColors.shadowSoft,
      ),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        AppSpacing.md,
        12,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              IconButton(
                tooltip: 'Keluar sementara',
                onPressed: _handleExitAttempt,
                icon: const Icon(Icons.arrow_back_rounded),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      attempt.packageTitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    _buildSyncIndicator(context),
                  ],
                ),
              ),
              if (hasTimer) ...[
                const SizedBox(width: AppSpacing.sm),
                Semantics(
                  liveRegion: isUrgent,
                  label: 'Sisa waktu ${formatCountdown(_remainingSeconds!)}',
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: isUrgent
                          ? AppColors.dangerBg
                          : AppColors.primary50,
                      borderRadius:
                          BorderRadius.circular(AppSpacing.radiusPill),
                      border: Border.all(
                        color: isUrgent
                            ? AppColors.dangerIcon
                            : AppColors.primary500.withValues(alpha: 0.3),
                      ),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        ExcludeSemantics(
                          child: Icon(
                            Icons.timer_outlined,
                            size: 16,
                            color: isUrgent
                                ? AppColors.dangerText
                                : AppColors.primary600,
                          ),
                        ),
                        const SizedBox(width: 4),
                        Text(
                          formatCountdown(_remainingSeconds!),
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            fontFeatures: const [FontFeature.tabularFigures()],
                            color: isUrgent
                                ? AppColors.dangerText
                                : AppColors.primary600,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Padding(
            padding: const EdgeInsets.only(left: AppSpacing.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Text(
                      'Soal ${_currentIndex + 1}/${_questions.length}',
                      style: textTheme.labelSmall?.copyWith(
                        color: AppColors.textPrimary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const Spacer(),
                    Text(
                      'Terjawab $answeredCount/${_questions.length}',
                      style: textTheme.labelSmall?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                  child: LinearProgressIndicator(
                    value: progressValue,
                    minHeight: 7,
                    backgroundColor: AppColors.primary50,
                    valueColor: const AlwaysStoppedAnimation<Color>(
                      AppColors.primary500,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSyncIndicator(BuildContext context) {
    final (IconData icon, Color color, String label, VoidCallback? onTap) =
        switch (_syncStatus) {
      _SyncStatus.saving => (
        Icons.sync_rounded,
        AppColors.primary600,
        'Menyimpan...',
        null,
      ),
      _SyncStatus.saved => (
        Icons.cloud_done_outlined,
        AppColors.successText,
        'Tersimpan otomatis',
        null,
      ),
      _SyncStatus.offlineQueued => (
        Icons.cloud_off_rounded,
        AppColors.warningText,
        'Tersimpan lokal • Menunggu koneksi',
        () => _flushPendingAnswers(),
      ),
      _SyncStatus.idle => (
        Icons.cloud_done_outlined,
        AppColors.textMuted,
        'Penyimpanan otomatis aktif',
        null,
      ),
    };

    final row = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        ExcludeSemantics(child: Icon(icon, size: 13, color: color)),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
        ),
      ],
    );

    if (onTap == null) return row;
    return GestureDetector(onTap: onTap, child: row);
  }

  Widget _buildQuestionCanvas(
    BuildContext context,
    QuizTakingQuestion question,
  ) {
    final textTheme = Theme.of(context).textTheme;
    final selectedOption = _answers[question.questionId];

    return SingleChildScrollView(
      controller: _scrollController,
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Badge Topik
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: AppColors.primary50,
                borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
              ),
              child: Text(
                question.topicTitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.primary600,
                ),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          // Teks Bacaan Panjang (passageText) jika ada
          if (question.passageText != null &&
              question.passageText!.trim().isNotEmpty) ...[
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
                boxShadow: AppColors.shadowSoft,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      ExcludeSemantics(
                        child: Container(
                          width: 4,
                          height: 14,
                          decoration: BoxDecoration(
                            color: AppColors.primary500,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'Teks Bacaan',
                        style: textTheme.labelSmall?.copyWith(
                          color: AppColors.primary600,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    question.passageText!.trim(),
                    style: textTheme.bodyLarge?.copyWith(
                      fontSize: 15,
                      height: 1.6,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.md),
          ],

          // Teks Pertanyaan (>= 15px sesuai design.md)
          Text(
            question.questionText,
            style: textTheme.bodyLarge?.copyWith(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              height: 1.55,
              color: AppColors.textPrimary,
            ),
          ),

          // Gambar Soal Terautentikasi (ketuk untuk zoom)
          if (question.questionImagePath != null &&
              question.questionImagePath!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            AuthenticatedQuizImage(
              imagePath: question.questionImagePath!,
              semanticLabel: 'Gambar soal nomor ${question.number}',
            ),
          ],

          const SizedBox(height: AppSpacing.lg),

          // Daftar 4 atau 5 Opsi Jawaban (touch target >= 48dp, gap >= 8dp)
          ...question.options.map((option) {
            final isSelected = selectedOption == option.label;
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _OptionChoiceCard(
                key: ValueKey('${question.questionId}_${option.label}'),
                label: option.label,
                text: option.text,
                selected: isSelected,
                onTap: () => _onSelectOption(question, option.label),
              ),
            );
          }),
          const SizedBox(height: AppSpacing.md),
        ],
      ),
    );
  }

  Widget _buildFooter(BuildContext context) {
    final isFirst = _currentIndex == 0;
    final isLast = _currentIndex == _questions.length - 1;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        boxShadow: AppColors.shadowNav,
      ),
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: 10,
      ),
      child: Row(
        children: [
          // Tombol Sebelumnya (touch target >= 48dp, Bahasa Indonesia baku)
          Expanded(
            flex: 11,
            child: OutlinedButton(
              onPressed: isFirst || _submitting
                  ? null
                  : () => _goToQuestion(_currentIndex - 1),
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                minimumSize: const Size(
                  AppSpacing.minTouchTarget,
                  AppSpacing.minTouchTarget,
                ),
              ),
              child: const FittedBox(
                fit: BoxFit.scaleDown,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.arrow_back_rounded, size: 16),
                    SizedBox(width: 4),
                    Text(
                      'Sebelumnya',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(width: 6),

          // Tombol Daftar Soal (tengah)
          Expanded(
            flex: 10,
            child: OutlinedButton(
              onPressed: _submitting ? null : _openQuestionNavigatorSheet,
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                minimumSize: const Size(
                  AppSpacing.minTouchTarget,
                  AppSpacing.minTouchTarget,
                ),
              ),
              child: const FittedBox(
                fit: BoxFit.scaleDown,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.grid_view_rounded, size: 16),
                    SizedBox(width: 4),
                    Text(
                      'Daftar Soal',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(width: 6),

          // Tombol Selanjutnya / Selesai
          Expanded(
            flex: 11,
            child: ElevatedButton(
              onPressed: _submitting
                  ? null
                  : isLast
                      ? _confirmAndSubmit
                      : () => _goToQuestion(_currentIndex + 1),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                minimumSize: const Size(
                  AppSpacing.minTouchTarget,
                  AppSpacing.minTouchTarget,
                ),
              ),
              child: _submitting
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            isLast ? 'Selesai' : 'Selanjutnya',
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Icon(
                            isLast
                                ? Icons.check_rounded
                                : Icons.arrow_forward_rounded,
                            size: 16,
                          ),
                        ],
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

class _OptionChoiceCard extends StatelessWidget {
  const _OptionChoiceCard({
    super.key,
    required this.label,
    required this.text,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String text;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : AppSpacing.animFast;

    return Semantics(
      button: true,
      selected: selected,
      label: 'Pilihan $label: $text',
      child: AnimatedContainer(
        duration: duration,
        curve: Curves.easeOut,
        decoration: BoxDecoration(
          color: selected ? AppColors.primary50 : AppColors.surface,
          borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
          border: Border.all(
            color: selected ? AppColors.primary500 : AppColors.borderHairline,
            width: selected ? 1.8 : 1,
          ),
          boxShadow: selected ? AppColors.shadowPrimary : AppColors.shadowSoft,
        ),
        child: Material(
          color: Colors.transparent,
          borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Container(
              constraints: const BoxConstraints(minHeight: 56),
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: 13,
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  AnimatedContainer(
                    duration: duration,
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(
                      color:
                          selected ? AppColors.primary500 : AppColors.surfaceSoft,
                      shape: BoxShape.circle,
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      label,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: selected ? Colors.white : AppColors.textPrimary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Text(
                      text,
                      style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                            fontSize: 15,
                            height: 1.45,
                            fontWeight:
                                selected ? FontWeight.w600 : FontWeight.w400,
                            color: AppColors.textPrimary,
                          ),
                    ),
                  ),
                  if (selected) ...[
                    const SizedBox(width: AppSpacing.sm),
                    const ExcludeSemantics(
                      child: Icon(
                        Icons.check_circle_rounded,
                        size: 21,
                        color: AppColors.primary500,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _LegendDot extends StatelessWidget {
  const _LegendDot({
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
