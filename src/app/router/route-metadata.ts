export function routeTitle(pathname: string): string {
  if (/^\/curation\/review\/[^/]+\/?$/.test(pathname)) return 'Review detail';
  const titles: Record<string, string> = {
    '/workspace': 'Research workspace',
    '/papers': 'Paper library',
    '/graph': 'Graph explorer',
    '/saved': 'Saved research',
    '/curation': 'Review queue',
    '/admin/users': 'User management',
    '/admin/monitor': 'System monitor',
    '/admin/settings': 'Settings',
  };
  return titles[pathname.replace(/\/$/, '')] ?? 'Page not found';
}
