import { Link } from 'react-router-dom';
import { Button, Tag } from 'antd';
import { useProject } from '@/entities/project';
import type { EvidenceUnit } from '../types';
import { FileSearchOutlined, FileTextOutlined, ArrowRightOutlined } from '@ant-design/icons';

export function SourceEvidence({
  items,
  paperFocus = false,
  onPaperPreview,
}: {
  items: EvidenceUnit[];
  paperFocus?: boolean;
  onPaperPreview?: (item: EvidenceUnit) => void;
}) {
  const project = useProject();
  return (
    <div className={paperFocus ? 'hop-evidence-list' : undefined}>
      {items.map((item) => (
        <article key={item.id} className="evidence-quote">
          {item.paperTitle && (
            <div className="evidence-paper-title">
              <FileTextOutlined /> {item.paperTitle}
            </div>
          )}
          {paperFocus && (
            <div className="evidence-location">
              {item.sourceLocation.page !== undefined && <Tag>Page {item.sourceLocation.page}</Tag>}
              {item.sourceLocation.section && <Tag>{item.sourceLocation.section}</Tag>}
              {item.sourceLocation.paragraph !== undefined && (
                <Tag>Paragraph {item.sourceLocation.paragraph}</Tag>
              )}
            </div>
          )}
          <div className="evidence-text-label">Original evidence text</div>
          <blockquote>{item.text}</blockquote>
          {paperFocus ? (
            <Button
              aria-label="View evidence in paper"
              icon={<FileSearchOutlined />}
              onClick={() => onPaperPreview?.(item)}
            >
              View evidence in paper
            </Button>
          ) : (
            <>
              <Link className="source-link" to={`/projects/${project.id}/papers/${item.paperId}`}>
                <FileTextOutlined /> Open source paper <ArrowRightOutlined />
              </Link>
              <p className="muted small">
                {item.sourceLocation.page ? `Page ${item.sourceLocation.page}` : ''}
                {item.sourceLocation.section ? ` · ${item.sourceLocation.section}` : ''}
              </p>
            </>
          )}
        </article>
      ))}
    </div>
  );
}
