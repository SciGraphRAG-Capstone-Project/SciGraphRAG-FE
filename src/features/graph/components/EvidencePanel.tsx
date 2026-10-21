import { BookOutlined, CloseOutlined } from '@ant-design/icons';
import { Button, Tabs, Tag } from 'antd';
import { demoPapers } from '@/entities/paper/demo';
import { citationNumbers, type ResearchExample } from '../model/demo';

export function EvidencePanel({
  paperId,
  example,
  tab,
  onTabChange,
  onCitation,
  onClose,
}: {
  paperId: string;
  example: ResearchExample;
  tab: string;
  onTabChange: (tab: string) => void;
  onCitation: (paperId: string) => void;
  onClose: () => void;
}) {
  const paper = demoPapers.find((source) => source.id === paperId);
  if (!paper) return null;
  return (
    <section className="research-evidence" aria-label="Supporting evidence">
      <div className="evidence-title">
        <div>
          <span className="eyebrow">SOURCE INSPECTION</span>
          <h2>Supporting evidence</h2>
        </div>
        <Button
          type="text"
          icon={<CloseOutlined />}
          aria-label="Close evidence"
          onClick={onClose}
        />
      </div>
      <Tabs
        activeKey={tab}
        onChange={onTabChange}
        items={[
          {
            key: 'passage',
            label: 'Passage',
            children: (
              <div className="evidence-content">
                <Tag variant="filled">Reference [{citationNumbers[paper.id]}]</Tag>
                <h3>{paper.title}</h3>
                <p className="muted evidence-authors">
                  {paper.authors}
                  <br />
                  {paper.year} · Demo Research Collection
                </p>
                <div className="passage-location">
                  <BookOutlined /> Page {paper.page} · Supporting passage
                </div>
                <blockquote>{paper.passage}</blockquote>
                <div className="source-context-note">
                  <strong>Keep the context in view</strong>
                  <p>
                    A relevant passage is a starting point. Check whether it supports the specific
                    claim in the answer.
                  </p>
                </div>
              </div>
            ),
          },
          {
            key: 'path',
            label: 'Supporting path',
            children: (
              <div className="evidence-content">
                <p className="muted">
                  An illustrative connection to inspect, one source at a time.
                </p>
                <ol className="supporting-path">
                  {example.path.map((step, index) => (
                    <li key={step.concept}>
                      <span className="path-step-number">{index + 1}</span>
                      <strong>{step.concept}</strong>
                      <p>{step.detail}</p>
                      <button onClick={() => onCitation(step.paper)}>
                        View source [{citationNumbers[step.paper]}]{' '}
                        <span aria-hidden="true">↗</span>
                      </button>
                    </li>
                  ))}
                </ol>
                <div className="source-context-note">
                  A connected path does not establish causation. Inspect the passage supporting each
                  step.
                </div>
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
