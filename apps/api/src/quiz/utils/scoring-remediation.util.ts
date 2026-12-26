import { QuestionOptionItem } from './question-options.util';

export const WEAK_TOPIC_THRESHOLD = 60;
export const DAILY_QUIZ_QUOTA_LIMIT = 3;
export const NO_REMEDIATION_VIDEO_MESSAGE = 'Video perbaikan untuk topik ini belum tersedia';
export const ALL_TOPICS_PASSED_MESSAGE =
  'Selamat! Seluruh topik pada latihan ini telah memenuhi target (≥ 60%).';

export interface EvaluatableQuestionInput {
  questionId: string;
  topicId: string;
  topicTitle: string;
  subjectName: string;
  programDisplayOrder: number;
  subjectDisplayOrder: number;
  topicDisplayOrder: number;
  passageText: string | null;
  questionText: string;
  questionImageKey: string | null;
  options: QuestionOptionItem[];
  correctOption: string;
  explanationText: string;
  explanationImageKey: string | null;
}

export interface SnapshotTopicScore {
  topicId: string;
  topicTitle: string;
  subjectName: string;
  programDisplayOrder: number;
  subjectDisplayOrder: number;
  topicDisplayOrder: number;
  correctCount: number;
  totalCount: number;
  score: number;
  isWeak: boolean;
}

export interface SnapshotReviewItem {
  number: number;
  questionId: string;
  topicId: string;
  topicTitle: string;
  passageText: string | null;
  questionText: string;
  questionImageKey: string | null;
  options: QuestionOptionItem[];
  selectedOption: string | null;
  correctOption: string;
  isCorrect: boolean;
  isUnanswered: boolean;
  explanationText: string;
  explanationImageKey: string | null;
}

export interface QuizResultSnapshot {
  version: 1;
  packageId: string;
  packageTitle: string;
  programId: string;
  programName: string;
  durationMinutes: number | null;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalScore: number;
  topicScores: SnapshotTopicScore[];
  items: SnapshotReviewItem[];
}

export interface RemediationVideoItem {
  id: string;
  title: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  displayOrder: number;
}

export interface RemediationPdfItem {
  id: string;
  title: string;
  originalFilename: string;
  fileSizeBytes: number;
  streamPath: string;
  displayOrder: number;
}

export interface RemediationTopicBlock {
  topicId: string;
  topicTitle: string;
  subjectName: string;
  score: number;
  correctCount: number;
  totalCount: number;
  hasVideos: boolean;
  fallbackMessage: string | null;
  videos: RemediationVideoItem[];
  pdfModules: RemediationPdfItem[];
}

/**
 * BR-008: Pembulatan skor ke bilangan bulat terdekat (0–100).
 */
export function computePercentageScore(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

/**
 * BR-008 & ADR-003: Menghitung Skor Total, Skor per Topik, dan menyusun
 * immutable snapshot hasil evaluasi + pembahasan.
 */
export function evaluateQuizAttempt(params: {
  packageId: string;
  packageTitle: string;
  programId: string;
  programName: string;
  durationMinutes: number | null;
  questions: EvaluatableQuestionInput[];
  answersByQuestionId: Map<string, string | null>;
}): QuizResultSnapshot {
  const {
    packageId,
    packageTitle,
    programId,
    programName,
    durationMinutes,
    questions,
    answersByQuestionId,
  } = params;

  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const topicMap = new Map<
    string,
    {
      topicId: string;
      topicTitle: string;
      subjectName: string;
      programDisplayOrder: number;
      subjectDisplayOrder: number;
      topicDisplayOrder: number;
      correctCount: number;
      totalCount: number;
    }
  >();

  const items: SnapshotReviewItem[] = questions.map((q, index) => {
    const rawSelected = answersByQuestionId.get(q.questionId) ?? null;
    const selectedOption =
      typeof rawSelected === 'string' && rawSelected.trim()
        ? rawSelected.trim().toUpperCase()
        : null;
    const isUnanswered = selectedOption === null;
    const isCorrect = !isUnanswered && selectedOption === q.correctOption.toUpperCase();

    if (isUnanswered) {
      unansweredCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }

    const bucket = topicMap.get(q.topicId);
    if (bucket) {
      bucket.totalCount += 1;
      if (isCorrect) bucket.correctCount += 1;
    } else {
      topicMap.set(q.topicId, {
        topicId: q.topicId,
        topicTitle: q.topicTitle,
        subjectName: q.subjectName,
        programDisplayOrder: q.programDisplayOrder,
        subjectDisplayOrder: q.subjectDisplayOrder,
        topicDisplayOrder: q.topicDisplayOrder,
        correctCount: isCorrect ? 1 : 0,
        totalCount: 1,
      });
    }

    return {
      number: index + 1,
      questionId: q.questionId,
      topicId: q.topicId,
      topicTitle: q.topicTitle,
      passageText: q.passageText,
      questionText: q.questionText,
      questionImageKey: q.questionImageKey,
      options: q.options,
      selectedOption,
      correctOption: q.correctOption.toUpperCase(),
      isCorrect,
      isUnanswered,
      explanationText: q.explanationText,
      explanationImageKey: q.explanationImageKey,
    };
  });

  const topicScores: SnapshotTopicScore[] = Array.from(topicMap.values())
    .map((bucket) => {
      const score = computePercentageScore(bucket.correctCount, bucket.totalCount);
      return {
        ...bucket,
        score,
        isWeak: score < WEAK_TOPIC_THRESHOLD,
      };
    })
    .sort((a, b) => compareCatalogOrder(a, b));

  const totalQuestions = questions.length;
  const totalScore = computePercentageScore(correctCount, totalQuestions);

  return {
    version: 1,
    packageId,
    packageTitle,
    programId,
    programName,
    durationMinutes,
    totalQuestions,
    correctCount,
    wrongCount,
    unansweredCount,
    totalScore,
    topicScores,
    items,
  };
}

function compareCatalogOrder(
  a: Pick<
    SnapshotTopicScore,
    'programDisplayOrder' | 'subjectDisplayOrder' | 'topicDisplayOrder' | 'topicTitle'
  >,
  b: Pick<
    SnapshotTopicScore,
    'programDisplayOrder' | 'subjectDisplayOrder' | 'topicDisplayOrder' | 'topicTitle'
  >,
): number {
  if (a.programDisplayOrder !== b.programDisplayOrder) {
    return a.programDisplayOrder - b.programDisplayOrder;
  }
  if (a.subjectDisplayOrder !== b.subjectDisplayOrder) {
    return a.subjectDisplayOrder - b.subjectDisplayOrder;
  }
  if (a.topicDisplayOrder !== b.topicDisplayOrder) {
    return a.topicDisplayOrder - b.topicDisplayOrder;
  }
  return a.topicTitle.localeCompare(b.topicTitle, 'id');
}

/**
 * BR-008: Urutkan topik lemah (< 60%) dari skor terendah ke tertinggi;
 * tie-breaker menggunakan urutan katalog topik.
 */
export function sortWeakTopics(topicScores: SnapshotTopicScore[]): SnapshotTopicScore[] {
  return topicScores
    .filter((topic) => topic.score < WEAK_TOPIC_THRESHOLD)
    .sort((a, b) => {
      if (a.score !== b.score) {
        return a.score - b.score;
      }
      return compareCatalogOrder(a, b);
    });
}

/**
 * BR-008, FR-015, FR-016, FR-017: Menyusun blok Smart Remediation dari data
 * Video & PDF PUBLISHED live untuk setiap topik lemah (< 60%).
 */
export function buildSmartRemediation(
  topicScores: SnapshotTopicScore[],
  publishedVideosByTopic: Map<string, RemediationVideoItem[]>,
  publishedPdfsByTopic: Map<string, RemediationPdfItem[]>,
): {
  allTopicsPassed: boolean;
  appreciationMessage: string | null;
  remediation: RemediationTopicBlock[];
} {
  const weakTopics = sortWeakTopics(topicScores);

  if (weakTopics.length === 0) {
    return {
      allTopicsPassed: true,
      appreciationMessage: ALL_TOPICS_PASSED_MESSAGE,
      remediation: [],
    };
  }

  const remediation: RemediationTopicBlock[] = weakTopics.map((topic) => {
    const videos = publishedVideosByTopic.get(topic.topicId) ?? [];
    if (videos.length > 0) {
      return {
        topicId: topic.topicId,
        topicTitle: topic.topicTitle,
        subjectName: topic.subjectName,
        score: topic.score,
        correctCount: topic.correctCount,
        totalCount: topic.totalCount,
        hasVideos: true,
        fallbackMessage: null,
        videos,
        pdfModules: [],
      };
    }

    const pdfModules = publishedPdfsByTopic.get(topic.topicId) ?? [];
    return {
      topicId: topic.topicId,
      topicTitle: topic.topicTitle,
      subjectName: topic.subjectName,
      score: topic.score,
      correctCount: topic.correctCount,
      totalCount: topic.totalCount,
      hasVideos: false,
      fallbackMessage: NO_REMEDIATION_VIDEO_MESSAGE,
      videos: [],
      pdfModules,
    };
  });

  return {
    allTopicsPassed: false,
    appreciationMessage: null,
    remediation,
  };
}
