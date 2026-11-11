import { useEffect } from 'react';
import { Outlet, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'antd';
import { ApiError } from '@/shared/api/client';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { can } from '@/entities/project/types';
import { projectApi, projectKeys } from '../api';
import { ProjectContext } from '@/entities/project';
import { displayLabel } from '@/shared/lib/presentation';
export function ProjectBoundary() {
  const { projectId = '' } = useParams();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: () => projectApi.get(projectId),
    retry: false,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  useEffect(() => {
    if (query.error instanceof ApiError && [401, 403, 404].includes(query.error.status))
      client.removeQueries({
        predicate: (q) =>
          q.queryKey[0] === 'project' && q.queryKey[1] === projectId && q.queryKey.length > 2,
      });
  }, [query.error, client, projectId]);
  return (
    <RemoteState
      pending={query.isPending}
      error={query.error}
      retry={() => {
        void query.refetch();
      }}
    >
      {query.data &&
        (can(query.data, 'PROJECT_VIEW') ? (
          <ProjectContext.Provider value={query.data}>
            <div key={projectId} className="page-stack">
              {query.data.status !== 'ACTIVE' && (
                <Alert
                  showIcon
                  type="info"
                  title={`${displayLabel(query.data.status)} project`}
                  description={
                    query.data.status === 'DRAFT'
                      ? 'Choose an active research domain, then ask the Project Owner to activate the Project.'
                      : 'Research changes are unavailable in this lifecycle state.'
                  }
                />
              )}
              <Outlet />
            </div>
          </ProjectContext.Provider>
        ) : (
          <Unavailable
            title="Project access unavailable"
            detail="An active membership with Project access is required."
          />
        ))}
    </RemoteState>
  );
}
