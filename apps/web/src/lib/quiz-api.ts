import { apiClient } from './api-client';
import type { UserRole } from './auth-api';
import type { ContentStatus } from './catalog-api';

export const ALLOWED_OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;
export type OptionLabel = (typeof ALLOWED_OPTION_LABELS)[number];

export const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB (BR-005)
export const OWNERSHIP_TOOLTIP = 'Hanya pembuat atau Admin yang dapat mengubah/menghapus';

export interface QuestionOption {
  label: OptionLabel;
  text: string;
}

export interface QuizQuestion {
  id: string;
  topicId: string;
  passageText: string | null;
  questionText: string;
  questionImageKey: string | null;
  questionImagePath: string | null;
  options: QuestionOption[];
  optionCount: number;
  correctOption: OptionLabel;
  explanationText: string;
  explanationImageKey: string | null;
  explanationImagePath: string | null;
  linkedPackageCount: number;
  createdAt: string;
  updatedAt: string;
  topic: {
    id: string;
    title: string;
    displayOrder: number;
    subjectId: string;
    subject: {
      id: string;
      name: string;
      displayOrder: number;
      programId: string;
      program: {
        id: string;
        slug: string;
        name: string;
        displayOrder: number;
      };
    };
  };
  createdBy: {
    id: string;
    fullName: string;
    role: UserRole;
  };
  isOwnedByMe: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface QuizPackageTopicSummary {
  topicId: string;
  topicTitle: string;
  subjectName: string;
  questionCount: number;
}

export interface QuizPackageSummary {
  id: string;
  programId: string;
  title: string;
  description: string | null;
  durationMinutes: number | null;
  status: ContentStatus;
  questionCount: number;
  topicSummary: QuizPackageTopicSummary[];
  canPublish: boolean;
  createdAt: string;
  updatedAt: string;
  program: {
    id: string;
    slug: string;
    name: string;
    displayOrder: number;
  };
  createdBy: {
    id: string;
    fullName: string;
    role: UserRole;
  };
  isOwnedByMe: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface QuizPackageQuestionItem {
  id: string;
  displayOrder: number;
  topicId: string;
  passageText: string | null;
  questionText: string;
  questionImagePath: string | null;
  optionCount: number;
  correctOption: OptionLabel;
  topic: {
    id: string;
    title: string;
    displayOrder: number;
    subject: {
      id: string;
      name: string;
      displayOrder: number;
    };
  };
}

export interface QuizPackageDetail extends QuizPackageSummary {
  questionIds: string[];
  questions: QuizPackageQuestionItem[];
}

export function validateImageFileClient(file: File | null): string | null {
  if (!file) return null;
  const lower = file.name.toLowerCase();
  const validExt =
    lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
  if (!validExt) {
    return 'Gambar soal/pembahasan wajib berformat .jpg, .jpeg, atau .png.';
  }
  if (file.size === 0) {
    return 'Berkas gambar kosong tidak dapat diunggah.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Ukuran gambar maksimal 2 MB.';
  }
  return null;
}

export function validateQuestionFormClient(input: {
  topicId: string;
  questionText: string;
  options: QuestionOption[];
  correctOption: string;
  explanationText: string;
  questionImageFile?: File | null;
  explanationImageFile?: File | null;
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.topicId.trim()) {
    errors.topicId = 'Wajib memilih tepat 1 Bab/Topik untuk soal ini.';
  }
  if (!input.questionText.trim()) {
    errors.questionText = 'Teks pertanyaan wajib diisi.';
  }
  if (!input.explanationText.trim()) {
    errors.explanationText = 'Teks pembahasan langkah demi langkah wajib diisi.';
  }

  if (input.options.length < 4 || input.options.length > 5) {
    errors.options = 'Jumlah opsi jawaban harus 4 atau 5 (A–D atau A–E).';
  } else {
    const emptyOpt = input.options.find((opt) => !opt.text.trim());
    if (emptyOpt) {
      errors.options = `Teks jawaban pada opsi ${emptyOpt.label} wajib diisi.`;
    }
  }

  const validLabels = input.options.map((opt) => opt.label);
  if (!input.correctOption || !validLabels.includes(input.correctOption as OptionLabel)) {
    errors.correctOption = 'Pilih tepat 1 kunci jawaban benar sesuai opsi yang tersedia.';
  }

  if (input.questionImageFile) {
    const imgErr = validateImageFileClient(input.questionImageFile);
    if (imgErr) errors.questionImage = imgErr;
  }
  if (input.explanationImageFile) {
    const imgErr = validateImageFileClient(input.explanationImageFile);
    if (imgErr) errors.explanationImage = imgErr;
  }

  return errors;
}

export function validateQuizPackageFormClient(input: {
  programId: string;
  title: string;
  useTimer: boolean;
  durationMinutesInput: string;
  status: ContentStatus;
  questionIds: string[];
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.programId.trim()) {
    errors.programId = 'Program wajib dipilih.';
  }
  if (!input.title.trim()) {
    errors.title = 'Judul paket latihan wajib diisi.';
  }

  if (input.useTimer) {
    const raw = input.durationMinutesInput.trim();
    const parsed = Number(raw);
    if (!raw || !Number.isInteger(parsed) || parsed < 1) {
      errors.durationMinutes = 'Durasi timer wajib berupa bilangan bulat minimal 1 menit.';
    } else if (parsed > 600) {
      errors.durationMinutes = 'Durasi timer maksimal 600 menit.';
    }
  }

  if (input.status === 'PUBLISHED' && input.questionIds.length === 0) {
    errors.status = 'Paket latihan minimal wajib memuat 1 butir soal sebelum diterbitkan.';
    errors.questionIds = 'Pilih minimal 1 butir soal agar paket dapat diterbitkan.';
  }

  return errors;
}

export const quizApi = {
  // Bank Soal
  async listQuestions(params?: {
    programId?: string;
    subjectId?: string;
    topicId?: string;
    createdBy?: string;
    search?: string;
  }): Promise<QuizQuestion[]> {
    const res = await apiClient.get<{ questions: QuizQuestion[] }>('/backoffice/questions', {
      params: {
        ...(params?.programId ? { programId: params.programId } : {}),
        ...(params?.subjectId ? { subjectId: params.subjectId } : {}),
        ...(params?.topicId ? { topicId: params.topicId } : {}),
        ...(params?.createdBy ? { createdBy: params.createdBy } : {}),
        ...(params?.search?.trim() ? { search: params.search.trim() } : {}),
      },
    });
    return res.data.questions;
  },

  async getQuestion(id: string): Promise<QuizQuestion> {
    const res = await apiClient.get<{ question: QuizQuestion }>(`/backoffice/questions/${id}`);
    return res.data.question;
  },

  async createQuestion(payload: {
    topicId: string;
    passageText?: string | null;
    questionText: string;
    options: QuestionOption[];
    correctOption: OptionLabel;
    explanationText: string;
    questionImageFile?: File | null;
    explanationImageFile?: File | null;
  }): Promise<{ message: string; question: QuizQuestion }> {
    const hasFiles = Boolean(payload.questionImageFile || payload.explanationImageFile);
    if (hasFiles) {
      const form = new FormData();
      form.append('topicId', payload.topicId);
      if (payload.passageText !== undefined && payload.passageText !== null) {
        form.append('passageText', payload.passageText);
      }
      form.append('questionText', payload.questionText);
      form.append('options', JSON.stringify(payload.options));
      form.append('correctOption', payload.correctOption);
      form.append('explanationText', payload.explanationText);
      if (payload.questionImageFile) {
        form.append('questionImage', payload.questionImageFile);
      }
      if (payload.explanationImageFile) {
        form.append('explanationImage', payload.explanationImageFile);
      }

      const res = await apiClient.post<{ message: string; question: QuizQuestion }>(
        '/backoffice/questions',
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return res.data;
    }

    const res = await apiClient.post<{ message: string; question: QuizQuestion }>(
      '/backoffice/questions',
      {
        topicId: payload.topicId,
        passageText: payload.passageText ?? null,
        questionText: payload.questionText,
        options: payload.options,
        correctOption: payload.correctOption,
        explanationText: payload.explanationText,
      },
    );
    return res.data;
  },

  async updateQuestion(
    id: string,
    payload: {
      topicId?: string;
      passageText?: string | null;
      questionText?: string;
      options?: QuestionOption[];
      correctOption?: OptionLabel;
      explanationText?: string;
      questionImageFile?: File | null;
      explanationImageFile?: File | null;
      removeQuestionImage?: boolean;
      removeExplanationImage?: boolean;
    },
  ): Promise<{ message: string; question: QuizQuestion }> {
    const hasFiles = Boolean(payload.questionImageFile || payload.explanationImageFile);
    if (hasFiles) {
      const form = new FormData();
      if (payload.topicId !== undefined) form.append('topicId', payload.topicId);
      if (payload.passageText !== undefined) {
        form.append('passageText', payload.passageText ?? '');
      }
      if (payload.questionText !== undefined) form.append('questionText', payload.questionText);
      if (payload.options !== undefined) form.append('options', JSON.stringify(payload.options));
      if (payload.correctOption !== undefined) form.append('correctOption', payload.correctOption);
      if (payload.explanationText !== undefined) {
        form.append('explanationText', payload.explanationText);
      }
      if (payload.removeQuestionImage) form.append('removeQuestionImage', 'true');
      if (payload.removeExplanationImage) form.append('removeExplanationImage', 'true');
      if (payload.questionImageFile) form.append('questionImage', payload.questionImageFile);
      if (payload.explanationImageFile) {
        form.append('explanationImage', payload.explanationImageFile);
      }

      const res = await apiClient.patch<{ message: string; question: QuizQuestion }>(
        `/backoffice/questions/${id}`,
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return res.data;
    }

    const res = await apiClient.patch<{ message: string; question: QuizQuestion }>(
      `/backoffice/questions/${id}`,
      {
        ...(payload.topicId !== undefined ? { topicId: payload.topicId } : {}),
        ...(payload.passageText !== undefined ? { passageText: payload.passageText } : {}),
        ...(payload.questionText !== undefined ? { questionText: payload.questionText } : {}),
        ...(payload.options !== undefined ? { options: payload.options } : {}),
        ...(payload.correctOption !== undefined ? { correctOption: payload.correctOption } : {}),
        ...(payload.explanationText !== undefined
          ? { explanationText: payload.explanationText }
          : {}),
        ...(payload.removeQuestionImage ? { removeQuestionImage: true } : {}),
        ...(payload.removeExplanationImage ? { removeExplanationImage: true } : {}),
      },
    );
    return res.data;
  },

  async deleteQuestion(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/questions/${id}`);
    return res.data;
  },

  // Paket Latihan
  async listQuizPackages(params?: {
    programId?: string;
    status?: ContentStatus;
    createdBy?: string;
    search?: string;
  }): Promise<QuizPackageSummary[]> {
    const res = await apiClient.get<{ quizPackages: QuizPackageSummary[] }>(
      '/backoffice/quiz-packages',
      {
        params: {
          ...(params?.programId ? { programId: params.programId } : {}),
          ...(params?.status ? { status: params.status } : {}),
          ...(params?.createdBy ? { createdBy: params.createdBy } : {}),
          ...(params?.search?.trim() ? { search: params.search.trim() } : {}),
        },
      },
    );
    return res.data.quizPackages;
  },

  async getQuizPackage(id: string): Promise<QuizPackageDetail> {
    const res = await apiClient.get<{ quizPackage: QuizPackageDetail }>(
      `/backoffice/quiz-packages/${id}`,
    );
    return res.data.quizPackage;
  },

  async createQuizPackage(payload: {
    programId: string;
    title: string;
    description?: string | null;
    durationMinutes?: number | null;
    status: ContentStatus;
    questionIds: string[];
  }): Promise<{ message: string; quizPackage: QuizPackageDetail }> {
    const res = await apiClient.post<{ message: string; quizPackage: QuizPackageDetail }>(
      '/backoffice/quiz-packages',
      payload,
    );
    return res.data;
  },

  async updateQuizPackage(
    id: string,
    payload: {
      programId?: string;
      title?: string;
      description?: string | null;
      durationMinutes?: number | null;
      status?: ContentStatus;
      questionIds?: string[];
    },
  ): Promise<{ message: string; quizPackage: QuizPackageDetail }> {
    const res = await apiClient.patch<{ message: string; quizPackage: QuizPackageDetail }>(
      `/backoffice/quiz-packages/${id}`,
      payload,
    );
    return res.data;
  },

  async deleteQuizPackage(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/quiz-packages/${id}`);
    return res.data;
  },

  // Media terautentikasi untuk pratinjau gambar soal/pembahasan (ADR-006)
  async fetchAuthenticatedImageBlob(imagePath: string): Promise<Blob> {
    const res = await apiClient.get<Blob>(imagePath, {
      responseType: 'blob',
    });
    return res.data;
  },
};
