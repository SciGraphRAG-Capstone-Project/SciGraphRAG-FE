import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Input, Select, Space, Table, Tag } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { PageHeading } from '@/shared/components/PageHeading';
import { reviewIssues, type ReviewIssue } from '../model/demo';
import '../curation.css';

export function ReviewQueue() {
  const [search, setSearch] = useState('');
  const [corpus, setCorpus] = useState('all');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const issues = reviewIssues.filter(
    (issue) =>
      issue.title.toLowerCase().includes(search.trim().toLowerCase()) &&
      (corpus === 'all' || issue.corpus === corpus) &&
      (type === 'all' || issue.type === type) &&
      (status === 'all' || issue.status === status),
  );
  return (
    <div className="page-stack curation-page">
      <PageHeading
        title="Review queue"
        description="Inspect source evidence and keep research concepts consistent."
        actions={
          <Space wrap>
            <Tag>Project role · Curator</Tag>
            <Link to="/reviews/new">New review task</Link>
          </Space>
        }
      />
      <div className="curation-context">
        <strong>Connected literature</strong>
        <span>Build 03 · fictional review examples</span>
      </div>
      <section className="surface curation-table" aria-label="Review issues">
        <div className="table-toolbar curation-toolbar">
          <Input
            aria-label="Search review issues"
            prefix={<SearchOutlined />}
            allowClear
            placeholder="Search entities or relations"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={{ maxWidth: 320 }}
          />
          <Space wrap>
            <Select
              aria-label="Review corpus"
              value={corpus}
              onChange={setCorpus}
              style={{ width: 205 }}
              options={[
                { value: 'all', label: 'All corpora' },
                ...['Scientific question answering', 'Evaluation methods'].map((value) => ({
                  value,
                  label: value,
                })),
              ]}
            />
            <Select
              aria-label="Issue type"
              value={type}
              onChange={setType}
              style={{ width: 150 }}
              options={[
                { value: 'all', label: 'All issue types' },
                ...['Entity duplicate', 'Relation review'].map((value) => ({
                  value,
                  label: value,
                })),
              ]}
            />
            <Select
              aria-label="Review status"
              value={status}
              onChange={setStatus}
              style={{ width: 130 }}
              options={[
                { value: 'all', label: 'All statuses' },
                ...['Open', 'In review'].map((value) => ({ value, label: value })),
              ]}
            />
          </Space>
        </div>
        <Table<ReviewIssue>
          rowKey="id"
          dataSource={issues}
          pagination={false}
          scroll={{ x: 900 }}
          locale={{ emptyText: 'No review issues match these filters.' }}
          columns={[
            {
              title: 'Issue',
              dataIndex: 'title',
              width: 370,
              render: (title: string, issue) => (
                <div className="curation-issue-name">
                  <Link to={`/curation/review/${issue.id}`}>{title}</Link>
                  <span>{issue.sources.length} supporting sources · Build 03</span>
                </div>
              ),
            },
            { title: 'Type', dataIndex: 'type', width: 160 },
            { title: 'Corpus', dataIndex: 'corpus', width: 220 },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 120,
              render: (value: string) => (
                <Tag color={value === 'Open' ? 'gold' : 'blue'}>{value}</Tag>
              ),
            },
            {
              title: '',
              key: 'review',
              width: 100,
              render: (_, issue) => (
                <Link to={`/curation/review/${issue.id}`} aria-label={`Review ${issue.title}`}>
                  Review ↗
                </Link>
              ),
            },
          ]}
        />
        <div className="curation-table-note">
          {issues.length} review examples · Curator access belongs to the selected project.
        </div>
      </section>
    </div>
  );
}
