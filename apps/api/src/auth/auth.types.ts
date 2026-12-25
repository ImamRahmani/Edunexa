import { UserRole, UserStatus } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  tokenVersion: number;
}

export interface JwtTokenPayload {
  sub: string;
  role: UserRole;
  tokenVersion: number;
  type: 'access' | 'refresh';
  iat?: number;
  exp?: number;
}

export interface AuthProgramItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  displayOrder: number;
}

export interface AuthUserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  requestedProgram: AuthProgramItem | null;
  activePrograms: AuthProgramItem[];
  rejectionReason: string | null;
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
}

export interface AuthLoginResponse {
  accountBlocked: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUserProfile;
  adminWhatsappNumber: string;
}

export interface AuthRegisterResponse {
  message: string;
  user: AuthUserProfile;
  adminWhatsappNumber: string;
}

export interface AuthMeResponse {
  user: AuthUserProfile;
  adminWhatsappNumber: string;
}

export type OwnershipResource =
  | 'topic'
  | 'video'
  | 'pdfModule'
  | 'question'
  | 'quizPackage'
  | 'liveClass';

export interface OwnershipCheckConfig {
  resource: OwnershipResource;
  paramName?: string;
}
