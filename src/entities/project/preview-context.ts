import { createContext, useContext } from 'react';
import type { PreviewProject } from './demo';
import type { PreviewTeam } from './team';

export const PreviewProjectContext = createContext<{
  projects: PreviewProject[];
  activeProject: PreviewProject;
  selectProject: (id: string) => void;
  addProject: (project: PreviewProject) => void;
  updateProject: (id: string, changes: Partial<PreviewProject>) => void;
  teams: Record<string, PreviewTeam>;
  updateTeam: (projectId: string, update: (team: PreviewTeam) => PreviewTeam) => void;
} | null>(null);

export function usePreviewProjects() {
  const context = useContext(PreviewProjectContext);
  if (!context) throw new Error('Project previews require PreviewProjectProvider');
  return context;
}
