import { api, session } from '@/shared/api/client';
import type { Envelope, Session, OtpChallenge, User } from '@/shared/api/types';
let restoring: Promise<User> | null = null;
export const authApi = {
  restore() {
    restoring ??= api
      .post<Envelope<Session>>('/api/v1/auth/token/refresh')
      .then(({ data }) => {
        session.set(data.data.accessToken);
        return data.data.user;
      })
      .finally(() => {
        restoring = null;
      });
    return restoring;
  },
  async login(input: { email: string; password: string }) {
    const { data } = await api.post<Envelope<Session>>('/api/v1/auth/login', input);
    session.set(data.data.accessToken);
    return data.data.user;
  },
  async google(idToken: string) {
    const { data } = await api.post<Envelope<Session>>('/api/v1/auth/google', { idToken });
    session.set(data.data.accessToken);
    return data.data.user;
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
  async logout(all: boolean) {
    await api.post(`/api/v1/auth/${all ? 'logout-all' : 'logout'}`);
    session.set(null);
  },
};
