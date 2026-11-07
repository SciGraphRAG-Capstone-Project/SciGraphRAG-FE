import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { session } from '@/shared/api/client';
import { authApi } from '../api';
import { AuthContext } from '../model/auth-context';
export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const token = useSyncExternalStore(session.subscribe, session.get);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void authApi
      .restore()
      .then((user) => {
        if (alive) client.setQueryData(['account'], user);
      })
      .catch(() => {
        session.set(null);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [client]);
  useEffect(() => {
    if (ready && !token) {
      void client.cancelQueries({ queryKey: ['account'] });
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'account' });
      client.setQueryData(['account'], null);
    }
  }, [token, ready, client]);
  const user = useQuery({
    queryKey: ['account'],
    queryFn: authApi.me,
    enabled: ready && Boolean(token),
    retry: false,
  });
  return (
    <AuthContext.Provider
      value={{
        user: token ? (user.data ?? undefined) : undefined,
        // A signed-out account is cached as null. Wait for the new account observer
        // before guards navigate, even while that prior query still has success status.
        loading: !ready || (Boolean(token) && !user.data && !user.error),
        error: user.error,
        refresh: () => {
          void user.refetch();
        },
        signedIn: (data) => {
          void client.cancelQueries({ queryKey: ['account'] });
          client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'account' });
          client.setQueryData(['account'], data);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
