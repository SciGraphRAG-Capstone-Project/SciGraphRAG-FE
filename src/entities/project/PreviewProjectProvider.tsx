import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { previewProjects, type PreviewProject } from './demo';
import { PreviewProjectContext } from './preview-context';
import { initialTeam, type PreviewTeam } from './team';

export function PreviewProjectProvider({ children }: { children: ReactNode }) {
  const [storedProjects, setProjects] = useState(previewProjects);
  const [teams, setTeams] = useState(() =>
    Object.fromEntries(previewProjects.map((project) => [project.id, initialTeam(project)])),
  );
  const [activeId, setActiveId] = useState('literature');
  const projects = useMemo(
    () =>
      storedProjects.map((project) => ({
        ...project,
        members: teams[project.id]?.members.length ?? project.members,
      })),
    [storedProjects, teams],
  );
  const selectProject = useCallback(
    (id: string) => {
      if (storedProjects.some((project) => project.id === id)) setActiveId(id);
    },
    [storedProjects],
  );
  const addProject = useCallback((project: PreviewProject) => {
    setProjects((current) => [...current, project]);
    setTeams((current) => ({ ...current, [project.id]: initialTeam(project) }));
    setActiveId(project.id);
  }, []);
  const updateTeam = useCallback((id: string, update: (team: PreviewTeam) => PreviewTeam) => {
    setTeams((current) => (current[id] ? { ...current, [id]: update(current[id]) } : current));
  }, []);
  const updateProject = useCallback(
    (id: string, changes: Partial<PreviewProject>) =>
      setProjects((current) =>
        current.map((project) => {
          if (project.id !== id) return project;
          const topicHistory =
            changes.profileVersion && changes.profileVersion !== project.profileVersion
              ? [
                  ...(project.topicHistory ?? []),
                  {
                    version: project.profileVersion,
                    domain: project.domain,
                    topic: project.topic,
                    scope: project.scope,
                    inclusion: project.inclusion,
                    exclusion: project.exclusion,
                    keywords: project.keywords,
                  },
                ]
              : project.topicHistory;
          return { ...project, ...changes, topicHistory };
        }),
      ),
    [],
  );
  const value = useMemo(
    () => ({
      projects,
      activeProject: projects.find((project) => project.id === activeId) ?? projects[0],
      selectProject,
      addProject,
      updateProject,
      teams,
      updateTeam,
    }),
    [projects, activeId, selectProject, addProject, updateProject, teams, updateTeam],
  );
  return <PreviewProjectContext.Provider value={value}>{children}</PreviewProjectContext.Provider>;
}
