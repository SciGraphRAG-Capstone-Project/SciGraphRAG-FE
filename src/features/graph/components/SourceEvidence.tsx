import { Link } from 'react-router-dom';
import { useProject } from '@/entities/project';
import type { EvidenceUnit } from '../types';
import { FileTextOutlined, ArrowRightOutlined } from '@ant-design/icons';
export function SourceEvidence({ items }: { items: EvidenceUnit[] }) {
  const project = useProject();
  return (
    <div>
      {items.map((item) => (
        <article key={item.id} className="evidence-quote">
          <blockquote>{item.text}</blockquote>
          <Link className="source-link" to={`/projects/${project.id}/papers/${item.paperId}`}>
            <FileTextOutlined /> Open source paper <ArrowRightOutlined />
          </Link>
          <p className="muted small">
            {item.sourceLocation.page ? `Page ${item.sourceLocation.page}` : ''}
            {item.sourceLocation.section ? ` · ${item.sourceLocation.section}` : ''}
            {item.sourceLocation.startOffset !== undefined
              ? ` · Offsets ${item.sourceLocation.startOffset}–${item.sourceLocation.endOffset ?? '?'}`
              : ''}
          </p>
        </article>
      ))}
    </div>
  );
}
