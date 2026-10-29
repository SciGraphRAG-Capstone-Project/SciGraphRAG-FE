import { boundedGraph, type GraphBounds } from './bounded-graph';
import { graphEdges } from './explorer';

const defaults: GraphBounds = {
  maxDepth: 1,
  maxNodes: 100,
  relationTypes: graphEdges.map((edge) => edge.label),
  kind: 'All concepts',
};

test('neighborhood traversal expands in hops and limits nodes without dangling relations', () => {
  const one = boundedGraph({ ...defaults, center: 'resolution' });
  expect(one.nodes.map((node) => node.id)).toEqual(['resolution', 'aliases', 'rag']);
  const two = boundedGraph({ ...defaults, center: 'resolution', maxDepth: 2 });
  expect(two.nodes.map((node) => node.id)).toContain('passages');
  expect(two.nodes.map((node) => node.id)).not.toContain('traceability');
  const limited = boundedGraph({ ...defaults, center: 'resolution', maxDepth: 5, maxNodes: 2 });
  expect(limited.nodes).toHaveLength(2);
  expect(limited.truncated).toBe(true);
  expect(
    limited.edges.every(
      (edge) =>
        limited.nodes.some((node) => node.id === edge.source) &&
        limited.nodes.some((node) => node.id === edge.target),
    ),
  ).toBe(true);
});

test('relation types govern traversal and concept types govern the visible result', () => {
  const filtered = boundedGraph({
    ...defaults,
    center: 'resolution',
    maxDepth: 5,
    relationTypes: ['reviewed through'],
  });
  expect(filtered.nodes.map((node) => node.id)).toEqual(['resolution', 'aliases']);
  expect(filtered.edges.map((edge) => edge.id)).toEqual(['normalizes']);
  const methods = boundedGraph({ ...defaults, kind: 'Method' });
  expect(methods.nodes).toHaveLength(3);
  expect(methods.edges.map((edge) => edge.id)).toEqual(['connects']);
  expect(boundedGraph({ ...defaults, center: 'missing' }).nodes).toHaveLength(0);
});
