export function routeTitle(pathname: string): string {
  if (/^\/curation\/review\/[^/]+\/?$/.test(pathname)) return 'Review detail';
  if (/^\/projects\/[^/]+\/members\/?$/.test(pathname)) return 'Members & permissions';
  if (/^\/projects\/[^/]+\/?$/.test(pathname)) return 'Project overview';
  if (/^\/papers\/[^/]+\/?$/.test(pathname)) return 'Paper details';
  if (/^\/builds\/[^/]+\/?$/.test(pathname)) return 'Build details';
  const titles: Record<string, string> = {
    '/workspace': 'Research workspace',
    '/papers': 'Paper library',
    '/graph': 'Graph explorer',
    '/saved': 'Saved research',
    '/curation': 'Review queue',
    '/admin/users': 'User management',
    '/admin/monitor': 'System monitor',
    '/admin/settings': 'Settings',
    '/login': 'Sign in',
    '/register': 'Create account',
    '/verify-email': 'Email verification',
    '/profile': 'Your profile',
    '/projects': 'Research projects',
    '/invitations': 'Your invitations',
    '/corpora': 'Paper collections',
    '/builds': 'Graph builds',
    '/jobs': 'Project jobs',
    '/communities': 'Communities & trends',
    '/discovery': 'Discover hidden connections',
    '/exports': 'Graph exports',
    '/reviews/new': 'Flag research for review',
    '/billing/plans': 'Plans',
    '/billing/checkout': 'Checkout preview',
    '/billing/subscription': 'Your subscription',
    '/billing/credits': 'AI credits & usage',
    '/billing/payments': 'Payment history',
    '/admin/plans': 'Plan administration',
    '/admin/subscriptions': 'Subscription administration',
    '/admin/payments': 'Payment administration',
    '/admin/credits': 'Credit adjustments',
    '/admin/reconciliation': 'Reconciliation workspace',
    '/access-denied': 'Access needed',
  };
  return titles[pathname.replace(/\/$/, '')] ?? 'Page not found';
}
