import { apiClient } from './api-client';
import type { UserRole } from './auth-api';

export type ContentStatus = 'DRAFT' | 'PUBLISHED';

export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (BR-005)

export interface CatalogProgram {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  counts: {
    subjects: number;
    students: number;
    quizPackages: number;
    liveClasses: number;
  };
}

export interface CatalogSubject {
  id: string;
  programId: string;
  name: string;
  description: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  program: {
    id: string;
    slug: string;
    name: string;
    displayOrder: number;
  };
  topicCount: number;
}

export interface CatalogTopic {
  id: string;
  subjectId: string;
  title: string;
  description: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  subject: {
    id: string;
    name: string;
    programId: string;
    displayOrder: number;
    program: {
      id: string;
      slug: string;
      name: string;
      displayOrder: number;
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
  deleteBlockedReason: string | null;
  counts: {
    videos: number;
    pdfModules: number;
    questions: number;
    totalLinked: number;
  };
}

export interface CatalogVideo {
  id: string;
  topicId: string;
  title: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  thumbnailUrl: string;
  status: ContentStatus;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  topic: {
    id: string;
    title: string;
    subjectId: string;
    subject: {
      id: string;
      name: string;
      programId: string;
      program: {
        id: string;
        slug: string;
        name: string;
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

export interface CatalogPdfModule {
  id: string;
  topicId: string;
  title: string;
  originalFilename: string;
  fileSizeBytes: number;
  status: ContentStatus;
  displayOrder: number;
  streamPath: string;
  createdAt: string;
  updatedAt: string;
  topic: CatalogVideo['topic'];
  createdBy: CatalogVideo['createdBy'];
  isOwnedByMe: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function extractYoutubeVideoIdClient(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  let candidate: string | null = null;
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = segments[0] ?? null;
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v');
  } else if (
    segments.length >= 2 &&
    ['embed', 'shorts', 'live', 'v'].includes(segments[0])
  ) {
    candidate = segments[1];
  }

  return candidate && YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
}

export function validatePdfFileClient(file: File | null): string | null {
  if (!file) {
    return 'Pilih file berformat .pdf (maksimal 10 MB).';
  }
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.pdf')) {
    return 'Modul materi wajib berformat .pdf.';
  }
  if (file.size === 0) {
    return 'Berkas kosong tidak dapat diunggah.';
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return 'Ukuran file PDF maksimal 10 MB.';
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const catalogApi = {
  // Programs
  async listPrograms(): Promise<CatalogProgram[]> {
    const res = await apiClient.get<{ programs: CatalogProgram[] }>('/backoffice/programs');
    return res.data.programs;
  },

  async createProgram(payload: {
    name: string;
    slug?: string;
    description?: string;
    displayOrder?: number;
  }): Promise<{ message: string; program: CatalogProgram }> {
    const res = await apiClient.post<{ message: string; program: CatalogProgram }>(
      '/backoffice/programs',
      payload,
    );
    return res.data;
  },

  async updateProgram(
    id: string,
    payload: {
      name?: string;
      slug?: string;
      description?: string;
      displayOrder?: number;
    },
  ): Promise<{ message: string; program: CatalogProgram }> {
    const res = await apiClient.patch<{ message: string; program: CatalogProgram }>(
      `/backoffice/programs/${id}`,
      payload,
    );
    return res.data;
  },

  async deleteProgram(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/programs/${id}`);
    return res.data;
  },

  // Subjects
  async listSubjects(programId?: string): Promise<CatalogSubject[]> {
    const res = await apiClient.get<{ subjects: CatalogSubject[] }>('/backoffice/subjects', {
      params: programId ? { programId } : undefined,
    });
    return res.data.subjects;
  },

  async createSubject(payload: {
    programId: string;
    name: string;
    description?: string;
    displayOrder?: number;
  }): Promise<{ message: string; subject: CatalogSubject }> {
    const res = await apiClient.post<{ message: string; subject: CatalogSubject }>(
      '/backoffice/subjects',
      payload,
    );
    return res.data;
  },

  async updateSubject(
    id: string,
    payload: {
      programId?: string;
      name?: string;
      description?: string;
      displayOrder?: number;
    },
  ): Promise<{ message: string; subject: CatalogSubject }> {
    const res = await apiClient.patch<{ message: string; subject: CatalogSubject }>(
      `/backoffice/subjects/${id}`,
      payload,
    );
    return res.data;
  },

  async deleteSubject(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/subjects/${id}`);
    return res.data;
  },

  // Topics
  async listTopics(params?: { programId?: string; subjectId?: string }): Promise<CatalogTopic[]> {
    const res = await apiClient.get<{ topics: CatalogTopic[] }>('/backoffice/topics', {
      params: {
        ...(params?.programId ? { programId: params.programId } : {}),
        ...(params?.subjectId ? { subjectId: params.subjectId } : {}),
      },
    });
    return res.data.topics;
  },

  async createTopic(payload: {
    subjectId: string;
    title: string;
    description?: string;
    displayOrder?: number;
  }): Promise<{ message: string; topic: CatalogTopic }> {
    const res = await apiClient.post<{ message: string; topic: CatalogTopic }>(
      '/backoffice/topics',
      payload,
    );
    return res.data;
  },

  async updateTopic(
    id: string,
    payload: {
      subjectId?: string;
      title?: string;
      description?: string;
      displayOrder?: number;
    },
  ): Promise<{ message: string; topic: CatalogTopic }> {
    const res = await apiClient.patch<{ message: string; topic: CatalogTopic }>(
      `/backoffice/topics/${id}`,
      payload,
    );
    return res.data;
  },

  async deleteTopic(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/topics/${id}`);
    return res.data;
  },

  // Videos
  async listVideos(params?: {
    programId?: string;
    subjectId?: string;
    topicId?: string;
    status?: ContentStatus;
  }): Promise<CatalogVideo[]> {
    const res = await apiClient.get<{ videos: CatalogVideo[] }>('/backoffice/videos', {
      params: {
        ...(params?.programId ? { programId: params.programId } : {}),
        ...(params?.subjectId ? { subjectId: params.subjectId } : {}),
        ...(params?.topicId ? { topicId: params.topicId } : {}),
        ...(params?.status ? { status: params.status } : {}),
      },
    });
    return res.data.videos;
  },

  async createVideo(payload: {
    topicId: string;
    title: string;
    youtubeUrl: string;
    status: ContentStatus;
    displayOrder?: number;
  }): Promise<{ message: string; video: CatalogVideo }> {
    const res = await apiClient.post<{ message: string; video: CatalogVideo }>(
      '/backoffice/videos',
      payload,
    );
    return res.data;
  },

  async updateVideo(
    id: string,
    payload: {
      topicId?: string;
      title?: string;
      youtubeUrl?: string;
      status?: ContentStatus;
      displayOrder?: number;
    },
  ): Promise<{ message: string; video: CatalogVideo }> {
    const res = await apiClient.patch<{ message: string; video: CatalogVideo }>(
      `/backoffice/videos/${id}`,
      payload,
    );
    return res.data;
  },

  async deleteVideo(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/videos/${id}`);
    return res.data;
  },

  // PDF Modules
  async listPdfs(params?: {
    programId?: string;
    subjectId?: string;
    topicId?: string;
    status?: ContentStatus;
  }): Promise<CatalogPdfModule[]> {
    const res = await apiClient.get<{ pdfModules: CatalogPdfModule[] }>('/backoffice/pdfs', {
      params: {
        ...(params?.programId ? { programId: params.programId } : {}),
        ...(params?.subjectId ? { subjectId: params.subjectId } : {}),
        ...(params?.topicId ? { topicId: params.topicId } : {}),
        ...(params?.status ? { status: params.status } : {}),
      },
    });
    return res.data.pdfModules;
  },

  async createPdf(payload: {
    topicId: string;
    title: string;
    status: ContentStatus;
    displayOrder?: number;
    file: File;
  }): Promise<{ message: string; pdfModule: CatalogPdfModule }> {
    const form = new FormData();
    form.append('topicId', payload.topicId);
    form.append('title', payload.title);
    form.append('status', payload.status);
    if (payload.displayOrder !== undefined) {
      form.append('displayOrder', String(payload.displayOrder));
    }
    form.append('file', payload.file);

    const res = await apiClient.post<{ message: string; pdfModule: CatalogPdfModule }>(
      '/backoffice/pdfs',
      form,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
    return res.data;
  },

  async updatePdf(
    id: string,
    payload: {
      topicId?: string;
      title?: string;
      status?: ContentStatus;
      displayOrder?: number;
      file?: File | null;
    },
  ): Promise<{ message: string; pdfModule: CatalogPdfModule }> {
    if (payload.file) {
      const form = new FormData();
      if (payload.topicId !== undefined) form.append('topicId', payload.topicId);
      if (payload.title !== undefined) form.append('title', payload.title);
      if (payload.status !== undefined) form.append('status', payload.status);
      if (payload.displayOrder !== undefined) {
        form.append('displayOrder', String(payload.displayOrder));
      }
      form.append('file', payload.file);

      const res = await apiClient.patch<{ message: string; pdfModule: CatalogPdfModule }>(
        `/backoffice/pdfs/${id}`,
        form,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        },
      );
      return res.data;
    }

    const res = await apiClient.patch<{ message: string; pdfModule: CatalogPdfModule }>(
      `/backoffice/pdfs/${id}`,
      {
        ...(payload.topicId !== undefined ? { topicId: payload.topicId } : {}),
        ...(payload.title !== undefined ? { title: payload.title } : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        ...(payload.displayOrder !== undefined ? { displayOrder: payload.displayOrder } : {}),
      },
    );
    return res.data;
  },

  async deletePdf(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/backoffice/pdfs/${id}`);
    return res.data;
  },

  async fetchPdfBlob(pdfId: string, download = false): Promise<Blob> {
    const res = await apiClient.get<Blob>(`/media/pdfs/${pdfId}/stream`, {
      params: download ? { download: 'true' } : undefined,
      responseType: 'blob',
    });
    return res.data;
  },
};
