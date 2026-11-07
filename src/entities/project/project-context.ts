import { createContext, useContext } from 'react';
import type { Project } from './types';
export const ProjectContext = createContext<Project | null>(null);
export function useProject() {
  const project = useContext(ProjectContext);
  if (!project) throw new Error('Project context is required');
  return project;
}
