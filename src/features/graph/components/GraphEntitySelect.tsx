import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Select, Spin } from 'antd';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { ResearchState } from './ResearchState';
import { graphApi, graphKeys } from '../api';
import type { GraphNode, GraphResult } from '../types';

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
      !disabled &&
      Boolean(searchText) &&
      searchText === debouncedText,
  });
  const searching = Boolean(searchText) && (searchText !== debouncedText || query.isFetching);
  const error = searchText && !searching ? query.error : undefined;
  const result = searchText ? query.data : initial;
  const nodes = searching || error ? [] : (result?.nodes ?? []);
  const current =
    nodes.find((node) => node.id === value) ??
    (selected?.id === value ? selected : initial?.nodes.find((node) => node.id === value));
  return (
    <>
      <Select
        {...props}
        labelInValue
        value={value ? { value, label: current?.label ?? value } : undefined}
        disabled={disabled}
        showSearch
        allowClear
        searchValue={text}
        filterOption={false}
        loading={searching}
        aria-busy={searching}
        placeholder="Search entities by name"
        options={nodes.map((node) => ({ value: node.id, label: node.label }))}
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
          ) : !searchText && !initial ? (
            'Type an entity name to search'
          ) : (
            'No matching entities'
          )
        }
      />
      <ResearchState
        error={error}
        retry={() => {
          void query.refetch();
        }}
      />
      {!searching && !error && result?.truncated && (
        <p className="muted small" role="status">
          Showing a limited set of entities. Type a more specific name to find others.
        </p>
      )}
    </>
  );
}
