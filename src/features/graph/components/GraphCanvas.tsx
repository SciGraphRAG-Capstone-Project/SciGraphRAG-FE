import { graphViewCache } from '../graphViewCache';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import cytoscape, { type Core } from 'cytoscape';
import { Button, Empty, Segmented, Select, Space, Spin, theme } from 'antd';
import { AimOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons';
import type { GraphResult } from '../types';
import { entityColor, graphConnections, type GraphSelection } from '../graphPresentation';
import { displayLabel } from '@/shared/lib/presentation';

type LabelMode = 'smart' | 'all' | 'selection';
type ViewMode = '2d' | '3d';
const GraphCanvas3D = lazy(() =>
  import('./GraphCanvas3D').then((module) => ({ default: module.GraphCanvas3D })),
);

function updateLabels(cy: Core, mode: LabelMode) {
  const zoom = cy.zoom();
  cy.nodes().style({
    'font-size': Math.max(13, 11 / zoom),
    'text-max-width': Math.max(170, 110 / zoom),
  });
  cy.edges().style('font-size', Math.max(10, 10 / zoom));
  cy.elements().removeClass('show-label');
  if (mode === 'all') cy.elements().addClass('show-label');
  if (mode === 'smart') {
    cy.nodes(zoom < 0.6 ? '[priority = 1]' : '[prominent = 1]').addClass('show-label');
    if (zoom >= 1.4) cy.nodes().addClass('show-label');
  }
}

export function GraphCanvas({
  data,
  selection,
  onSelect,
  mode,
  onModeChange,
  emptyDescription = 'No entities in this view. Try another search.',
}: {
  data: GraphResult;
  selection?: GraphSelection;
  onSelect: (kind: 'entities' | 'relations', id: string) => void;
  mode?: ViewMode;
  onModeChange?: (mode: ViewMode) => void;
  emptyDescription?: string;
}) {
  const cacheKey =
    data.buildId +
    ':' +
    data.nodes
      .map((node) => node.id)
      .sort()
      .join(',');
  const saved = graphViewCache.get(cacheKey);
  const canvas = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const previousLayout =
    data.nodes.length > 60 && saved?.layoutVersion !== 3 ? undefined : saved?.layout;
  const [layout, setLayout] = useState(
    previousLayout && previousLayout !== 'cose' ? previousLayout : 'grid',
  );
  const [labels, setLabels] = useState<LabelMode>(saved?.labels ?? 'smart');
  const [localViewMode, setLocalViewMode] = useState<ViewMode>(saved?.mode ?? '2d');
  const viewMode = mode ?? localViewMode;
  const setViewMode = onModeChange ?? setLocalViewMode;
  useEffect(() => {
    const previous = graphViewCache.get(cacheKey);
    graphViewCache.set(cacheKey, {
      ...previous,
      mode: viewMode,
      layout,
      layoutVersion: 3,
      labels,
      positions:
        previous?.layout === layout && previous.layoutVersion === 3
          ? previous.positions
          : undefined,
      zoom: previous?.layout === layout && previous.layoutVersion === 3 ? previous.zoom : undefined,
      pan: previous?.layout === layout && previous.layoutVersion === 3 ? previous.pan : undefined,
    });
  }, [cacheKey, viewMode, layout, labels]);
  const labelMode = useRef<LabelMode>('smart');
  const { colorText, colorTextSecondary, colorPrimary, colorBgContainer, colorWarning } =
    theme.useToken().token;
  useEffect(() => {
    if (viewMode !== '2d' || !canvas.current) return;
    const previous = graphViewCache.get(cacheKey);
    const restored = previous?.layout === layout ? previous.positions : undefined;
    const connections = graphConnections(data);
    const ranked = [...data.nodes].sort(
      (a, b) =>
        (connections.get(b.id) ?? 0) - (connections.get(a.id) ?? 0) ||
        a.label.localeCompare(b.label) ||
        a.id.localeCompare(b.id),
    );
    const prominent = new Set(
      ranked.slice(0, data.nodes.length <= 18 ? 18 : 10).map((node) => node.id),
    );
    const priority = new Set(ranked.slice(0, 3).map((node) => node.id));
    const cy = cytoscape({
      container: canvas.current,
      elements: [
        ...data.nodes.map((node, index) => ({
          data: {
            id: node.id,
            label: node.label,
            status: node.status,
            color: entityColor(node.nodeType),
            size: 30 + Math.min(24, Math.sqrt(connections.get(node.id) ?? 0) * 7),
            prominent: prominent.has(node.id) ? 1 : 0,
            priority: priority.has(node.id) ? 1 : 0,
          },
          position: restored?.[node.id] ?? {
            x: Math.cos((index * 2 * Math.PI) / data.nodes.length) * 150,
            y: Math.sin((index * 2 * Math.PI) / data.nodes.length) * 150,
          },
        })),
        ...data.edges.map((edge) => ({
          data: {
            id: edge.id,
            source: edge.sourceId,
            target: edge.targetId,
            label: displayLabel(edge.relationType),
            status: edge.status,
          },
          classes: !edge.active || !edge.valid ? 'ineligible' : '',
        })),
      ],
      layout: restored
        ? { name: 'preset', fit: false }
        : layout === 'circle'
          ? { name: 'circle', padding: 64, animate: false }
          : layout === 'grid'
            ? { name: 'grid', padding: 24, animate: false, spacingFactor: 1.15 }
            : { name: 'concentric', padding: 64, animate: false, minNodeSpacing: 12 },
      style: [
        {
          selector: 'node',
          style: {
            label: '',
            'background-color': 'data(color)',
            width: 'data(size)',
            height: 'data(size)',
            'border-width': 2,
            'border-color': colorBgContainer,
            color: colorText,
            'text-valign': 'bottom',
            'text-margin-y': 10,
            'font-family': 'Inter, Segoe UI, sans-serif',
            'font-size': 13,
            'text-wrap': 'ellipsis',
            'text-max-width': '170px',
            'text-background-color': colorBgContainer,
            'text-background-opacity': 0.92,
            'text-background-padding': '3px',
            'overlay-opacity': 0,
          },
        },
        {
          selector: 'edge',
          style: {
            label: '',
            'line-color': colorTextSecondary,
            'line-opacity': 0.06,
            width: 0.6,
            'target-arrow-color': colorTextSecondary,
            'target-arrow-shape': 'none',
            'arrow-scale': 0.7,
            'curve-style': 'bezier',
            'control-point-step-size': 45,
            'font-size': 10,
            color: colorTextSecondary,
            'text-rotation': 'autorotate',
            'text-margin-y': -10,
            'text-background-color': colorBgContainer,
            'text-background-opacity': 0.95,
            'text-background-padding': '3px',
            'overlay-opacity': 0,
          },
        },
        {
          selector: 'edge[status="NEEDS_REVIEW"]',
          style: {
            'line-style': 'dashed',
            'line-color': colorWarning,
            'target-arrow-color': colorWarning,
          },
        },
        {
          selector: 'node[status="NEEDS_REVIEW"]',
          style: { 'border-color': colorWarning, 'border-style': 'dashed' },
        },
        { selector: '.ineligible', style: { 'line-style': 'dotted' } },
        { selector: '.muted-element', style: { opacity: 0.12, 'text-opacity': 0.15 } },
        {
          selector: 'node.is-neighbor',
          style: { 'border-color': colorPrimary, 'border-width': 2.5 },
        },
        {
          selector: 'node.is-hover-neighbor',
          style: { 'border-color': colorPrimary, 'border-width': 2.5 },
        },
        {
          selector: 'edge.is-connected, edge.is-hover-connection',
          style: {
            width: 2.2,
            'line-color': colorPrimary,
            'target-arrow-color': colorPrimary,
            'target-arrow-shape': 'triangle',
            'line-opacity': 0.95,
            'z-index': 9,
          },
        },
        {
          selector: 'node.is-selected',
          style: {
            'border-color': colorPrimary,
            'border-width': 5,
            'font-weight': 'bold',
            'z-index': 10,
          },
        },
        {
          selector: 'edge.is-selected',
          style: {
            width: 3.5,
            'line-color': colorPrimary,
            'target-arrow-color': colorPrimary,
            'target-arrow-shape': 'triangle',
            'line-opacity': 1,
            color: colorText,
            'z-index': 10,
          },
        },
        {
          selector: '.show-label, .is-selected, .is-hovered, node.is-neighbor',
          style: { label: 'data(label)' },
        },
        {
          selector: 'node.is-hovered',
          style: { 'border-color': colorPrimary, 'border-width': 4, 'z-index': 20 },
        },
        {
          selector: 'edge.is-hovered',
          style: {
            width: 3,
            'line-opacity': 1,
            'line-color': colorPrimary,
            'target-arrow-shape': 'triangle',
          },
        },
      ],
      minZoom: 0.005,
      maxZoom: 3,
      wheelSensitivity: 0.2,
    });
    if (restored) {
      if (previous?.zoom) cy.zoom(previous.zoom);
      if (previous?.pan) cy.pan(previous.pan);
    }
    cy.on('tap', 'node,edge', (event) => {
      const item = event.target as cytoscape.SingularElementReturnValue;
      onSelect(item.isNode() ? 'entities' : 'relations', item.id());
    });
    cy.on('mouseover', 'node,edge', (event) => {
      const item = event.target as cytoscape.SingularElementReturnValue;
      item.addClass('is-hovered');
      if (item.isNode()) {
        item.connectedEdges().addClass('is-hover-connection');
        item.neighborhood().nodes().addClass('is-hover-neighbor');
      }
      if (canvas.current) canvas.current.style.cursor = 'pointer';
    });
    cy.on('mouseout', 'node,edge', () => {
      cy.elements().removeClass('is-hovered is-hover-connection is-hover-neighbor');
      if (canvas.current) canvas.current.style.cursor = '';
    });
    cy.on('zoom', () => updateLabels(cy, labelMode.current));
    updateLabels(cy, labelMode.current);
    graph.current = cy;
    let previousWidth = canvas.current.clientWidth;
    let previousHeight = canvas.current.clientHeight;
    let compactFit: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      // Keep ordinary resizes centered; reframe a shrinking phone canvas after it settles.
      const width = canvas.current?.clientWidth ?? previousWidth;
      const height = canvas.current?.clientHeight ?? previousHeight;
      const pan = cy.pan();
      cy.resize();
      cy.pan({ x: pan.x + (width - previousWidth) / 2, y: pan.y + (height - previousHeight) / 2 });
      if (width > 0 && width < 480 && width < previousWidth) {
        clearTimeout(compactFit);
        compactFit = setTimeout(() => cy.fit(undefined, 48), 150);
      }
      previousWidth = width;
      previousHeight = height;
    });
    observer.observe(canvas.current);
    return () => {
      observer.disconnect();
      clearTimeout(compactFit);
      const positions: Record<string, { x: number; y: number }> = {};
      cy.nodes().forEach((node) => {
        positions[node.id()] = { ...node.position() };
      });
      graphViewCache.set(cacheKey, {
        ...graphViewCache.get(cacheKey),
        positions,
        zoom: cy.zoom(),
        pan: { ...cy.pan() },
        layout,
      });
      cy.destroy();
      graph.current = null;
    };
  }, [
    cacheKey,
    data,
    onSelect,
    layout,
    colorText,
    colorTextSecondary,
    colorPrimary,
    colorBgContainer,
    colorWarning,
    viewMode,
  ]);

  useEffect(() => {
    const cy = graph.current;
    if (!cy) return;
    cy.elements().removeClass('is-selected muted-element is-neighbor is-connected');
    if (!selection) return;
    const item = cy.getElementById(selection.id);
    if (item.empty()) return;
    const related =
      selection.kind === 'entities' ? item.closedNeighborhood() : item.union(item.connectedNodes());
    cy.elements().difference(related).addClass('muted-element');
    related.nodes().difference(item).addClass('is-neighbor');
    if (selection.kind === 'entities') item.connectedEdges().addClass('is-connected');
    item.addClass('is-selected');
  }, [
    selection,
    data,
    layout,
    colorText,
    colorTextSecondary,
    colorPrimary,
    colorBgContainer,
    colorWarning,
  ]);

  useEffect(() => {
    labelMode.current = labels;
    if (graph.current) updateLabels(graph.current, labels);
  }, [
    labels,
    data,
    layout,
    colorText,
    colorTextSecondary,
    colorPrimary,
    colorBgContainer,
    colorWarning,
  ]);

  return (
    <section className="graph-stage" aria-label="Graph visualization">
      <div className="graph-stage-toolbar">
        <div>
          <h2>Explore connections</h2>
          <span className="small muted" aria-live="polite">
            {data.nodes.length} entities · {data.edges.length} relations in this view
          </span>
        </div>
        <Space size={10} wrap>
          {viewMode === '2d' && (
            <Select
              aria-label="Graph layout"
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'grid', label: 'Dense overview' },
                { value: 'concentric', label: 'Fast overview' },
                { value: 'circle', label: 'Circle' },
              ]}
            />
          )}
          <Segmented<ViewMode>
            aria-label="Graph view"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: '2d', label: '2D' },
              { value: '3d', label: '3D' },
            ]}
          />
          <Select
            aria-label="Graph labels"
            value={labels}
            onChange={setLabels}
            options={[
              { value: 'smart', label: 'Key labels' },
              { value: 'all', label: 'All labels' },
              { value: 'selection', label: 'Selected only' },
            ]}
          />
        </Space>
      </div>
      {viewMode === '3d' ? (
        <Suspense
          fallback={
            <div className="graph-3d-loading">
              <Spin description="Loading 3D view" />
            </div>
          }
        >
          <GraphCanvas3D
            key={cacheKey}
            data={data}
            selection={selection}
            onSelect={onSelect}
            onReturnTo2D={() => setViewMode('2d')}
            labelMode={labels === 'smart' ? 'key' : labels === 'selection' ? 'none' : 'all'}
            emptyDescription={emptyDescription}
          />
        </Suspense>
      ) : (
        <div className="graph-map">
          {!data.nodes.length && <Empty className="graph-empty" description={emptyDescription} />}
          <div
            ref={canvas}
            className="live-graph-canvas"
            role="img"
            aria-label="Project graph; use the entity and relation lists to inspect sources with a keyboard"
          />
          {data.nodes.length > 0 && (
            <p className="graph-map-hint">
              {selection
                ? 'Highlighted connections belong to your selection. Select a line to read its evidence.'
                : data.nodes.length > 60
                  ? 'Hover or select a circle to reveal its connections.'
                  : 'Select a circle to explore an entity. Select a line to inspect its evidence.'}
            </p>
          )}
          <div className="graph-viewport-tools" aria-label="Graph viewport controls">
            <Button
              aria-label="Zoom in"
              icon={<PlusOutlined />}
              onClick={() => graph.current?.zoom((graph.current.zoom() ?? 1) * 1.2)}
            />
            <Button
              aria-label="Zoom out"
              icon={<MinusOutlined />}
              onClick={() => graph.current?.zoom((graph.current.zoom() ?? 1) / 1.2)}
            />
            <Button
              aria-label="Fit graph"
              icon={<AimOutlined />}
              onClick={() => graph.current?.fit(undefined, 64)}
            >
              Fit graph
            </Button>
            {selection && (
              <Button
                aria-label="Focus selection"
                onClick={() => {
                  const cy = graph.current;
                  const item = cy?.getElementById(selection.id);
                  if (!cy || !item || item.empty()) return;
                  cy.fit(
                    selection.kind === 'entities'
                      ? item.closedNeighborhood()
                      : item.union(item.connectedNodes()),
                    80,
                  );
                  cy.zoom(Math.min(cy.zoom(), 1.8));
                }}
              >
                Focus selection
              </Button>
            )}
          </div>
        </div>
      )}
      <details className={`graph-legend${viewMode === '3d' ? ' graph-legend-3d' : ''}`}>
        <summary>How to read this graph</summary>
        <div className="graph-type-key" aria-label="Entity types">
          {[...new Set(data.nodes.map((node) => node.nodeType))].sort().map((type) => (
            <span key={type}>
              <i className="entity-swatch" style={{ background: entityColor(type) }} />
              {displayLabel(type)}
            </span>
          ))}
        </div>
        <div className="graph-key">
          <span>
            <i className="graph-line" />
            Accepted
          </span>
          <span>
            <i className="graph-line needs-review" />
            Needs review
          </span>
          <span>
            <i className="graph-line ineligible" />
            Inactive / invalid
          </span>
          <span className="muted">
            Larger nodes have more connected entities in this view. Arrows show relation direction.
            Visible connections are not automatically eligible for trusted answers.
          </span>
        </div>
      </details>
      <p className="graph-interaction-hint">
        {viewMode === '3d'
          ? 'Drag to rotate · Scroll to zoom · Right drag to pan · Select an item to inspect evidence'
          : 'Drag the background to pan · Scroll to zoom · Drag a circle to rearrange'}
      </p>
    </section>
  );
}
