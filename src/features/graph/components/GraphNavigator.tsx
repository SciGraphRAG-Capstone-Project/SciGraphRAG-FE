import { useMemo, useRef, useState } from 'react';
import { Input } from 'antd';
import { useCallback } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { observeElementRect, useVirtualizer } from '@tanstack/react-virtual';
import type { GraphEdge, GraphNode, GraphResult } from '../types';
import { entityColor, graphConnections, type GraphSelection } from '../graphPresentation';
import { displayLabel } from '@/shared/lib/presentation';
import { graphViewCache } from '../graphViewCache';

type NavigatorRow =
  | { kind: 'entities-heading' }
  | { kind: 'relations-heading' }
  | { kind: 'node'; node: GraphNode }
  | { kind: 'edge'; edge: GraphEdge }
  | { kind: 'empty-nodes' }
  | { kind: 'empty-edges' };

export function GraphNavigator({
  data,
  selection,
  onSelect,
  readOnly = false,
}: {
  data: GraphResult;
  selection?: GraphSelection;
  onSelect: (kind: GraphSelection['kind'], id: string, trigger: HTMLElement) => void;
  readOnly?: boolean;
}) {
  const cacheKey =
    data.buildId +
    ':' +
    data.nodes
      .map((node) => node.id)
      .sort()
      .join(',');
  const [text, setText] = useState(graphViewCache.get(cacheKey)?.navigatorText ?? '');
  const scrollRef = useRef<HTMLDivElement>(null);
  const connections = useMemo(() => graphConnections(data), [data]);
  const labels = useMemo(
    () => new Map(data.nodes.map((node) => [node.id, node.label])),
    [data.nodes],
  );
  const label = useCallback((id: string) => labels.get(id) ?? 'Entity', [labels]);
  const needle = readOnly ? '' : text.trim().toLocaleLowerCase();
  const nodes = useMemo(
    () =>
      data.nodes.filter((node) =>
        [node.label, ...(node.aliases ?? [])].some((value) =>
          value.toLocaleLowerCase().includes(needle),
        ),
      ),
    [data.nodes, needle],
  );
  const edges = useMemo(
    () =>
      data.edges.filter((edge) =>
        `${displayLabel(edge.relationType)} ${label(edge.sourceId)} ${label(edge.targetId)}`
          .toLocaleLowerCase()
          .includes(needle),
      ),
    [data.edges, label, needle],
  );
  const rows = useMemo<NavigatorRow[]>(
    () => [
      { kind: 'entities-heading' },
      ...(nodes.length
        ? nodes.map((node) => ({ kind: 'node' as const, node }))
        : [{ kind: 'empty-nodes' as const }]),
      { kind: 'relations-heading' },
      ...(edges.length
        ? edges.map((edge) => ({ kind: 'edge' as const, edge }))
        : [{ kind: 'empty-edges' as const }]),
    ],
    [nodes, edges],
  );
  const rowEstimate = (index: number) =>
    rows[index].kind === 'edge' ? 96 : rows[index].kind === 'node' ? 68 : 42;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: rowEstimate,
    measureElement: (element) =>
      element.getBoundingClientRect().height ||
      rowEstimate(Number(element.getAttribute('data-index'))),
    initialRect: { width: 240, height: 680 },
    observeElementRect: (instance, onChange) =>
      observeElementRect(instance, (rect) =>
        onChange({ width: rect.width || 240, height: rect.height || 680 }),
      ),
    overscan: 8,
  });

  return (
    <aside className="graph-navigator" aria-label="Graph items">
      <div className="graph-navigator-header">
        <span className="eyebrow">IN THIS VIEW</span>
        {!readOnly && (
          <Input
            aria-label="Filter graph items"
            placeholder="Filter this view"
            prefix={<SearchOutlined />}
            value={text}
            allowClear
            onChange={(event) => {
              setText(event.target.value);
              virtualizer.scrollToOffset(0);
              graphViewCache.set(cacheKey, {
                ...graphViewCache.get(cacheKey),
                navigatorText: event.target.value,
              });
            }}
          />
        )}
      </div>
      <div ref={scrollRef} className="graph-navigator-scroll">
        <div
          className="graph-item-list"
          role="list"
          style={{ position: 'relative', height: virtualizer.getTotalSize() }}
        >
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index];
            return (
              <div
                key={item.key}
                role="listitem"
                data-index={item.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${item.start}px)`,
                }}
              >
                {row.kind === 'entities-heading' && (
                  <h2 aria-label="Entities">
                    Entities <span>{nodes.length}</span>
                  </h2>
                )}
                {row.kind === 'relations-heading' && (
                  <h2 aria-label="Relations">
                    Relations <span>{edges.length}</span>
                  </h2>
                )}
                {row.kind === 'empty-nodes' && (
                  <p className="small muted graph-list-empty">No matching entities in this view.</p>
                )}
                {row.kind === 'empty-edges' && (
                  <p className="small muted graph-list-empty">
                    No matching relations in this view.
                  </p>
                )}
                {row.kind === 'node' && (
                  <button
                    type="button"
                    aria-label={row.node.label}
                    aria-pressed={selection?.kind === 'entities' && selection.id === row.node.id}
                    onClick={(event) => onSelect('entities', row.node.id, event.currentTarget)}
                  >
                    <i
                      className="entity-swatch"
                      style={{ background: entityColor(row.node.nodeType) }}
                    />
                    <span>
                      <strong>{row.node.label}</strong>
                      <small>
                        {displayLabel(row.node.nodeType)}
                        {row.node.status === 'NEEDS_REVIEW' ? ' · Needs review' : ''}
                      </small>
                    </span>
                    <span
                      className="graph-connection-count"
                      title={`${connections.get(row.node.id) ?? 0} connected entities in this view`}
                      aria-hidden="true"
                    >
                      {connections.get(row.node.id) ?? 0}
                    </span>
                  </button>
                )}
                {row.kind === 'edge' && (
                  <button
                    type="button"
                    aria-label={displayLabel(row.edge.relationType)}
                    aria-pressed={selection?.kind === 'relations' && selection.id === row.edge.id}
                    onClick={(event) => onSelect('relations', row.edge.id, event.currentTarget)}
                  >
                    <span
                      className={`graph-relation-mark ${row.edge.status === 'NEEDS_REVIEW' ? 'needs-review' : ''}`}
                      aria-hidden="true"
                    >
                      ↗
                    </span>
                    <span>
                      <strong>{displayLabel(row.edge.relationType)}</strong>
                      <small>
                        {label(row.edge.sourceId)} → {label(row.edge.targetId)}
                      </small>
                      <small>
                        {displayLabel(row.edge.status)} · {row.edge.evidenceCount} evidence{' '}
                        {row.edge.evidenceCount === 1 ? 'unit' : 'units'}
                        {!row.edge.active || !row.edge.valid ? ' · Inactive or invalid' : ''}
                      </small>
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
