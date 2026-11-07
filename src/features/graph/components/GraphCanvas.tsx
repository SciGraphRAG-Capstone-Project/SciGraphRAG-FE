import { useEffect, useRef } from 'react';
import cytoscape, { type Core } from 'cytoscape';
import { Button, Space, theme } from 'antd';
import type { GraphResult } from '../types';
export function GraphCanvas({
  data,
  onSelect,
}: {
  data: GraphResult;
  onSelect: (kind: 'entities' | 'relations', id: string) => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const { colorTextSecondary, colorPrimary, colorBgContainer, colorWarning } =
    theme.useToken().token;
  useEffect(() => {
    if (!canvas.current) return;
    const cy = cytoscape({
      container: canvas.current,
      elements: [
        ...data.nodes.map((node) => ({
          data: { id: node.id, label: node.label, status: node.status },
        })),
        ...data.edges.map((edge) => ({
          data: {
            id: edge.id,
            source: edge.sourceId,
            target: edge.targetId,
            label: edge.relationType,
            status: edge.status,
          },
        })),
      ],
      layout: { name: 'circle', padding: 50 },
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'background-color': colorPrimary,
            color: colorTextSecondary,
            'text-valign': 'bottom',
            'text-margin-y': 10,
            'font-size': 14,
            'text-wrap': 'wrap',
            'text-max-width': '120px',
          },
        },
        {
          selector: 'edge',
          style: {
            label: 'data(label)',
            'line-color': colorPrimary,
            width: 2,
            'target-arrow-color': colorPrimary,
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            'font-size': 12,
            color: colorTextSecondary,
            'text-background-color': colorBgContainer,
            'text-background-opacity': 0.9,
          },
        },
        {
          selector: '[status="NEEDS_REVIEW"]',
          style: {
            'line-style': 'dashed',
            'line-color': colorWarning,
            'background-color': colorWarning,
            'target-arrow-color': colorWarning,
          },
        },
      ],
      minZoom: 0.2,
      maxZoom: 3,
    });
    cy.on('tap', 'node,edge', (event) => {
      const item = event.target as cytoscape.SingularElementReturnValue;
      onSelect(item.isNode() ? 'entities' : 'relations', item.id());
    });
    graph.current = cy;
    const observer = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 50);
    });
    observer.observe(canvas.current);
    return () => {
      observer.disconnect();
      cy.destroy();
      graph.current = null;
    };
  }, [data, onSelect, colorTextSecondary, colorPrimary, colorBgContainer, colorWarning]);
  return (
    <section className="surface panel">
      <Space wrap>
        <Button
          aria-label="Zoom in"
          onClick={() => graph.current?.zoom((graph.current?.zoom() ?? 1) * 1.2)}
        >
          +
        </Button>
        <Button
          aria-label="Zoom out"
          onClick={() => graph.current?.zoom((graph.current?.zoom() ?? 1) / 1.2)}
        >
          −
        </Button>
        <Button onClick={() => graph.current?.fit(undefined, 50)}>Fit graph</Button>
      </Space>
      <div
        ref={canvas}
        className="live-graph-canvas"
        role="img"
        aria-label="Project graph; use the entity and relation lists to inspect sources with a keyboard"
      />
      <p className="muted small">
        Solid: accepted · Dashed amber: needs review. Visible content is not automatically eligible
        for trusted retrieval.
      </p>
    </section>
  );
}
