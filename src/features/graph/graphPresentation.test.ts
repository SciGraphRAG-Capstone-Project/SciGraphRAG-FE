import { describe, expect, it } from 'vitest';
import { graphFixture } from '@/mocks/fixtures';
import { entityColor, filterGraph, graphConnections } from './graphPresentation';

describe('graph presentation filters', () => {
  it('keeps only endpoints of matching relations without changing scientific eligibility', () => {
    const graph = structuredClone(graphFixture);
    graph.edges[0].active = false;
    const filtered = filterGraph(graph, '', 'ACCEPTED');
    expect(filtered.edges).toEqual(graph.edges.slice(0, 2));
    expect(filtered.edges[0].active).toBe(false);
    expect(filtered.nodes.map((node) => node.id)).toEqual(
      graph.nodes.slice(0, 3).map((node) => node.id),
    );
    expect(graph.nodes).toHaveLength(4);
    expect(graph.edges).toHaveLength(3);
  });
  it('never leaves dangling edges after a type or review-status filter', () => {
    const graph = structuredClone(graphFixture);
    graph.nodes[0].nodeType = 'METHOD';
    const typed = filterGraph(graph, 'METHOD', 'ALL');
    expect(typed.nodes).toEqual([graph.nodes[0]]);
    expect(typed.edges).toEqual([]);
    const review = filterGraph(graph, '', 'NEEDS_REVIEW');
    expect(review.edges).toEqual([graph.edges[2]]);
    expect(review.nodes).toEqual(graph.nodes.slice(2));
    expect(filterGraph(graph, 'MISSING', 'ALL').nodes).toEqual([]);
    expect(filterGraph(graph, '', 'ALL')).toEqual(graph);
  });
  it('gives a type the same color across calls and view ordering', () => {
    const color = entityColor('METHOD');
    entityColor('DATASET');
    expect(entityColor('METHOD')).toBe(color);
    expect(color).toMatch(/^#[a-f0-9]{6}$/i);
  });
  it('sizes nodes by distinct visible neighbors, preserving independent assertions', () => {
    const graph = structuredClone(graphFixture);
    const before = structuredClone(graph);
    const counts = graphConnections(graph);
    expect([...counts.values()]).toEqual([1, 2, 2, 1]);
    graph.edges.push({ ...graph.edges[0], id: 'independent-assertion' });
    expect(graphConnections(graph)).toEqual(counts);
    expect(before.edges).toHaveLength(3);
    expect(graph.edges).toHaveLength(4);
  });
  it('keeps isolated entities and ignores connections outside the returned view', () => {
    const graph = structuredClone(graphFixture);
    graph.nodes = graph.nodes.slice(0, 2);
    graph.edges = graph.edges.slice(1);
    expect([...graphConnections(graph).values()]).toEqual([0, 0]);
    expect(graphConnections({ ...graph, nodes: [], edges: [] }).size).toBe(0);
  });
});
