import { ApiError, api, session } from '@/shared/api/client';
import type { Envelope, Session, OtpChallenge, User } from '@/shared/api/types';
import { googleConnection } from './model/google-connection';
type RestoredAccount = { user: User; identityVersion: number };
let restoring: Promise<RestoredAccount> | null = null;
function requireCurrentIdentity(version: number) {
  if (session.identityVersion() !== version) throw new ApiError('SESSION_CHANGED', 401);
}
async function exchangeSession(
  path: string,
  input?: Record<string, string>,
): Promise<RestoredAccount> {
  const version = session.identityVersion();
  const { data } = await api.post<Envelope<Session>>(path, input).catch((error: unknown) => {
    requireCurrentIdentity(version);
    throw error;
  });
  requireCurrentIdentity(version);
  session.set(data.data.accessToken);
  return { user: data.data.user, identityVersion: session.identityVersion() };
}
export const authApi = {
  restore() {
    restoring ??= exchangeSession('/api/v1/auth/token/refresh').finally(() => {
      restoring = null;
    });
    return restoring;
  },
  async login(input: { email: string; password: string }) {
    return (await exchangeSession('/api/v1/auth/login', input)).user;
  },
  async google(idToken: string) {
    const account = await exchangeSession('/api/v1/auth/google', { idToken });
    requireCurrentIdentity(account.identityVersion);
    googleConnection.confirm(account.identityVersion);
    return account.user;
  },
  async linkGoogle(idToken: string) {
    return (await api.post<Envelope<User>>('/api/v1/auth/google/link', { idToken })).data.data;
  },
  async register(input: { email: string; password: string; displayName: string }) {
    return (await api.post<Envelope<OtpChallenge>>('/api/v1/auth/register', input)).data.data;
  },
  async verify(input: { email: string; otp: string }) {
    return (await api.post<Envelope<User>>('/api/v1/auth/email-verifications/confirm', input)).data
      .data;
  },
  async resend(email: string) {
    return (
      await api.post<Envelope<OtpChallenge>>('/api/v1/auth/email-verifications/resend', { email })
    ).data.data;
  },
  async me() {
    return (await api.get<Envelope<User>>('/api/v1/users/me')).data.data;
  },
  async profile(displayName: string) {
    return (await api.patch<Envelope<User>>('/api/v1/users/me', { displayName })).data.data;
  },
  async requestPasswordReset(email: string) {
    await api.post('/api/v1/auth/password-reset/request', { email });
  },
  async resetPassword(input: { email: string; otp: string; newPassword: string }) {
    const version = session.identityVersion();
    await api.post('/api/v1/auth/password-reset/confirm', input);
    requireCurrentIdentity(version);
    session.set(null);
  },
  async changePassword(input: { currentPassword: string; newPassword: string }) {
    const version = session.identityVersion();
    await api.post('/api/v1/auth/password/change', input);
    requireCurrentIdentity(version);
    session.set(null);
  },
  async logout(all: boolean) {
    await api.post(`/api/v1/auth/${all ? 'logout-all' : 'logout'}`);
    session.set(null);
  },
};
