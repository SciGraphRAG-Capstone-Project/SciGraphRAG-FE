import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Spin, Tag } from 'antd';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { paperApi } from '@/features/paper/api';
import { DocumentPreviewModal } from '@/shared/components/DocumentPreviewModal';
import type { EvidenceUnit } from '../types';

export interface EvidencePaperPreviewValue {
  evidence: EvidenceUnit;
  fromEntity: string;
  relation: string;
  toEntity: string;
  hopNumber: number;
}

export function EvidencePaperPreview({
  value,
  onClose,
}: {
  value?: EvidencePaperPreviewValue;
  onClose: () => void;
}) {
  const project = useProject();
  const [url, setUrl] = useState<string>();
  const allowed = can(project, 'PAPER_CONTENT_VIEW');
  const content = useQuery({
    queryKey: ['project', project.id, 'paper', value?.evidence.paperId, 'evidence-preview'],
    queryFn: () => paperApi.content(project.id, value!.evidence.paperId, false),
    enabled: Boolean(value && allowed),
    gcTime: 0,
    retry: false,
  });

  useEffect(() => {
    if (!value || !content.data) return;
    const next = URL.createObjectURL(content.data);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(undefined);
    };
  }, [content.data, value]);

  const location = value?.evidence.sourceLocation;
  const page = location?.page;
  return (
    <DocumentPreviewModal
      open={Boolean(value)}
      onClose={onClose}
      title={`Authorized source preview${page !== undefined ? ` · Page ${page}` : ''}`}
    >
      {value && (
        <div className="evidence-preview-context">
          <div className="evidence-preview-hop">
            <strong>Hop {value.hopNumber}</strong>
            <span>{value.fromEntity}</span>
            <Tag>{value.relation}</Tag>
            <span>{value.toEntity}</span>
          </div>
          <div className="evidence-location">
            {page !== undefined && <Tag>Page {page}</Tag>}
            {location?.section && <Tag>{location.section}</Tag>}
            {location?.paragraph !== undefined && <Tag>Paragraph {location.paragraph}</Tag>}
          </div>
        </div>
      )}
      {!allowed ? (
        <Alert
          type="info"
          title="Full-text preview is unavailable"
          description="Your current Project permission does not allow paper content preview."
        />
      ) : content.error ? (
        <Alert
          type="error"
          title="Paper preview could not be loaded"
          description="The source policy may not permit full-text preview for this paper."
        />
      ) : content.isPending || !url ? (
        <div className="evidence-preview-loading">
          <Spin size="large" />
          <span>Loading the cited paper page…</span>
        </div>
      ) : (
        <iframe
          title="Evidence PDF preview"
          src={`${url}#${page !== undefined ? `page=${page}&` : ''}zoom=page-width`}
          className="document-preview-frame"
        />
      )}
    </DocumentPreviewModal>
  );
}
