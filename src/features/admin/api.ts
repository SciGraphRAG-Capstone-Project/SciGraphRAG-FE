import { api } from '@/shared/api/client';
import type { Envelope, Page, User } from '@/shared/api/types';
export const adminApi = {
  async users(page = 0, status?: User['status']) {
    return (
      await api.get<Envelope<Page<User>>>('/api/v1/admin/users', {
        params: { page, size: 20, status },
      })
    ).data.data;
  },
  async status(id: string, status: 'ACTIVE' | 'SUSPENDED', reason: string) {
    return (
      await api.patch<Envelope<User>>(`/api/v1/admin/users/${encodeURIComponent(id)}/status`, {
        status,
        reason,
      })
    ).data.data;
  },
  async remove(id: string) {
    await api.delete(`/api/v1/admin/users/${encodeURIComponent(id)}`);
  },
};
