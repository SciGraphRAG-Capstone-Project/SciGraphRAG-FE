import { findPreviewPaths } from './discovery';

test('every sample path is connected, bounded, and has a source on every hop', () => {
  const paths = findPreviewPaths('aliases', 'traceability', 5, 'All');
  expect(paths).toHaveLength(1);
  expect(paths[0]).toHaveLength(5);
  const visited = new Set(['aliases']);
  for (const [index, edge] of paths[0].entries()) {
    expect(edge.source).toBe(index === 0 ? 'aliases' : paths[0][index - 1].target);
    expect(edge.paper).toBeTruthy();
    expect(visited.has(edge.target)).toBe(false);
    visited.add(edge.target);
  }
});

test('the sample does not invent paths through missing concepts, reversed edges, or incompatible filters', () => {
  expect(findPreviewPaths('aliases', 'traceability', 4, 'All')).toEqual([]);
  expect(findPreviewPaths('traceability', 'aliases', 5, 'All')).toEqual([]);
  expect(findPreviewPaths('aliases', 'unlinked', 5, 'All')).toEqual([]);
  expect(findPreviewPaths('aliases', 'traceability', 5, 'retrieves')).toEqual([]);
  expect(findPreviewPaths('rag', 'rag', 5, 'All')).toEqual([]);
  expect(findPreviewPaths('rag', 'passages', 1, 'All')).toEqual([]);
  expect(findPreviewPaths('rag', 'passages', 6, 'All')).toEqual([]);
  expect(findPreviewPaths('rag', 'passages', 2, 'retrieves')[0]).toHaveLength(1);
});
