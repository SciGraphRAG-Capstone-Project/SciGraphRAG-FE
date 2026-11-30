export function routeTitle(pathname: string): string {
  const normalized = pathname.replace(/\/$/, '');
  if (/^\/admin\/domains\/[^/]+\/ontology$/.test(normalized)) return 'Domain ontology';
  if (/^\/projects\/[^/]+\/papers\/[^/]+$/.test(normalized)) return 'Paper details';
  if (/^\/projects\/[^/]+\/builds\/[^/]+$/.test(normalized)) return 'Build details';
  if (/^\/projects\/[^/]+\/findings\/[^/]+$/.test(normalized)) return 'Research finding';
  if (/^\/projects\/[^/]+$/.test(normalized)) return 'Project overview';
  const tail = normalized.split('/').at(-1) ?? '';
  const titles: Record<string, string> = {
    projects: 'Research projects',
    trash: 'Trash',
    members: 'Members & permissions',
    papers: 'Paper library',
    builds: 'Graph builds',
    jobs: 'Project jobs',
    graph: 'Graph explorer',
    workspace: 'Research workspace',
    discovery: 'Hidden connections',
    curation: 'Scientific review',
    findings: 'Research findings',
    profile: 'Your profile',
    invitations: 'Join a project',
    users: 'Account administration',
    domains: 'Domain catalog',
    audit: 'Audit log',
    monitor: 'Processing jobs',
    login: 'Sign in',
    register: 'Create account',
    'verify-email': 'Verify email',
    'forgot-password': 'Reset password',
    exports: 'Feature unavailable',
  };
  if (normalized.startsWith('/project-invitations/')) return 'Project invitation';
  return titles[tail] ?? 'Page not found';
}
