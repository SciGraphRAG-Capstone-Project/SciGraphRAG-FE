import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Modal, Spin, Tag } from 'antd';
import { CloseOutlined, FullscreenExitOutlined, FullscreenOutlined } from '@ant-design/icons';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { paperApi } from '@/features/paper/api';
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
  const [maximized, setMaximized] = useState(false);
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

  useEffect(() => {
    if (!value) setMaximized(false);
  }, [value]);

  const location = value?.evidence.sourceLocation;
  const page = location?.page;
  return (
    <Modal
      open={Boolean(value)}
      closable={false}
      wrapClassName={maximized ? 'evidence-preview-modal is-maximized' : 'evidence-preview-modal'}
      width={maximized ? 'calc(100vw - 16px)' : 900}
      style={{ top: maximized ? 8 : 20 }}
      styles={
        maximized
          ? {
              container: {
                display: 'flex',
                height: 'calc(100dvh - 16px)',
                flexDirection: 'column',
                overflow: 'hidden',
              },
              header: { flex: '0 0 auto' },
              body: {
                display: 'flex',
                minHeight: 0,
                flex: 1,
                flexDirection: 'column',
                overflow: 'hidden',
              },
            }
          : undefined
      }
      footer={null}
      onCancel={onClose}
      title={
        <div className="evidence-preview-title">
          <span>Authorized source preview{page !== undefined ? ` · Page ${page}` : ''}</span>
          <div className="evidence-preview-actions">
            <Button
              type="text"
              aria-label={maximized ? 'Restore preview size' : 'Maximize preview'}
              title={maximized ? 'Restore preview size' : 'Maximize preview'}
              icon={maximized ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={() => setMaximized((current) => !current)}
            />
            <Button
              type="text"
              aria-label="Close"
              title="Close"
              icon={<CloseOutlined />}
              onClick={onClose}
            />
          </div>
        </div>
      }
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
          src={`${url}#${page !== undefined ? `page=${page}&` : ''}zoom=${maximized ? '150' : 'page-width'}`}
          className={maximized ? 'evidence-preview-frame is-maximized' : 'evidence-preview-frame'}
        />
      )}
    </Modal>
  );
}
