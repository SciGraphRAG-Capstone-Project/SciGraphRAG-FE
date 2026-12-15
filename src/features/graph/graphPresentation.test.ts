import { describe, expect, it } from 'vitest';
import { graphFixture } from '@/mocks/fixtures';
import {
  entityColor,
  filterGraph,
  graphComponents,
  graphConnections,
  limitGraph,
  selectGraphGroup,
} from './graphPresentation';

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
  it('identifies connected groups and keeps every relation inside a selected group', () => {
    const graph = structuredClone(graphFixture);
    graph.edges = graph.edges.slice(0, 1);
    const components = graphComponents(graph);
    expect(components.groups.map((group) => group.ids.size)).toEqual([2, 1, 1]);
    const selected = selectGraphGroup(graph, components.groups[0].ids);
    expect(selected.nodes).toHaveLength(2);
    expect(selected.edges).toEqual(graph.edges);
    expect(components.byNode.get(graph.nodes[0].id)).toBe(components.byNode.get(graph.nodes[1].id));
  });
  it('keeps the most connected nodes and only their internal relations', () => {
    const graph = structuredClone(graphFixture);
    graph.nodes = Array.from({ length: 102 }, (_, index) => ({
      ...graph.nodes[0],
      id: `node-${String(index).padStart(3, '0')}`,
      label: `Node ${index}`,
    }));
    graph.edges = [
      { ...graph.edges[0], id: 'a', sourceId: 'node-100', targetId: 'node-101' },
      { ...graph.edges[0], id: 'b', sourceId: 'node-100', targetId: 'node-000' },
      { ...graph.edges[0], id: 'c', sourceId: 'node-100', targetId: 'node-000' },
    ];
    const top = limitGraph(graph, 100);
    expect(top.nodes).toHaveLength(100);
    expect(top.nodes.map((node) => node.id)).toContain('node-100');
    expect(top.nodes.map((node) => node.id)).toContain('node-101');
    expect(top.edges).toEqual(graph.edges);
    expect(
      limitGraph({ ...graph, nodes: [...graph.nodes].reverse() }, 100)
        .nodes.map((node) => node.id)
        .sort(),
    ).toEqual(top.nodes.map((node) => node.id).sort());
    expect(limitGraph(graph, 500)).toBe(graph);
    expect(limitGraph(graph, 'all')).toBe(graph);
    expect(limitGraph(graph, 30).nodes).toHaveLength(30);
  });
});
