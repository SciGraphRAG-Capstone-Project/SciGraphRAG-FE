import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Select, Spin } from 'antd';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { ResearchState } from './ResearchState';
import { graphApi, graphKeys } from '../api';
import type { GraphNode, GraphResult } from '../types';
import { useActiveGraph } from '../hooks/useActiveGraph';
import { ApiError } from '@/shared/api/client';
import { displayLabel } from '@/shared/lib/presentation';

interface GraphEntitySelectProps {
  id?: string;
  value?: string;
  onChange?: (value: string | undefined) => void;
  disabled?: boolean;
  initial?: GraphResult;
  onEntitySelect?: (entity: GraphNode) => void;
}

export function GraphEntitySelect({
  value,
  onChange,
  disabled,
  initial,
  onEntitySelect,
  ...props
}: GraphEntitySelectProps) {
  const project = useProject();
  const client = useQueryClient();
  const canView = can(project, 'GRAPH_VIEW');
  const active = useActiveGraph(!disabled);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const searchText = text.trim();
  const [debouncedText, setDebouncedText] = useState('');
  const [selected, setSelected] = useState<GraphNode>();
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedText(searchText), 250);
    return () => clearTimeout(timer);
  }, [searchText]);
  const input = { queryType: 'SEARCH' as const, text: debouncedText, maxNodes: 100 };
  const query = useQuery({
    queryKey: graphKeys.query(project.id, input),
    queryFn: ({ signal }) => graphApi.query(project.id, input, signal),
    enabled:
      can(project, 'GRAPH_VIEW') &&
      Boolean(active.data) &&
      !disabled &&
      Boolean(searchText) &&
      searchText === debouncedText,
  });
  // Suggestions come only from successful, non-invalidated reads of this active graph.
  const known = new Map<string, GraphNode>();
  if (active.data && canView && !disabled) {
    const cached = client
      .getQueryCache()
      .findAll({ queryKey: ['project', project.id, 'graph'] })
      .filter((entry) => !entry.state.isInvalidated && entry.state.status === 'success')
      .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
    for (const result of [
      initial,
      ...cached.map((entry) => entry.state.data as GraphResult | undefined),
    ]) {
      if (result?.buildId !== active.data.id || !Array.isArray(result.nodes)) continue;
      for (const node of result.nodes) {
        if (node.buildId === active.data.id && !known.has(node.id) && known.size < 100)
          known.set(node.id, node);
      }
    }
  }
  const searching =
    active.isPending || (Boolean(searchText) && (searchText !== debouncedText || query.isFetching));
  const error =
    active.error ??
    (active.isSuccess && !active.data
      ? new ApiError('ACTIVE_BUILD_NOT_FOUND', 404)
      : searchText && !searching
        ? query.error
        : undefined);
  const result = searchText ? query.data : undefined;
  const nodes =
    !canView || disabled || searching || error
      ? []
      : searchText
        ? result && result.buildId === active.data?.id
          ? result.nodes
          : []
        : [...known.values()];
  const current =
    nodes.find((node) => node.id === value) ??
    (selected && selected.id === value && selected.buildId === active.data?.id
      ? selected
      : known.get(value ?? ''));
  return (
    <>
      <Select
        {...props}
        labelInValue
        value={value ? { value, label: current?.label ?? value } : undefined}
        disabled={canView ? disabled : true}
        open={open && canView && !disabled}
        onOpenChange={setOpen}
        showSearch
        allowClear
        searchValue={text}
        filterOption={false}
        loading={searching}
        aria-busy={searching}
        placeholder="Choose an entity or search by name"
        options={nodes.map((node) => ({
          value: node.id,
          label: node.label,
          'aria-label': node.label,
          'aria-description': displayLabel(node.nodeType),
          title: `${node.label} · ${displayLabel(node.nodeType)}`,
        }))}
        optionRender={(option) => (
          <span>
            {option.data.label}{' '}
            <span className="muted small" aria-hidden="true">
              {displayLabel(nodes.find((node) => node.id === option.value)?.nodeType ?? '')}
            </span>
          </span>
        )}
        onSearch={(next) => setText(next.slice(0, 2000))}
        onChange={(next: { value: string; label?: string } | undefined) => {
          const entity = nodes.find((node) => node.id === next?.value);
          setSelected(entity);
          if (entity) onEntitySelect?.(entity);
          onChange?.(next?.value);
          setText('');
        }}
        notFoundContent={
          searching ? (
            <span role="status">
              <Spin size="small" /> Searching entities…
            </span>
          ) : error ? (
            'Entity search unavailable'
          ) : !searchText ? (
            'No entities loaded yet. Search by name or explore the graph first.'
          ) : (
            'No matching entities'
          )
        }
      />
      <ResearchState
        error={error}
        retry={() => {
          if (active.error || !active.data) void active.refetch();
          else if (searchText) void query.refetch();
        }}
      />
      {!searching && !error && (result?.truncated || (!searchText && known.size === 100)) && (
        <p className="muted small" role="status">
          Showing a limited set of entities. Type a more specific name to find others.
        </p>
      )}
    </>
  );
}
