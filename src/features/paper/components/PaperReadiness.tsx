import { Space, Spin } from 'antd';
import { paperProcessing, type PaperStatus } from '@/entities/paper/types';
import { StatusTag } from '@/shared/components/StatusTag';

const statusDescription: Record<PaperStatus, string> = {
  STAGED: 'Waiting for AI processing',
  VALIDATING: 'Validating the source document',
  PROCESSING: 'AI is parsing and chunking',
  READY: 'Ready for graph build',
  PARTIAL: 'Ready with processing warnings',
  FAILED: 'Processing failed',
  CANCELLED: 'Processing cancelled',
};

export function PaperReadiness({ status }: { status: PaperStatus }) {
  return (
    <Space size="small" wrap>
      {paperProcessing(status) && <Spin size="small" />}
      <StatusTag value={status} />
      <span className="muted small">{statusDescription[status]}</span>
    </Space>
  );
}
