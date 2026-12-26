import {
  ALL_TOPICS_PASSED_MESSAGE,
  buildSmartRemediation,
  computePercentageScore,
  EvaluatableQuestionInput,
  evaluateQuizAttempt,
  NO_REMEDIATION_VIDEO_MESSAGE,
  RemediationPdfItem,
  RemediationVideoItem,
  sortWeakTopics,
} from './scoring-remediation.util';

function makeQuestion(
  overrides: Partial<EvaluatableQuestionInput> & { questionId: string; topicId: string },
): EvaluatableQuestionInput {
  return {
    topicTitle: `Topik ${overrides.topicId}`,
    subjectName: 'IELTS Reading',
    programDisplayOrder: 5,
    subjectDisplayOrder: 1,
    topicDisplayOrder: 1,
    passageText: null,
    questionText: `Pertanyaan ${overrides.questionId}`,
    questionImageKey: null,
    options: [
      { label: 'A', text: 'Opsi A' },
      { label: 'B', text: 'Opsi B' },
      { label: 'C', text: 'Opsi C' },
      { label: 'D', text: 'Opsi D' },
    ],
    correctOption: 'A',
    explanationText: 'Pembahasan langkah demi langkah.',
    explanationImageKey: null,
    ...overrides,
  };
}

describe('Scoring & Rule-Based Smart Remediation Engine (BR-008, AC-012, AC-014..AC-017)', () => {
  it('computePercentageScore membulatkan ke bilangan bulat terdekat dan aman untuk total 0', () => {
    expect(computePercentageScore(7, 10)).toBe(70);
    expect(computePercentageScore(2, 3)).toBe(67);
    expect(computePercentageScore(1, 3)).toBe(33);
    expect(computePercentageScore(3, 5)).toBe(60);
    expect(computePercentageScore(0, 0)).toBe(0);
  });

  it('AC-012 & AC-014: menghitung skor total & skor per topik (kosong = 0)', () => {
    const questions: EvaluatableQuestionInput[] = [
      // Topik A: 2 soal (benar 0 -> 0%)
      makeQuestion({ questionId: 'q1', topicId: 't-a', topicTitle: 'Topik A', topicDisplayOrder: 1 }),
      makeQuestion({ questionId: 'q2', topicId: 't-a', topicTitle: 'Topik A', topicDisplayOrder: 1 }),
      // Topik B: 4 soal (benar 2 -> 50%)
      makeQuestion({ questionId: 'q3', topicId: 't-b', topicTitle: 'Topik B', topicDisplayOrder: 2 }),
      makeQuestion({ questionId: 'q4', topicId: 't-b', topicTitle: 'Topik B', topicDisplayOrder: 2 }),
      makeQuestion({ questionId: 'q5', topicId: 't-b', topicTitle: 'Topik B', topicDisplayOrder: 2 }),
      makeQuestion({ questionId: 'q6', topicId: 't-b', topicTitle: 'Topik B', topicDisplayOrder: 2 }),
      // Topik C: 4 soal (benar 3 -> 75%)
      makeQuestion({ questionId: 'q7', topicId: 't-c', topicTitle: 'Topik C', topicDisplayOrder: 3 }),
      makeQuestion({ questionId: 'q8', topicId: 't-c', topicTitle: 'Topik C', topicDisplayOrder: 3 }),
      makeQuestion({ questionId: 'q9', topicId: 't-c', topicTitle: 'Topik C', topicDisplayOrder: 3 }),
      makeQuestion({ questionId: 'q10', topicId: 't-c', topicTitle: 'Topik C', topicDisplayOrder: 3 }),
    ];

    const answers = new Map<string, string | null>([
      ['q1', 'B'], // salah
      ['q2', null], // kosong = 0
      ['q3', 'A'], // benar
      ['q4', 'A'], // benar
      ['q5', 'C'], // salah
      // q6 tidak ada di map -> kosong = 0
      ['q7', 'A'], // benar
      ['q8', 'A'], // benar
      ['q9', 'A'], // benar
      ['q10', 'D'], // salah
    ]);

    const snapshot = evaluateQuizAttempt({
      packageId: 'pkg-1',
      packageTitle: 'Paket Uji',
      programId: 'prog-ielts',
      programName: 'IELTS',
      durationMinutes: 15,
      questions,
      answersByQuestionId: answers,
    });

    expect(snapshot.totalQuestions).toBe(10);
    expect(snapshot.correctCount).toBe(5);
    expect(snapshot.wrongCount).toBe(3);
    expect(snapshot.unansweredCount).toBe(2);
    expect(snapshot.totalScore).toBe(50);

    const byTopic = new Map(snapshot.topicScores.map((t) => [t.topicId, t]));
    expect(byTopic.get('t-a')?.score).toBe(0);
    expect(byTopic.get('t-a')?.isWeak).toBe(true);
    expect(byTopic.get('t-b')?.score).toBe(50);
    expect(byTopic.get('t-b')?.isWeak).toBe(true);
    expect(byTopic.get('t-c')?.score).toBe(75);
    expect(byTopic.get('t-c')?.isWeak).toBe(false);
  });

  it('AC-015 & BR-008: mengurutkan topik lemah dari skor terendah + tie-breaker urutan katalog topik', () => {
    const questions: EvaluatableQuestionInput[] = [
      // Topik Urutan 3: 1/2 -> 50%
      makeQuestion({ questionId: 'q1', topicId: 't-3', topicTitle: 'Topik 3', topicDisplayOrder: 3 }),
      makeQuestion({ questionId: 'q2', topicId: 't-3', topicTitle: 'Topik 3', topicDisplayOrder: 3 }),
      // Topik Urutan 1: 1/2 -> 50% (tie dengan Topik 3 -> harus muncul lebih dulu!)
      makeQuestion({ questionId: 'q3', topicId: 't-1', topicTitle: 'Topik 1', topicDisplayOrder: 1 }),
      makeQuestion({ questionId: 'q4', topicId: 't-1', topicTitle: 'Topik 1', topicDisplayOrder: 1 }),
      // Topik Urutan 2: 0/2 -> 0% (skor terendah -> harus paling pertama!)
      makeQuestion({ questionId: 'q5', topicId: 't-2', topicTitle: 'Topik 2', topicDisplayOrder: 2 }),
      makeQuestion({ questionId: 'q6', topicId: 't-2', topicTitle: 'Topik 2', topicDisplayOrder: 2 }),
    ];

    const answers = new Map<string, string | null>([
      ['q1', 'A'],
      ['q2', 'B'],
      ['q3', 'A'],
      ['q4', 'B'],
      ['q5', 'B'],
      ['q6', 'B'],
    ]);

    const snapshot = evaluateQuizAttempt({
      packageId: 'pkg-tie',
      packageTitle: 'Paket Tie-Breaker',
      programId: 'prog-ielts',
      programName: 'IELTS',
      durationMinutes: null,
      questions,
      answersByQuestionId: answers,
    });

    const weakOrdered = sortWeakTopics(snapshot.topicScores);
    expect(weakOrdered.map((t) => `${t.topicId}:${t.score}`)).toEqual([
      't-2:0',
      't-1:50',
      't-3:50',
    ]);
  });

  it('AC-016: topik lemah tanpa Video PUBLISHED mengembalikan pesan fallback + daftar PDF PUBLISHED', () => {
    const snapshot = evaluateQuizAttempt({
      packageId: 'pkg-fb',
      packageTitle: 'Paket Fallback',
      programId: 'prog-ielts',
      programName: 'IELTS',
      durationMinutes: 10,
      questions: [
        makeQuestion({ questionId: 'q1', topicId: 't-z', topicTitle: 'Topik Z', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q2', topicId: 't-z', topicTitle: 'Topik Z', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q3', topicId: 't-z', topicTitle: 'Topik Z', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q4', topicId: 't-z', topicTitle: 'Topik Z', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q5', topicId: 't-z', topicTitle: 'Topik Z', topicDisplayOrder: 1 }),
      ],
      answersByQuestionId: new Map([
        ['q1', 'A'],
        ['q2', 'A'],
        ['q3', 'B'],
        ['q4', 'B'],
        ['q5', 'B'],
      ]), // 2/5 = 40%
    });

    const videosMap = new Map<string, RemediationVideoItem[]>();
    const pdfsMap = new Map<string, RemediationPdfItem[]>([
      [
        't-z',
        [
          {
            id: 'pdf-z1',
            title: 'Modul Ringkasan Topik Z',
            originalFilename: 'topik-z.pdf',
            fileSizeBytes: 102400,
            streamPath: '/media/pdfs/pdf-z1/stream',
            displayOrder: 1,
          },
        ],
      ],
    ]);

    const result = buildSmartRemediation(snapshot.topicScores, videosMap, pdfsMap);
    expect(result.allTopicsPassed).toBe(false);
    expect(result.appreciationMessage).toBeNull();
    expect(result.remediation).toHaveLength(1);
    expect(result.remediation[0]).toMatchObject({
      topicId: 't-z',
      score: 40,
      hasVideos: false,
      fallbackMessage: NO_REMEDIATION_VIDEO_MESSAGE,
      videos: [],
    });
    expect(result.remediation[0].pdfModules).toHaveLength(1);
    expect(result.remediation[0].pdfModules[0].id).toBe('pdf-z1');
  });

  it('AC-017: semua topik >= 60% (termasuk batas tepat 60%) menghasilkan remediasi kosong + pesan apresiasi', () => {
    const snapshot = evaluateQuizAttempt({
      packageId: 'pkg-pass',
      packageTitle: 'Paket Lulus Semua',
      programId: 'prog-ielts',
      programName: 'IELTS',
      durationMinutes: null,
      questions: [
        // Topik A: 3/5 = 60% (tepat batas lulus)
        makeQuestion({ questionId: 'q1', topicId: 't-a', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q2', topicId: 't-a', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q3', topicId: 't-a', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q4', topicId: 't-a', topicDisplayOrder: 1 }),
        makeQuestion({ questionId: 'q5', topicId: 't-a', topicDisplayOrder: 1 }),
        // Topik B: 2/2 = 100%
        makeQuestion({ questionId: 'q6', topicId: 't-b', topicDisplayOrder: 2 }),
        makeQuestion({ questionId: 'q7', topicId: 't-b', topicDisplayOrder: 2 }),
      ],
      answersByQuestionId: new Map([
        ['q1', 'A'],
        ['q2', 'A'],
        ['q3', 'A'],
        ['q4', 'B'],
        ['q5', 'B'],
        ['q6', 'A'],
        ['q7', 'A'],
      ]),
    });

    const result = buildSmartRemediation(snapshot.topicScores, new Map(), new Map());
    expect(result.allTopicsPassed).toBe(true);
    expect(result.appreciationMessage).toBe(ALL_TOPICS_PASSED_MESSAGE);
    expect(result.remediation).toEqual([]);
  });
});
