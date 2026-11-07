import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Modal, Space } from 'antd';
import { can } from '@/entities/project/types';
import type { ProjectPaper } from '@/entities/paper/types';
import { useProject } from '@/entities/project';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { paperApi } from '../api';
export function PaperContent({ item }: { item: ProjectPaper }) {
  const project = useProject();
  const [url, setUrl] = useState<string>();
  const urls = useRef(new Set<string>());
  useEffect(
    () => () => {
      urls.current.forEach((value) => URL.revokeObjectURL(value));
    },
    [],
  );
  const content = useMutation({
    mutationFn: (download: boolean) => paperApi.content(project.id, item.paper.id, download),
    onSuccess: (blob, download) => {
      const next = URL.createObjectURL(blob);
      urls.current.add(next);
      if (download) {
        const link = document.createElement('a');
        link.href = next;
        link.download = `${item.paper.title.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 100) || 'paper'}.pdf`;
        link.click();
        URL.revokeObjectURL(next);
        urls.current.delete(next);
      } else setUrl(next);
    },
  });
  return (
    <>
      <Space wrap>
        {can(project, 'PAPER_CONTENT_VIEW') &&
          ['PREVIEW_ONLY', 'DOWNLOAD_ALLOWED'].includes(item.provenance.accessLevel) && (
            <Button loading={content.isPending} onClick={() => content.mutate(false)}>
              Preview full text
            </Button>
          )}
        {can(project, 'PAPER_CONTENT_DOWNLOAD') &&
          item.provenance.accessLevel === 'DOWNLOAD_ALLOWED' && (
            <Button loading={content.isPending} onClick={() => content.mutate(true)}>
              Download PDF
            </Button>
          )}
      </Space>
      {item.provenance.accessLevel === 'METADATA_ONLY' && (
        <p className="muted">
          Full-text preview and download are unavailable under the current source policy.
        </p>
      )}
      <MutationFeedback error={content.error} />
      <Modal
        title="Authorized source preview"
        width={900}
        open={Boolean(url)}
        footer={null}
        onCancel={() => {
          if (url) {
            URL.revokeObjectURL(url);
            urls.current.delete(url);
          }
          setUrl(undefined);
        }}
      >
        <iframe
          title="Paper PDF preview"
          src={url}
          style={{ width: '100%', height: '65vh', border: 0 }}
        />
      </Modal>
    </>
  );
}
