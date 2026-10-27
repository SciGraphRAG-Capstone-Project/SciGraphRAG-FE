import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Drawer, Empty, Select, Skeleton, Space, Tabs, Tag } from 'antd';
import { demoPapers } from '@/entities/paper/demo';
import { PreviewPage, StatGrid } from '@/shared/components/PreviewPage';

const communities = [
  {
    id: 'grounding',
    name: 'Grounded answers & evidence',
    concepts: [
      'Retrieval-Augmented Generation',
      'Source passages',
      'Evidence graph',
      'Answer traceability',
    ],
    papers: ['retrieval', 'graphs'],
    summary:
      'The fictional sources connect passage retrieval with source-backed concept graphs. Their shared theme is making an explanation inspectable at the claim and connection level.',
    caution:
      'The sources illustrate traceability; they do not establish that every retrieved passage supports its associated claim.',
  },
  {
    id: 'terminology',
    name: 'Terminology across papers',
    concepts: ['Concept aliases', 'Entity resolution'],
    papers: ['aliases'],
    summary:
      'This fictional source groups contextual aliases and entity resolution. Original mentions remain attached to the passages that justify treating two names as the same concept.',
    caution: 'Similar wording alone is insufficient to justify merging concepts.',
  },
];

export function Communities() {
  const [state, setState] = useState('Ready');
  const [selected, setSelected] = useState<(typeof communities)[number]>();
  const [query, setQuery] = useState('All');
  return (
    <PreviewPage
      title="Communities & trends"
      description="Inspect related concepts and their representative source evidence."
      actions={<Tag>Build 03 · sample results</Tag>}
    >
      <div className="preview-toolbar">
        <Select
          aria-label="Community preview state"
          value={state}
          onChange={setState}
          options={['Ready', 'Loading', 'Empty', 'Error'].map((value) => ({ value, label: value }))}
        />
        <Select
          aria-label="Community topic"
          value={query}
          onChange={setQuery}
          options={['All', ...communities.map((item) => item.name)].map((value) => ({
            value,
            label: value,
          }))}
        />
        <Link to="/discovery">Explore a multi-hop connection →</Link>
      </div>
      {state === 'Loading' ? (
        <section className="surface panel" role="status">
          <Skeleton active />
          <span className="muted small">Community loading state preview</span>
        </section>
      ) : state === 'Error' ? (
        <Alert
          showIcon
          type="error"
          title="Communities could not be loaded"
          description="Your selected graph remains available."
          action={<Button onClick={() => setState('Ready')}>Try again</Button>}
        />
      ) : state === 'Empty' ? (
        <section className="surface panel">
          <Empty description="No community results for this graph yet" />
          <Link to="/builds">Inspect graph readiness</Link>
        </section>
      ) : (
        <>
          <StatGrid
            items={[
              { label: 'Communities', value: '2', note: 'Illustrative groups' },
              { label: 'Concepts', value: '6', note: 'From the sample graph' },
              { label: 'Source papers', value: '3', note: 'Fictional evidence' },
            ]}
          />
          <div className="card-grid">
            {communities
              .filter((item) => query === 'All' || item.name === query)
              .map((item) => (
                <article className="surface panel project-card" key={item.id}>
                  <div>
                    <Tag>{item.concepts.length} concepts</Tag>
                    <h2 style={{ marginTop: 16 }}>{item.name}</h2>
                    <Space wrap>
                      {item.concepts.map((concept) => (
                        <Tag key={concept}>{concept}</Tag>
                      ))}
                    </Space>
                  </div>
                  <p>{item.summary}</p>
                  <footer>
                    <span className="muted small">{item.papers.length} representative sources</span>
                    <Button onClick={() => setSelected(item)}>Inspect summary & evidence</Button>
                  </footer>
                </article>
              ))}
          </div>
          <section className="surface panel">
            <h2>Publication distribution</h2>
            <p className="muted small">
              Counts from three fictional papers. These bars illustrate the trend view and do not
              describe real research activity.
            </p>
            {[
              { year: '2024', count: 1 },
              { year: '2025', count: 2 },
            ].map((item) => (
              <div key={item.year} className="summary-line">
                <span>{item.year}</span>
                <div style={{ width: '65%', display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div
                    style={{
                      width: `${(item.count / 2) * 85}%`,
                      height: 16,
                      borderRadius: 4,
                      background: 'var(--accent)',
                    }}
                  />
                  <strong>{item.count}</strong>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
      <Drawer
        title={selected?.name ?? 'Community'}
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={600}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <Tabs
            items={[
              {
                key: 'summary',
                label: 'Summary',
                children: (
                  <>
                    <Tag>Build 03</Tag>
                    <h2 style={{ marginTop: 20 }}>Prepared example synthesis</h2>
                    <p>{selected.summary}</p>
                    <Alert
                      showIcon
                      type="warning"
                      title="Evidence limits"
                      description={selected.caution}
                    />
                    <Link style={{ display: 'inline-block', marginTop: 20 }} to="/exports">
                      Preview a community export →
                    </Link>
                  </>
                ),
              },
              {
                key: 'sources',
                label: 'Representative evidence',
                children: selected.papers.map((id) => {
                  const paper = demoPapers.find((item) => item.id === id);
                  return (
                    paper && (
                      <section key={id}>
                        <h3>{paper.title}</h3>
                        <blockquote className="source-quote">{paper.passage}</blockquote>
                        <Link to={`/papers/${id}`}>Inspect source · page {paper.page}</Link>
                        <p className="muted small">Fictional passage</p>
                      </section>
                    )
                  );
                }),
              },
            ]}
          />
        )}
      </Drawer>
    </PreviewPage>
  );
}
