import { useQuery } from '@tanstack/react-query';
import { useProject } from '@/entities/project';
import { can } from '@/entities/project/types';
import { jobApi, jobKeys } from '@/features/job';

export function useActiveGraph(enabled = true) {
  const project = useProject();
  return useQuery({
    queryKey: jobKeys.active(project.id),
    queryFn: () => jobApi.active(project.id),
    enabled: enabled && project.status === 'ACTIVE' && can(project, 'GRAPH_VIEW'),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
