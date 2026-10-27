import { graphEdges } from './explorer';

export type PreviewPath = typeof graphEdges;

// Traverses only the six fictional canvas concepts; this is not a research ranking method.
export function findPreviewPaths(
  source: string,
  target: string,
  maxHops: number,
  relation: string,
): PreviewPath[] {
  if (source === target || maxHops < 2 || maxHops > 5) return [];
  const paths: PreviewPath[] = [];
  function visit(node: string, path: PreviewPath, visited: Set<string>) {
    if (path.length >= maxHops) return;
    for (const edge of graphEdges.filter(
      (item) => item.source === node && (relation === 'All' || item.label === relation),
    )) {
      if (visited.has(edge.target)) continue;
      const next = [...path, edge];
      if (edge.target === target) paths.push(next);
      else visit(edge.target, next, new Set([...visited, edge.target]));
    }
  }
  visit(source, [], new Set([source]));
  return paths.sort((a, b) => a.length - b.length);
}
