import { apiRequest } from './api';

export interface Session {
  id: string;
  userId: string;
  deviceName?: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
  lastUsedAt?: string;
  expiresAt?: string;
  current?: boolean;
}

export interface SessionListResponse {
  sessions: Session[];
}

export interface RevokeSessionResponse {
  success: boolean;
}

export async function listSessions(): Promise<Session[]> {
  const response = await apiRequest<SessionListResponse>('/sessions', {
    method: 'GET',
  });
  return response.sessions ?? [];
}

export async function revokeSession(sessionId: string): Promise<RevokeSessionResponse> {
  return apiRequest<RevokeSessionResponse>(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export async function revokeAllSessions(): Promise<RevokeSessionResponse> {
  return apiRequest<RevokeSessionResponse>('/sessions', {
    method: 'DELETE',
  });
}