import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import { Tag } from 'antd';
import { displayLabel } from '@/shared/lib/presentation';

export function StatusTag({ value }: { value: string }) {
  const success = [
    'ACTIVE',
    'READY',
    'ACCEPTED',
    'COMPLETED',
    'SUCCEEDED',
    'APPLIED',
    'PUBLISHED',
  ].includes(value);
  const warning = [
    'NEEDS_REVIEW',
    'PARTIALLY_COMPLETED',
    'PARTIALLY_CANCELLED',
    'PARTIAL',
    'EXPIRED',
  ].includes(value);
  const error = ['FAILED', 'INVALID', 'REMOVED', 'REVOKED'].includes(value);
  const pending = [
    'QUEUED',
    'RUNNING',
    'PROCESSING',
    'VALIDATING',
    'PENDING',
    'CANCEL_REQUESTED',
  ].includes(value);
  const tone = success
    ? 'success'
    : warning
      ? 'warning'
      : error
        ? 'error'
        : pending
          ? 'info'
          : 'neutral';
  return (
    <Tag
      className="status-tag"
      data-status={value}
      style={{
        color: `var(--status-${tone}-text)`,
        backgroundColor: `var(--status-${tone}-bg)`,
        borderColor: `var(--status-${tone}-border)`,
      }}
      icon={
        success ? (
          <CheckCircleOutlined />
        ) : warning || error ? (
          <ExclamationCircleOutlined />
        ) : pending ? (
          <ClockCircleOutlined />
        ) : undefined
      }
    >
      {displayLabel(value)}
    </Tag>
  );
}
