import { graphEdges, graphNodes } from './explorer';

export interface GraphBounds {
  center?: string;
  maxDepth: number;
  maxNodes: number;
  relationTypes: string[];
  kind: string;
}

// Deterministic fixture traversal. Production queries will use the graph API.
export function boundedGraph({ center, maxDepth, maxNodes, relationTypes, kind }: GraphBounds) {
  const edges = graphEdges.filter((edge) => relationTypes.includes(edge.label));
  const reached = new Set<string>();
  const ordered: string[] = [];
  let frontier = center ? [center] : graphNodes.map((node) => node.id);
  const depth = Math.min(5, Math.max(1, Math.trunc(maxDepth)));
  for (let hop = 0; frontier.length && hop <= (center ? depth : 0); hop++) {
    const next: string[] = [];
    for (const id of frontier) {
      if (reached.has(id)) continue;
      reached.add(id);
      ordered.push(id);
      for (const edge of edges) {
        if (edge.source === id) next.push(edge.target);
        if (edge.target === id) next.push(edge.source);
      }
    }
    frontier = next;
  }
  const candidates = ordered.flatMap((id) => {
    const node = graphNodes.find((item) => item.id === id);
    return node && (kind === 'All concepts' || node.kind === kind) ? [node] : [];
  });
  const nodes = candidates.slice(0, Math.min(500, Math.max(1, Math.trunc(maxNodes))));
  const visibleIds = new Set(nodes.map((node) => node.id));
  return {
    nodes,
    edges: edges.filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)),
    truncated: candidates.length > nodes.length,
  };
}
