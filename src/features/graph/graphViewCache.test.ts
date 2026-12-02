import { afterEach, expect, it } from 'vitest';
import { session } from '@/shared/api/client/session';
import { explorationCache, graphViewCache, graph3DCache } from './graphViewCache';

afterEach(() => session.set(null));

it('keeps exploration across access-token rotation within the same session', () => {
  graphViewCache.set('build', { mode: '3d', zoom: 2 });
  session.rotate('test-rotation');
  expect(graphViewCache.get('build')).toEqual({ mode: '3d', zoom: 2 });
});

it('clears graph state when the session identity is replaced or signed out', () => {
  explorationCache.set('project', {
    input: { queryType: 'SEARCH', maxNodes: 500 },
    entityType: '',
    relationStatus: 'ALL',
  });
  graphViewCache.set('build', { mode: '3d' });
  graph3DCache.set('build', { group: 'all', labels: 'key', positions: {} });
  session.set(null);
  expect(explorationCache.size).toBe(0);
  expect(graphViewCache.size).toBe(0);
  expect(graph3DCache.size).toBe(0);
});
