import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import cytoscape, { type Core, type EventObject } from 'cytoscape';
import { AimOutlined, MinusOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Input, Select, Space, Switch, Tag, theme } from 'antd';
import { PageHeading } from '@/shared/components/PageHeading';
import { demoPapers } from '@/entities/paper/demo';
import { graphEdges, graphNodes } from '../model/explorer';

export function GraphExplorer() {
  const canvas = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Core | null>(null);
  const [selected, setSelected] = useState('resolution');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All concepts');
  const [path, setPath] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const { token } = theme.useToken();
  const node = graphNodes.find((item) => item.id === selected);
  const edge = graphEdges.find((item) => item.id === selected);
  const paper = demoPapers.find((item) => item.id === (node?.paper ?? edge?.paper));

  useEffect(() => {
    if (!canvas.current) return;
    const graph = cytoscape({
      container: canvas.current,
      elements: [
        ...graphNodes.map((item) => ({ data: item, position: { x: item.x, y: item.y } })),
        ...graphEdges.map((item) => ({ data: item })),
      ],
      layout: { name: 'preset', padding: 60 },
      minZoom: 0.25,
      maxZoom: 2.5,
      // Canvas highlighting and source details share one controlled selection.
      autounselectify: true,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'background-color': token.colorPrimary,
            width: 24,
            height: 24,
            'border-width': 6,
            'border-color': token.colorPrimaryBg,
            color: token.colorText,
            'font-family': 'system-ui, sans-serif',
            'font-size': 13,
            'text-valign': 'bottom',
            'text-margin-y': 12,
            'text-wrap': 'wrap',
            'text-max-width': '130px',
          },
        },
        { selector: 'node[kind="Concept"]', style: { 'background-color': '#78968b' } },
        { selector: 'node[kind="Outcome"]', style: { 'background-color': '#b58f5a' } },
        {
          selector: 'edge',
          style: {
            label: 'data(label)',
            width: 1.5,
            'line-color': token.colorBorder,
            'target-arrow-color': token.colorBorder,
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            'font-size': 10,
            color: token.colorTextSecondary,
            'text-rotation': 'autorotate',
            'text-background-opacity': 0.95,
            'text-background-color': token.colorBgContainer,
            'text-background-padding': '4px',
          },
        },
        {
          selector: '.selected-path',
          style: {
            'line-color': token.colorPrimary,
            'target-arrow-color': token.colorPrimary,
            width: 3,
          },
        },
        {
          selector: '.is-selected',
          style: {
            'border-color': token.colorPrimaryBorder,
            'border-width': 10,
            'line-color': token.colorPrimary,
            'target-arrow-color': token.colorPrimary,
          },
        },
        { selector: '.dimmed', style: { opacity: 0.12, 'text-opacity': 0.15 } },
      ],
    });
    graph.on('tap', 'node, edge', (event: EventObject) =>
      setSelected((event.target as cytoscape.SingularElementReturnValue).id()),
    );
    graphRef.current = graph;
    const resize = new ResizeObserver(() => {
      graph.resize();
      graph.fit(undefined, 60);
    });
    resize.observe(canvas.current);
    return () => {
      resize.disconnect();
      graph.destroy();
      graphRef.current = null;
    };
  }, [
    token.colorPrimary,
    token.colorPrimaryBg,
    token.colorPrimaryBorder,
    token.colorText,
    token.colorTextSecondary,
    token.colorBorder,
    token.colorBgContainer,
  ]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.elements().removeClass('selected-path dimmed is-selected');
    if (path) graph.edges().addClass('selected-path');
    if (filter !== 'All concepts')
      graph
        .nodes()
        .filter((item) => item.data('kind') !== filter)
        .addClass('dimmed');
    graph.getElementById(selected).addClass('is-selected');
  }, [selected, filter, path, token]);

  function findConcept() {
    const match = graphNodes.find((item) =>
      `${item.label} ${item.description}`.toLowerCase().includes(search.trim().toLowerCase()),
    );
    setNotFound(!match);
    if (match) {
      setSelected(match.id);
      setFilter('All concepts');
      graphRef.current?.center(graphRef.current.getElementById(match.id));
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        title="Graph explorer"
        description="See how concepts connect. Inspect the source behind each step."
        actions={<Tag>Sample graph</Tag>}
      />
      <nav className="section-links" aria-label="Graph research tools">
        <Link to="/communities">Communities & trends</Link>
        <Link to="/discovery">Discover hidden connections</Link>
        <Link to="/exports">Export graph</Link>
        <Link to="/reviews/new">Flag for review</Link>
      </nav>
      <div className="surface table-toolbar">
        <Space wrap>
          <Input
            aria-label="Search concepts"
            value={search}
            placeholder="Find a concept…"
            prefix={<SearchOutlined />}
            onChange={(event) => {
              setSearch(event.target.value);
              setNotFound(false);
            }}
            onPressEnter={findConcept}
            style={{ width: 230 }}
          />
          <Button onClick={findConcept}>Find</Button>
          <Select
            aria-label="Concept type"
            value={filter}
            onChange={setFilter}
            options={['All concepts', 'Method', 'Concept', 'Outcome'].map((value) => ({
              value,
              label: value,
            }))}
            style={{ width: 150 }}
          />
        </Space>
        <Space>
          <Switch
            aria-label="Highlight example path"
            checked={path}
            onChange={setPath}
            size="small"
          />
          <span className="small">Example path</span>
        </Space>
      </div>
      {notFound && (
        <p className="graph-notice" role="status">
          No matching concept. Try “RAG” or “evidence”.
        </p>
      )}
      <div className="graph-layout">
        <div className="surface">
          <div className="graph-canvas-wrap">
            <div
              ref={canvas}
              className="graph-canvas"
              role="img"
              aria-label="Sample concept graph. Select an equivalent concept button below to inspect its source."
            />
            <span className="graph-hint">6 concepts · 5 source-backed connections</span>
            <div className="graph-controls">
              <Button
                aria-label="Zoom in"
                icon={<PlusOutlined />}
                onClick={() => graphRef.current?.zoom(graphRef.current.zoom() * 1.2)}
              />
              <Button
                aria-label="Zoom out"
                icon={<MinusOutlined />}
                onClick={() => graphRef.current?.zoom(graphRef.current.zoom() / 1.2)}
              />
              <Button
                aria-label="Fit graph"
                icon={<AimOutlined />}
                onClick={() => graphRef.current?.fit(undefined, 60)}
              />
            </div>
          </div>
          <div className="graph-legend">
            <span>
              <i className="legend-dot" />
              Method
            </span>
            <span>
              <i className="legend-dot" style={{ background: '#78968b' }} />
              Concept
            </span>
            <span>
              <i className="legend-dot" style={{ background: '#b58f5a' }} />
              Outcome
            </span>
            <span>Arrows show labeled relations</span>
          </div>
        </div>
        <aside className="surface graph-detail" aria-label="Graph selection details">
          <span className="eyebrow">{node ? 'CONCEPT' : 'RELATION'} DETAILS</span>
          <h2>{node?.label ?? edge?.label}</h2>
          {node ? (
            <>
              <Tag>{node.kind}</Tag>
              <p>{node.description}</p>
            </>
          ) : (
            <p>
              {graphNodes.find((item) => item.id === edge?.source)?.label} →{' '}
              {graphNodes.find((item) => item.id === edge?.target)?.label}
            </p>
          )}
          {paper && (
            <>
              <span className="eyebrow">SUPPORTING SOURCE</span>
              <h3>{paper.title}</h3>
              <span className="small muted">
                {paper.authors} · {paper.year} · Page {paper.page}
              </span>
              <blockquote>{paper.passage}</blockquote>
            </>
          )}
          <span className="eyebrow">INSPECT A CONCEPT</span>
          <div className="concept-list">
            {graphNodes.map((item) => (
              <Button
                key={item.id}
                size="small"
                type={selected === item.id ? 'primary' : 'default'}
                aria-pressed={selected === item.id}
                onClick={() => setSelected(item.id)}
              >
                {item.id === 'rag' ? 'RAG' : item.label}
              </Button>
            ))}
          </div>
          <div style={{ marginTop: 24 }}>
            <Select
              aria-label="Inspect a connection"
              placeholder="Inspect a connection"
              value={edge?.id}
              onChange={setSelected}
              options={graphEdges.map((item) => ({ value: item.id, label: item.label }))}
              style={{ width: '100%' }}
            />
          </div>
        </aside>
      </div>
      {path && (
        <div className="surface" style={{ padding: 24 }}>
          <span className="eyebrow">FOLLOWING THE EXAMPLE PATH</span>
          <h3 style={{ marginTop: 12 }}>From terminology to traceable answers</h3>
          <p className="muted small">
            Aliases → Entity resolution → RAG → Source passages → Evidence graph → Answer
            traceability
          </p>
          <Space wrap className="graph-path-sources">
            {demoPapers
              .filter((item) => item.status === 'Ready')
              .map((item) => (
                <Tag key={item.id}>
                  {item.title} · p. {item.page}
                </Tag>
              ))}
          </Space>
        </div>
      )}
    </div>
  );
}
