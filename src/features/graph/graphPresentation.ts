import type { GraphResult } from './types';

// Stable across searches, ordering, and themes; type labels accompany every swatch.
const palette = ['#6fae9b', '#8da9d6', '#c09dc9', '#d3ad6c', '#86b9c4', '#c98f8e'];
export function entityColor(type: string) {
  let hash = 0;
  for (const char of type) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}

export type RelationFilter = 'ALL' | 'ACCEPTED' | 'NEEDS_REVIEW';
export type GraphSelection = { kind: 'entities' | 'relations'; id: string };

export function graphConnections(data: GraphResult): Map<string, number> {
  const neighbors = new Map(data.nodes.map((node) => [node.id, new Set<string>()]));
  for (const edge of data.edges) {
    if (!neighbors.has(edge.sourceId) || !neighbors.has(edge.targetId)) continue;
    neighbors.get(edge.sourceId)!.add(edge.targetId);
    neighbors.get(edge.targetId)!.add(edge.sourceId);
  }
  return new Map([...neighbors].map(([id, peers]) => [id, peers.size]));
}

export function filterGraph(data: GraphResult, type: string, status: RelationFilter): GraphResult {
  const typedNodes = data.nodes.filter((node) => !type || node.nodeType === type);
  const ids = new Set(typedNodes.map((node) => node.id));
  const edges = data.edges.filter(
    (edge) =>
      ids.has(edge.sourceId) &&
      ids.has(edge.targetId) &&
      (status === 'ALL' || edge.status === status),
  );
  const connected = new Set(edges.flatMap((edge) => [edge.sourceId, edge.targetId]));
  return {
    ...data,
    nodes: typedNodes.filter((node) => status === 'ALL' || connected.has(node.id)),
    edges,
  };
}
