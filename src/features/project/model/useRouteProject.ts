import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { usePreviewProjects } from '@/entities/project';

export function useRouteProject() {
  const { projectId } = useParams();
  const context = usePreviewProjects();
  const project = context.projects.find((item) => item.id === projectId);
  const { activeProject, selectProject } = context;
  useEffect(() => {
    if (project && activeProject.id !== project.id) selectProject(project.id);
  }, [project, activeProject.id, selectProject]);
  return { ...context, project };
}
