import { apiClient } from './api-client';

export type UserRole = 'ADMIN' | 'TENTOR' | 'STUDENT';
export type UserStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'DEACTIVATED';

export interface ProgramSummary {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  displayOrder: number;
}

export interface AuthUserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  requestedProgram: ProgramSummary | null;
  activePrograms: ProgramSummary[];
  rejectionReason: string | null;
}

export interface LoginResponse {
  accountBlocked: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUserProfile;
  adminWhatsappNumber: string;
}

export interface MeResponse {
  user: AuthUserProfile;
  adminWhatsappNumber: string;
}

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/auth/login', { email, password });
    return res.data;
  },

  async me(): Promise<MeResponse> {
    const res = await apiClient.get<MeResponse>('/auth/me');
    return res.data;
  },

  async logout(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async getPrograms(): Promise<ProgramSummary[]> {
    const res = await apiClient.get<{ items: ProgramSummary[] }>('/auth/programs');
    return res.data.items;
  },
};
