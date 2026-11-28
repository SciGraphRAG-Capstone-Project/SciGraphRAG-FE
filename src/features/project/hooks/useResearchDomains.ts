import { useQuery } from '@tanstack/react-query';
import { projectApi } from '../api';

export function useResearchDomains() {
  return useQuery({
    queryKey: ['domains'],
    queryFn: projectApi.domains,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
