import { useState } from 'react';
import { Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { GraphResult } from '../types';
import { entityColor, graphConnections, type GraphSelection } from '../graphPresentation';
import { displayLabel } from '@/shared/lib/presentation';
import { graphViewCache } from '../graphViewCache';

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
  const connections = graphConnections(data);
  const needle = readOnly ? '' : text.trim().toLocaleLowerCase();
  const nodes = data.nodes.filter((node) =>
    [node.label, ...(node.aliases ?? [])].some((label) =>
      label.toLocaleLowerCase().includes(needle),
    ),
  );
  const label = (id: string) => data.nodes.find((node) => node.id === id)?.label ?? 'Entity';
  const edges = data.edges.filter((edge) =>
    `${displayLabel(edge.relationType)} ${label(edge.sourceId)} ${label(edge.targetId)}`
      .toLocaleLowerCase()
      .includes(needle),
  );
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
              graphViewCache.set(cacheKey, {
                ...graphViewCache.get(cacheKey),
                navigatorText: event.target.value,
              });
            }}
          />
        )}
      </div>
      <div className="graph-navigator-scroll">
        <h2 aria-label="Entities">
          Entities <span>{nodes.length}</span>
        </h2>
        <ul className="graph-item-list">
          {nodes.map((node) => (
            <li key={node.id}>
              <button
                type="button"
                aria-label={node.label}
                aria-pressed={selection?.kind === 'entities' && selection.id === node.id}
                onClick={(event) => onSelect('entities', node.id, event.currentTarget)}
              >
                <i className="entity-swatch" style={{ background: entityColor(node.nodeType) }} />
                <span>
                  <strong>{node.label}</strong>
                  <small>
                    {displayLabel(node.nodeType)}
                    {node.status === 'NEEDS_REVIEW' ? ' · Needs review' : ''}
                  </small>
                </span>
                <span
                  className="graph-connection-count"
                  title={`${connections.get(node.id) ?? 0} connected entities in this view`}
                  aria-hidden="true"
                >
                  {connections.get(node.id) ?? 0}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!nodes.length && (
          <p className="small muted graph-list-empty">No matching entities in this view.</p>
        )}
        <h2 aria-label="Relations">
          Relations <span>{edges.length}</span>
        </h2>
        <ul className="graph-item-list graph-relation-list">
          {edges.map((edge) => (
            <li key={edge.id}>
              <button
                type="button"
                aria-label={displayLabel(edge.relationType)}
                aria-pressed={selection?.kind === 'relations' && selection.id === edge.id}
                onClick={(event) => onSelect('relations', edge.id, event.currentTarget)}
              >
                <span
                  className={`graph-relation-mark ${edge.status === 'NEEDS_REVIEW' ? 'needs-review' : ''}`}
                  aria-hidden="true"
                >
                  ↗
                </span>
                <span>
                  <strong>{displayLabel(edge.relationType)}</strong>
                  <small>
                    {label(edge.sourceId)} → {label(edge.targetId)}
                  </small>
                  <small>
                    {displayLabel(edge.status)} · {edge.evidenceCount} evidence{' '}
                    {edge.evidenceCount === 1 ? 'unit' : 'units'}
                    {!edge.active || !edge.valid ? ' · Inactive or invalid' : ''}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!edges.length && (
          <p className="small muted graph-list-empty">No matching relations in this view.</p>
        )}
      </div>
    </aside>
  );
}
