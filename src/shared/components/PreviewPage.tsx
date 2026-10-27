import type { ReactNode } from 'react';
import { Alert } from 'antd';
import { PageHeading } from './PageHeading';

export function PreviewPage({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="page-stack preview-page">
      <PageHeading title={title} description={description} actions={actions} />
      {children}
      <p className="preview-footnote">
        Interactive design preview · Fictional sample records. Changes are temporary.
      </p>
    </div>
  );
}

export function PreviewFeedback({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      <Alert showIcon type="info" title="Preview only" description={children} />
    </div>
  );
}

export function StatGrid({ items }: { items: { label: string; value: string; note?: string }[] }) {
  return (
    <div className="stat-grid">
      {items.map((item) => (
        <div className="surface stat-card" key={item.label}>
          <span className="eyebrow">{item.label}</span>
          <strong>{item.value}</strong>
          {item.note && <span className="muted small">{item.note}</span>}
        </div>
      ))}
    </div>
  );
}
