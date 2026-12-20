import { apiFetch, path, ApiError } from './api';

export interface TwoFactorSetup {
  secret: string;
  qrCodeUrl: string;
  recoveryCodes: string[];
}

export interface TwoFactorStatus {
  enabled: boolean;
  confirmedAt?: string;
}

export interface TwoFactorVerifyInput {
  code: string;
}

export interface TwoFactorDisableInput {
  code: string;
}

export interface TwoFactorRecoveryCodes {
  recoveryCodes: string[];
}

export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  return apiFetch<TwoFactorStatus>(path('/auth/2fa/status'));
}

export async function setupTwoFactor(): Promise<TwoFactorSetup> {
  return apiFetch<TwoFactorSetup>(path('/auth/2fa/setup'), {
    method: 'POST',
  });
}

export async function verifyTwoFactor(input: TwoFactorVerifyInput): Promise<TwoFactorStatus> {
  return apiFetch<TwoFactorStatus>(path('/auth/2fa/verify'), {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function disableTwoFactor(input: TwoFactorDisableInput): Promise<void> {
  await apiFetch<void>(path('/auth/2fa/disable'), {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function regenerateRecoveryCodes(input: TwoFactorDisableInput): Promise<TwoFactorRecoveryCodes> {
  return apiFetch<TwoFactorRecoveryCodes>(path('/auth/2fa/recovery-codes'), {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export { ApiError };