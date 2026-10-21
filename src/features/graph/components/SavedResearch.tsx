import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightOutlined, BookOutlined, SearchOutlined, StarOutlined } from '@ant-design/icons';
import { Empty, Input, Tag } from 'antd';
import { PageHeading } from '@/shared/components/PageHeading';
import { researchExamples } from '../model/demo';
import '../research.css';

export function SavedResearch() {
  const [search, setSearch] = useState('');
  const items = researchExamples.filter((item) =>
    `${item.question} ${item.kind}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="page-stack">
      <PageHeading
        title="Saved research"
        description="Return to the questions worth another look."
      />
      <section className="surface saved-research">
        <div className="saved-research-bar">
          <div>
            <StarOutlined />
            <strong>Your reading list</strong>
            <span className="muted">{items.length} prepared examples</span>
          </div>
          <Input
            aria-label="Search saved research"
            prefix={<SearchOutlined />}
            placeholder="Search questions…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={{ width: 280 }}
          />
        </div>
        {items.map((item) => (
          <article className="saved-research-item" key={item.id}>
            <div className="saved-item-icon">
              <BookOutlined />
            </div>
            <div className="saved-item-copy">
              <div className="saved-item-meta">
                <Tag variant="filled">{item.kind}</Tag>
                <span className="muted">{item.date}</span>
              </div>
              <h2>
                <Link to={`/workspace?question=${item.id}`}>{item.question}</Link>
              </h2>
              <p className="muted">
                Scientific question answering ·{' '}
                {new Set(item.sections.map((section) => section.paper)).size} supporting papers
              </p>
            </div>
            <Link
              className="saved-open-link"
              to={`/workspace?question=${item.id}`}
              aria-label={`Open saved question: ${item.question}`}
            >
              Open <ArrowRightOutlined />
            </Link>
          </article>
        ))}
        {!items.length && <Empty description="No saved questions match your search" />}
      </section>
      <p className="saved-research-note muted">
        Prepared examples show how a saved collection will look. Changes in the workspace stay in
        the current view.
      </p>
    </div>
  );
}
