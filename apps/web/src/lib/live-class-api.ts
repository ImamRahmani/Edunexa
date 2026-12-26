import type { StatusBadgeVariant } from '@/components/shared/status-badge';
import { apiClient } from './api-client';

export type LiveClassStatus = 'UPCOMING' | 'JOINABLE' | 'LIVE' | 'ARCHIVED';
export type LiveClassTab = 'upcoming' | 'archived';

export interface BackofficeLiveClass {
  id: string;
  programId: string;
  program: {
    id: string;
    slug: string;
    name: string;
  };
  title: string;
  instructorName: string;
  startAt: string;
  endAt: string;
  zoomUrl: string;
  meetingId: string | null;
  passcode: string | null;
  status: LiveClassStatus;
  statusLabel: string;
  canJoin: boolean;
  disabledReason: string | null;
  joinOpensAt: string;
  joinOpensAtWita: string;
  dateWita: string;
  dateDisplayWita: string;
  startTimeWita: string;
  endTimeWita: string;
  timeRangeWita: string;
  scheduleDisplayWita: string;
  startAtWita: string;
  endAtWita: string;
  createdById: string;
  createdByName: string;
  createdByRole: 'ADMIN' | 'TENTOR';
  isOwner: boolean;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackofficeLiveClassListResponse {
  serverTimeWita: string;
  witaDate: string;
  counts: {
    upcoming: number;
    archived: number;
  };
  liveClasses: BackofficeLiveClass[];
}

export interface LiveClassFormValues {
  programId: string;
  title: string;
  instructorName: string;
  dateWita: string;
  startTimeWita: string;
  endTimeWita: string;
  zoomUrl: string;
  meetingId: string;
  passcode: string;
}

export interface LiveClassMutationPayload {
  programId: string;
  title: string;
  instructorName: string;
  dateWita: string;
  startTimeWita: string;
  endTimeWita: string;
  zoomUrl: string;
  meetingId?: string | null;
  passcode?: string | null;
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validasi klien URL Zoom HTTPS resmi (`zoom.us` atau `*.zoom.us`) dengan path tidak kosong.
 */
export function isValidZoomUrlClient(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'zoom.us' && !host.endsWith('.zoom.us')) {
    return false;
  }

  if (!parsed.pathname || parsed.pathname === '/' || parsed.pathname.trim().length <= 1) {
    return false;
  }

  return true;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Validasi formulir Live Class (AC-026, BR-009) di sisi klien sebelum dikirim ke API.
 */
export function validateLiveClassFormClient(values: LiveClassFormValues): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!values.programId.trim()) {
    errors.programId = 'Program wajib dipilih.';
  }

  const title = values.title.trim();
  if (title.length < 3) {
    errors.title = 'Judul sesi minimal 3 karakter.';
  } else if (title.length > 200) {
    errors.title = 'Judul sesi maksimal 200 karakter.';
  }

  const instructor = values.instructorName.trim();
  if (instructor.length < 2) {
    errors.instructorName = 'Nama pengajar minimal 2 karakter.';
  } else if (instructor.length > 150) {
    errors.instructorName = 'Nama pengajar maksimal 150 karakter.';
  }

  const dateWita = values.dateWita.trim();
  if (!DATE_REGEX.test(dateWita)) {
    errors.dateWita = 'Tanggal jadwal (WITA) wajib diisi.';
  }

  const startTime = values.startTimeWita.trim();
  const endTime = values.endTimeWita.trim();
  const startValid = TIME_REGEX.test(startTime);
  const endValid = TIME_REGEX.test(endTime);

  if (!startValid) {
    errors.startTimeWita = 'Jam mulai (WITA) wajib diisi dengan format HH:mm.';
  }
  if (!endValid) {
    errors.endTimeWita = 'Jam selesai (WITA) wajib diisi dengan format HH:mm.';
  }
  if (startValid && endValid && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    errors.endTimeWita = 'Waktu selesai harus lebih besar dari waktu mulai (WITA).';
  }

  if (!isValidZoomUrlClient(values.zoomUrl)) {
    errors.zoomUrl = 'Tautan harus berupa URL Zoom HTTPS yang valid (mis. https://us02web.zoom.us/j/...).';
  }

  if (values.meetingId.trim().length > 60) {
    errors.meetingId = 'Meeting ID maksimal 60 karakter.';
  }

  if (values.passcode.trim().length > 60) {
    errors.passcode = 'Passcode maksimal 60 karakter.';
  }

  return errors;
}

export function getLiveClassStatusBadgeVariant(status: LiveClassStatus): StatusBadgeVariant {
  switch (status) {
    case 'LIVE':
      return 'live';
    case 'JOINABLE':
      return 'success';
    case 'UPCOMING':
      return 'warning';
    case 'ARCHIVED':
      return 'neutral';
  }
}

export const liveClassApi = {
  async list(params: {
    tab?: LiveClassTab;
    programId?: string;
    search?: string;
  }): Promise<BackofficeLiveClassListResponse> {
    const query = new URLSearchParams();
    if (params.tab) query.set('tab', params.tab);
    if (params.programId) query.set('programId', params.programId);
    if (params.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    const { data } = await apiClient.get<BackofficeLiveClassListResponse>(
      `/backoffice/live-classes${qs ? `?${qs}` : ''}`,
    );
    return data;
  },

  async create(payload: LiveClassMutationPayload): Promise<BackofficeLiveClass> {
    const { data } = await apiClient.post<{ liveClass: BackofficeLiveClass }>(
      '/backoffice/live-classes',
      payload,
    );
    return data.liveClass;
  },

  async update(id: string, payload: LiveClassMutationPayload): Promise<BackofficeLiveClass> {
    const { data } = await apiClient.patch<{ liveClass: BackofficeLiveClass }>(
      `/backoffice/live-classes/${id}`,
      payload,
    );
    return data.liveClass;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/backoffice/live-classes/${id}`);
  },
};
