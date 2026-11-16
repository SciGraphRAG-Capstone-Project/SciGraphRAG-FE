import { session } from '@/shared/api/client';

// A UI hint from a successful Google operation, never an authorization signal.
// The User contract has no provider list; a fresh page starts with unknown status.
let confirmedIdentity = -1;
const listeners = new Set<() => void>();

export const googleConnection = {
  connected: () => Boolean(session.get()) && confirmedIdentity === session.identityVersion(),
  confirm(identityVersion: number) {
    if (!session.get() || identityVersion !== session.identityVersion()) return;
    confirmedIdentity = identityVersion;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    const unsubscribe = session.subscribe(listener);
    return () => {
      listeners.delete(listener);
      unsubscribe();
    };
  },
};
