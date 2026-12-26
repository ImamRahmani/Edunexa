import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Representasi draf lokal & antrean sinkronisasi luring untuk 1 sesi kuis (ADR-004).
class LocalQuizDraft {
  const LocalQuizDraft({
    required this.answers,
    required this.pendingSync,
  });

  final Map<String, String?> answers;
  final Map<String, String?> pendingSync;

  bool get hasPendingSync => pendingSync.isNotEmpty;

  factory LocalQuizDraft.empty() =>
      const LocalQuizDraft(answers: {}, pendingSync: {});

  Map<String, dynamic> toJson() => {
        'answers': answers,
        'pendingSync': pendingSync,
      };

  factory LocalQuizDraft.fromJson(Map<String, dynamic> json) {
    final rawAnswers = json['answers'] as Map<String, dynamic>?;
    final rawPending = json['pendingSync'] as Map<String, dynamic>?;

    final answers = <String, String?>{};
    if (rawAnswers != null) {
      for (final entry in rawAnswers.entries) {
        answers[entry.key] = entry.value is String
            ? (entry.value as String).trim().toUpperCase()
            : null;
      }
    }

    final pending = <String, String?>{};
    if (rawPending != null) {
      for (final entry in rawPending.entries) {
        pending[entry.key] = entry.value is String
            ? (entry.value as String).trim().toUpperCase()
            : null;
      }
    }

    return LocalQuizDraft(answers: answers, pendingSync: pending);
  }
}

/// Kontrak penyimpanan lokal Hybrid Auto-Save (0 ms lokal + antrean batch luring).
abstract class QuizDraftStorage {
  Future<LocalQuizDraft> readDraft(String attemptId);

  Future<void> saveLocalAnswer({
    required String attemptId,
    required String questionId,
    required String? selectedOption,
  });

  Future<void> markSynced({
    required String attemptId,
    required Map<String, String?> syncedBatch,
  });

  Future<void> clearDraft(String attemptId);
}

class SharedPrefsQuizDraftStorage implements QuizDraftStorage {
  static const String _keyPrefix = 'edunexa_quiz_draft_v1_';

  String _storageKey(String attemptId) => '$_keyPrefix$attemptId';

  @override
  Future<LocalQuizDraft> readDraft(String attemptId) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_storageKey(attemptId));
    if (raw == null || raw.isEmpty) {
      return LocalQuizDraft.empty();
    }
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return LocalQuizDraft.fromJson(decoded);
      }
    } catch (_) {
      // Abaikan draf lokal korup agar sesi tetap dapat berjalan.
    }
    return LocalQuizDraft.empty();
  }

  @override
  Future<void> saveLocalAnswer({
    required String attemptId,
    required String questionId,
    required String? selectedOption,
  }) async {
    final current = await readDraft(attemptId);
    final normalized = selectedOption?.trim().toUpperCase();
    final nextAnswers = Map<String, String?>.from(current.answers)
      ..[questionId] = normalized;
    final nextPending = Map<String, String?>.from(current.pendingSync)
      ..[questionId] = normalized;

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _storageKey(attemptId),
      jsonEncode(
        LocalQuizDraft(answers: nextAnswers, pendingSync: nextPending).toJson(),
      ),
    );
  }

  @override
  Future<void> markSynced({
    required String attemptId,
    required Map<String, String?> syncedBatch,
  }) async {
    final current = await readDraft(attemptId);
    if (current.pendingSync.isEmpty) return;

    final nextPending = Map<String, String?>.from(current.pendingSync);
    for (final entry in syncedBatch.entries) {
      // Hapus dari antrean hanya jika nilai terbaru sama dengan nilai yang baru terkirim
      // (mencegah race condition saat murid cepat mengganti pilihan jawaban).
      if (nextPending.containsKey(entry.key) &&
          nextPending[entry.key] == entry.value) {
        nextPending.remove(entry.key);
      }
    }

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _storageKey(attemptId),
      jsonEncode(
        LocalQuizDraft(answers: current.answers, pendingSync: nextPending)
            .toJson(),
      ),
    );
  }

  @override
  Future<void> clearDraft(String attemptId) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_storageKey(attemptId));
  }
}

final quizDraftStorageProvider = Provider<QuizDraftStorage>((ref) {
  return SharedPrefsQuizDraftStorage();
});
