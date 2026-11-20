export function invitationPath(value: string, origin: string): string | undefined {
  let token = value.trim();
  if (token.startsWith('/') || /^[a-z][a-z\d+.-]*:/i.test(token)) {
    try {
      const url = new URL(token, origin);
      const match = url.pathname.match(/^\/project-invitations\/([^/]+)\/?$/);
      if (url.origin !== origin || url.username || url.password || !match) return;
      token = decodeURIComponent(match[1]);
    } catch {
      return;
    }
  }
  if (token.length < 32 || token.length > 512 || /[\s/\\?#]/.test(token)) return;
  return `/project-invitations/${encodeURIComponent(token)}`;
}
