import { useState } from 'react';
import { App, Button, Descriptions, Input, Modal, Select, Space, Table, Tag } from 'antd';
import { CheckOutlined, CloseOutlined, EyeOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useProject } from '@/entities/project';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
import { ResearchState } from '@/features/graph';
import { useCommand } from '@/shared/hooks/useCommand';
import {
  curationApi,
  curationKeys,
  type CurationApprovalStatus,
  type CurationRequest,
} from '../api';

const approvalColors: Record<CurationApprovalStatus, string> = {
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
};

export function CurationRequests() {
  const project = useProject();
  const client = useQueryClient();
  const { message } = App.useApp();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<CurationRequest>();
  const [reviewReason, setReviewReason] = useState('');
  const requests = useQuery({
    queryKey: curationKeys.requests(project.id, status, page),
    queryFn: () => curationApi.requests(project.id, status, page),
  });
  const decision = useCommand(
    (input: { requestId: string; decision: 'APPROVE' | 'REJECT'; reason?: string }, key) =>
      curationApi.decide(
        project.id,
        input.requestId,
        { decision: input.decision, reason: input.reason },
        key,
      ),
    async (result, input) => {
      void message.success(
        input.decision === 'APPROVE'
          ? result.status === 'APPLIED'
            ? 'Request approved and graph action applied.'
            : 'Request approved. The graph action result is available in its status.'
          : 'Request rejected. The graph was not changed.',
      );
      setSelected(undefined);
      setReviewReason('');
      await client.invalidateQueries({ queryKey: ['project', project.id] });
    },
  );
  const evidence = selected?.context.evidence ?? [];
  return (
    <section className="surface panel" aria-labelledby="curation-requests-title">
      <div className="section-heading-row">
        <div>
          <h2 id="curation-requests-title">Curator requests</h2>
          <p className="muted">
            Review requested graph changes. The graph changes only after you approve a request.
          </p>
        </div>
        <Select
          aria-label="Curation request status"
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(0);
          }}
          options={['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((value) => ({
            value,
            label: displayLabel(value),
          }))}
        />
      </div>
      <ResearchState
        pending={requests.isPending}
        error={requests.error}
        retry={() => void requests.refetch()}
      >
        <Table
          rowKey="requestId"
          dataSource={requests.data?.items ?? []}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: requests.data?.page.totalElements ?? 0,
            showSizeChanger: false,
            onChange: (value) => setPage(value - 1),
          }}
          locale={{
            emptyText:
              status === 'PENDING' ? 'No requests waiting for approval.' : 'No requests found.',
          }}
          columns={[
            {
              title: 'Requested by',
              render: (_, item) => (
                <div>
                  <strong>{item.requestedByName}</strong>
                  <div className="muted small">{item.requestedByEmail}</div>
                </div>
              ),
            },
            {
              title: 'Action',
              render: (_, item) => (
                <div>
                  <strong>{displayLabel(item.actionType)}</strong>
                  <div className="muted small">
                    {item.context.assertion ??
                      item.context.entityName ??
                      item.context.relationName ??
                      'Scientific graph item'}
                  </div>
                </div>
              ),
            },
            {
              title: 'Status',
              render: (_, item) => (
                <Tag color={approvalColors[item.approvalStatus]}>
                  {displayLabel(item.approvalStatus)}
                </Tag>
              ),
            },
            {
              title: 'Requested',
              responsive: ['md'],
              render: (_, item) => displayDate(item.createdAt),
            },
            {
              title: '',
              render: (_, item) => (
                <Button
                  icon={<EyeOutlined />}
                  aria-label="View request details"
                  onClick={() => {
                    decision.reset();
                    setReviewReason('');
                    setSelected(item);
                  }}
                >
                  View details
                </Button>
              ),
            },
          ]}
        />
      </ResearchState>
      <Modal
        title="Curation request details"
        open={Boolean(selected)}
        width={760}
        onCancel={() => setSelected(undefined)}
        closable={!decision.isPending}
        mask={{ closable: !decision.isPending }}
        footer={
          selected?.approvalStatus === 'PENDING' ? (
            <Space>
              <Button
                danger
                icon={<CloseOutlined />}
                aria-label="Reject request"
                loading={decision.isPending && decision.variables?.decision === 'REJECT'}
                disabled={decision.isPending}
                onClick={() =>
                  decision.mutate({
                    requestId: selected.requestId,
                    decision: 'REJECT',
                    reason: reviewReason.trim() || undefined,
                  })
                }
              >
                Reject
              </Button>
              <Button
                type="primary"
                icon={<CheckOutlined />}
                aria-label="Approve and apply request"
                loading={decision.isPending && decision.variables?.decision === 'APPROVE'}
                disabled={decision.isPending}
                onClick={() =>
                  decision.mutate({
                    requestId: selected.requestId,
                    decision: 'APPROVE',
                    reason: reviewReason.trim() || undefined,
                  })
                }
              >
                Approve and apply
              </Button>
            </Space>
          ) : null
        }
      >
        {selected && (
          <div className="page-stack compact-stack">
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label="Requested by">
                {selected.requestedByName} · {selected.requestedByEmail}
              </Descriptions.Item>
              <Descriptions.Item label="Action">
                {displayLabel(selected.actionType)}
              </Descriptions.Item>
              {selected.context.entityName && (
                <Descriptions.Item label="Entity">{selected.context.entityName}</Descriptions.Item>
              )}
              {selected.context.mergeTargetEntityName && (
                <Descriptions.Item label="Merge into">
                  {selected.context.mergeTargetEntityName}
                </Descriptions.Item>
              )}
              {selected.context.relationName && (
                <Descriptions.Item label="Relation">
                  {displayLabel(selected.context.relationName)}
                </Descriptions.Item>
              )}
              {selected.context.assertion && (
                <Descriptions.Item label="Assertion">
                  {selected.context.assertion}
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Reason">{selected.reason}</Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={approvalColors[selected.approvalStatus]}>
                  {displayLabel(selected.approvalStatus)}
                </Tag>
              </Descriptions.Item>
            </Descriptions>
            {evidence.length > 0 && (
              <section aria-label="Request evidence">
                <h3>Evidence submitted with this request</h3>
                {evidence.map((item, index) => (
                  <article
                    className="evidence-quote"
                    key={`${item.paperTitle ?? 'source'}-${index}`}
                  >
                    <strong>{item.paperTitle ?? `Evidence ${index + 1}`}</strong>
                    <p>{item.text}</p>
                    {(item.page || item.section) && (
                      <span className="muted small">
                        {item.page ? `Page ${item.page}` : ''}
                        {item.page && item.section ? ' · ' : ''}
                        {item.section}
                      </span>
                    )}
                  </article>
                ))}
              </section>
            )}
            {selected.approvalStatus === 'PENDING' && (
              <Input.TextArea
                aria-label="Owner review note"
                value={reviewReason}
                maxLength={5000}
                rows={3}
                placeholder="Optional note for the Curator"
                onChange={(event) => setReviewReason(event.target.value)}
              />
            )}
            <ResearchState error={decision.error} />
          </div>
        )}
      </Modal>
    </section>
  );
}
