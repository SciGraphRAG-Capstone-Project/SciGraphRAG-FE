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

export function graphComponents(data: GraphResult) {
  const neighbors = new Map(data.nodes.map((node) => [node.id, new Set<string>()]));
  for (const edge of data.edges) {
    if (!neighbors.has(edge.sourceId) || !neighbors.has(edge.targetId)) continue;
    neighbors.get(edge.sourceId)!.add(edge.targetId);
    neighbors.get(edge.targetId)!.add(edge.sourceId);
  }
  const visited = new Set<string>();
  const groups: { id: string; ids: Set<string>; label: string }[] = [];
  const nodesById = new Map(data.nodes.map((node) => [node.id, node]));
  for (const node of data.nodes) {
    if (visited.has(node.id)) continue;
    const ids = new Set<string>();
    const pending = [node.id];
    while (pending.length) {
      const id = pending.pop()!;
      if (visited.has(id)) continue;
      visited.add(id);
      ids.add(id);
      for (const neighbor of neighbors.get(id) ?? []) pending.push(neighbor);
    }
    const representative = [...ids]
      .map((id) => nodesById.get(id)!)
      .sort(
        (a, b) =>
          (neighbors.get(b.id)?.size ?? 0) - (neighbors.get(a.id)?.size ?? 0) ||
          a.label.localeCompare(b.label) ||
          a.id.localeCompare(b.id),
      )[0];
    groups.push({ id: [...ids].sort()[0], ids, label: representative.label });
  }
  groups.sort((a, b) => b.ids.size - a.ids.size || a.id.localeCompare(b.id));
  const byNode = new Map<string, Set<string>>();
  for (const group of groups) for (const id of group.ids) byNode.set(id, group.ids);
  return { groups, byNode, isolated: groups.filter((group) => group.ids.size === 1).length };
}

export function selectGraphGroup(data: GraphResult, ids: Set<string>): GraphResult {
  return graphWithNodes(data, ids);
}

export type GraphNodeLimit = 30 | 100 | 500 | 'all';

// Distinct neighbors rank nodes without inflating scores for repeated assertions.
function rankedNodes(data: GraphResult) {
  const connections = graphConnections(data);
  return [...data.nodes].sort(
    (a, b) =>
      (connections.get(b.id) ?? 0) - (connections.get(a.id) ?? 0) ||
      a.label.localeCompare(b.label) ||
      a.id.localeCompare(b.id),
  );
}

function graphWithNodes(data: GraphResult, ids: Set<string>): GraphResult {
  return {
    ...data,
    nodes: data.nodes.filter((node) => ids.has(node.id)),
    edges: data.edges.filter((edge) => ids.has(edge.sourceId) && ids.has(edge.targetId)),
  };
}

export function limitGraph(data: GraphResult, limit: GraphNodeLimit): GraphResult {
  if (limit === 'all' || data.nodes.length <= limit) return data;
  return graphWithNodes(
    data,
    new Set(
      rankedNodes(data)
        .slice(0, limit)
        .map((node) => node.id),
    ),
  );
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
