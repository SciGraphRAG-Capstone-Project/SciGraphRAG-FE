import type { PreviewProject } from './demo';
import type { PreviewOverrides } from './permissions';

export interface PreviewMember {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Researcher' | 'Curator';
}

export interface PreviewTeam {
  members: PreviewMember[];
  invitations: {
    email: string;
    role: string;
    status: 'Pending' | 'Withdrawn';
    permissionOverrides?: PreviewOverrides;
  }[];
  overrides: Record<string, PreviewOverrides>;
}

export function initialTeam(project: PreviewProject): PreviewTeam {
  const self: PreviewMember = {
    id: 'mira',
    name: 'Mira Chen',
    email: 'mira.chen@gmail.com',
    role: project.role,
  };
  if (project.id === 'literature')
    return {
      members: [
        self,
        { id: 'alex', name: 'Alex Patel', email: 'alex.patel@gmail.com', role: 'Researcher' },
        { id: 'linh', name: 'Linh Nguyen', email: 'linh.nguyen@gmail.com', role: 'Curator' },
      ],
      invitations: [{ email: 'sam.park@gmail.com', role: 'Researcher', status: 'Pending' }],
      overrides: {},
    };
  return {
    members:
      project.id === 'evaluation'
        ? [{ id: 'sam', name: 'Sam Park', email: 'sam.park@gmail.com', role: 'Owner' }, self]
        : [self],
    invitations: [],
    overrides: {},
  };
}
