import { apiClient } from './api-client';
import type { ProgramSummary, UserStatus } from './auth-api';

export interface AdminDashboardMetrics {
  pendingStudentsCount: number;
  activeStudentsCount: number;
  publishedMaterialsCount: number;
  upcomingLiveClassesCount: number;
}

export interface TentorDashboardMetrics {
  myMaterialsCount: number;
  myQuestionsCount: number;
  upcomingLiveClassesCount: number;
}

export type BackofficeDashboardResponse =
  | {
      role: 'ADMIN';
      serverTimeWita: string;
      witaDate: string;
      metrics: AdminDashboardMetrics;
    }
  | {
      role: 'TENTOR';
      serverTimeWita: string;
      witaDate: string;
      metrics: TentorDashboardMetrics;
    };

export interface StudentItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  requestedProgram: ProgramSummary | null;
  activePrograms: ProgramSummary[];
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentsListResponse {
  items: StudentItem[];
  summary: {
    total: number;
    pending: number;
    active: number;
    rejected: number;
    deactivated: number;
  };
}

export interface TentorItem {
  id: string;
  fullName: string;
  email: string;
  role: 'TENTOR';
  status: 'ACTIVE' | 'DEACTIVATED';
  createdAt: string;
  updatedAt: string;
}

export interface TentorsListResponse {
  items: TentorItem[];
  summary: {
    total: number;
    active: number;
    deactivated: number;
  };
}

export const usersApi = {
  async getDashboard(): Promise<BackofficeDashboardResponse> {
    const res = await apiClient.get<BackofficeDashboardResponse>('/backoffice/dashboard');
    return res.data;
  },

  async listStudents(params?: {
    status?: UserStatus;
    search?: string;
  }): Promise<StudentsListResponse> {
    const res = await apiClient.get<StudentsListResponse>('/backoffice/students', {
      params: {
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.search?.trim() ? { search: params.search.trim() } : {}),
      },
    });
    return res.data;
  },

  async approveStudent(id: string, programIds: string[]): Promise<{ message: string; student: StudentItem }> {
    const res = await apiClient.post<{ message: string; student: StudentItem }>(
      `/backoffice/students/${id}/approve`,
      { programIds },
    );
    return res.data;
  },

  async rejectStudent(id: string, reason: string): Promise<{ message: string; student: StudentItem }> {
    const res = await apiClient.post<{ message: string; student: StudentItem }>(
      `/backoffice/students/${id}/reject`,
      { reason },
    );
    return res.data;
  },

  async updateStudentPrograms(
    id: string,
    programIds: string[],
  ): Promise<{ message: string; student: StudentItem }> {
    const res = await apiClient.put<{ message: string; student: StudentItem }>(
      `/backoffice/students/${id}/programs`,
      { programIds },
    );
    return res.data;
  },

  async updateStudentStatus(
    id: string,
    status: 'ACTIVE' | 'DEACTIVATED',
  ): Promise<{ message: string; student: StudentItem }> {
    const res = await apiClient.patch<{ message: string; student: StudentItem }>(
      `/backoffice/students/${id}/status`,
      { status },
    );
    return res.data;
  },

  async resetStudentPassword(id: string, newPassword: string): Promise<{ message: string }> {
    const res = await apiClient.post<{ message: string }>(
      `/backoffice/students/${id}/reset-password`,
      { newPassword },
    );
    return res.data;
  },

  async listTentors(status?: 'ACTIVE' | 'DEACTIVATED'): Promise<TentorsListResponse> {
    const res = await apiClient.get<TentorsListResponse>('/backoffice/tentors', {
      params: status ? { status } : undefined,
    });
    return res.data;
  },

  async createTentor(payload: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<{ message: string; tentor: TentorItem }> {
    const res = await apiClient.post<{ message: string; tentor: TentorItem }>(
      '/backoffice/tentors',
      payload,
    );
    return res.data;
  },

  async updateTentor(
    id: string,
    payload: { fullName?: string; email?: string },
  ): Promise<{ message: string; tentor: TentorItem }> {
    const res = await apiClient.patch<{ message: string; tentor: TentorItem }>(
      `/backoffice/tentors/${id}`,
      payload,
    );
    return res.data;
  },

  async updateTentorStatus(
    id: string,
    status: 'ACTIVE' | 'DEACTIVATED',
  ): Promise<{ message: string; tentor: TentorItem }> {
    const res = await apiClient.patch<{ message: string; tentor: TentorItem }>(
      `/backoffice/tentors/${id}/status`,
      { status },
    );
    return res.data;
  },

  async resetTentorPassword(id: string, newPassword: string): Promise<{ message: string }> {
    const res = await apiClient.post<{ message: string }>(
      `/backoffice/tentors/${id}/reset-password`,
      { newPassword },
    );
    return res.data;
  },
};
