// Credentials live only in this module's memory, never in browser storage or Query keys.
let accessToken: string | null = null;
let revision = 0;
let identityVersion = 0;
const listeners = new Set<() => void>();
function update(token: string | null, replace: boolean) {
  revision++;
  if (replace) identityVersion++;
  accessToken = token;
  listeners.forEach((listener) => listener());
}
export const session = {
  get: () => accessToken,
  revision: () => revision,
  identityVersion: () => identityVersion,
  set(token: string | null) {
    update(token, true);
  },
  // A token rotation retains the same account/session boundary.
  rotate: (token: string) => update(token, false),
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
