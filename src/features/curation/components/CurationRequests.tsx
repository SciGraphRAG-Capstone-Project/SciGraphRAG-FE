import { useState } from 'react';
import { App, Button, Descriptions, Input, Modal, Select, Space, Table, Tag } from 'antd';
import { CheckOutlined, CloseOutlined, EyeOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useProject } from '@/entities/project';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
import {
  EvidencePaperPreview,
  graphApi,
  graphKeys,
  ResearchState,
  SourceEvidence,
  type EvidencePaperPreviewValue,
} from '@/features/graph';
import { useCommand } from '@/shared/hooks/useCommand';
import {
  curationApi,
  curationKeys,
  type CurationApprovalStatus,
  type CurationRequest,
} from '../api';

const approvalColors: Record<CurationApprovalStatus, string> = {
  PENDING_CURATOR: 'blue',
  PENDING_OWNER: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
};

export function CurationRequests({ mode = 'owner' }: { mode?: 'owner' | 'mine' }) {
  const project = useProject();
  const mine = mode === 'mine';
  const reviewerRole = project.currentMembership.role;
  const pendingStatus = reviewerRole === 'CURATOR' ? 'PENDING_CURATOR' : 'PENDING_OWNER';
  const client = useQueryClient();
  const { message } = App.useApp();
  const [status, setStatus] = useState(mine ? 'ALL' : 'PENDING');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<CurationRequest>();
  const [paperPreview, setPaperPreview] = useState<EvidencePaperPreviewValue>();
  const [reviewReason, setReviewReason] = useState('');
  const requests = useQuery({
    queryKey: mine
      ? curationKeys.myRequests(project.id, status, page)
      : curationKeys.requests(project.id, status, page),
    queryFn: () =>
      mine
        ? curationApi.myRequests(project.id, status, page)
        : curationApi.requests(project.id, status, page),
    refetchInterval: mine ? 15_000 : false,
  });
  const requestDetail = useQuery({
    queryKey: [
      'project',
      project.id,
      mine ? 'my-curation-request' : 'curation-request',
      selected?.requestId,
    ],
    queryFn: () =>
      mine
        ? curationApi.myRequest(project.id, selected!.requestId)
        : curationApi.request(project.id, selected!.requestId),
    enabled: Boolean(selected?.requestId),
  });
  const displayed = requestDetail.data ?? selected;
  const entityTargetIds =
    displayed?.actionType === 'MERGE_EXISTING_ENTITIES' ||
    displayed?.actionType === 'DELETE_EXISTING_ENTITY'
      ? [displayed.targetId, displayed.mergeTargetEntityId].filter((value): value is string =>
          Boolean(value),
        )
      : [];
  const sourceEvidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      'entities',
      entityTargetIds[0] ?? '',
      displayed?.buildId ?? '',
    ),
    queryFn: () =>
      graphApi.evidence(project.id, 'entities', entityTargetIds[0]!, displayed!.buildId),
    enabled: Boolean(entityTargetIds[0] && displayed?.buildId),
  });
  const mergeTargetEvidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      'entities',
      entityTargetIds[1] ?? '',
      displayed?.buildId ?? '',
    ),
    queryFn: () =>
      graphApi.evidence(project.id, 'entities', entityTargetIds[1]!, displayed!.buildId),
    enabled: Boolean(entityTargetIds[1] && displayed?.buildId),
  });
  const relationEvidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      'relations',
      displayed?.targetId ?? '',
      displayed?.buildId ?? '',
    ),
    queryFn: () =>
      graphApi.evidence(project.id, 'relations', displayed!.targetId, displayed!.buildId),
    enabled: Boolean(
      displayed &&
      !['MERGE_EXISTING_ENTITIES', 'DELETE_EXISTING_ENTITY'].includes(displayed.actionType),
    ),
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
            : reviewerRole === 'CURATOR'
              ? 'Request accepted and forwarded to the Project Owner.'
              : 'Request approved. The graph action result is available in its status.'
          : 'Request rejected. The graph was not changed.',
      );
      setSelected(undefined);
      setReviewReason('');
      await client.invalidateQueries({ queryKey: ['project', project.id] });
    },
  );
  const evidence = displayed?.context.evidence ?? [];
  const sourceEntity = sourceEvidence.data?.target;
  const mergeTargetEntity = mergeTargetEvidence.data?.target;
  const hasResolvedEvidence = Boolean(
    sourceEvidence.data?.evidence.length ||
    mergeTargetEvidence.data?.evidence.length ||
    relationEvidence.data?.evidence.length,
  );
  return (
    <section
      className="surface panel"
      aria-labelledby={mine ? 'my-curation-requests-title' : 'curation-requests-title'}
    >
      <div className="section-heading-row">
        <div>
          <h2 id={mine ? 'my-curation-requests-title' : 'curation-requests-title'}>
            {mine
              ? 'My graph correction requests'
              : reviewerRole === 'CURATOR'
                ? 'Researcher correction requests'
                : 'Requests awaiting Owner approval'}
          </h2>
          <p className="muted">
            {mine
              ? `Track Curator and Owner decisions for requests you submitted in ${project.name}.`
              : reviewerRole === 'CURATOR'
                ? 'Validate evidence submitted by Researchers, then forward justified corrections to the Owner.'
                : 'Make the final decision on requests submitted or endorsed by a Curator.'}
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
            emptyText: mine
              ? 'You have not submitted any curation requests in this Project.'
              : status === 'PENDING'
                ? 'No requests waiting for approval.'
                : 'No requests found.',
          }}
          columns={[
            {
              title: mine ? 'Project' : 'Requested by',
              render: (_, item) => (
                <div>
                  <strong>{mine ? project.name : item.requestedByName}</strong>
                  <div className="muted small">
                    {mine ? `Graph build request` : item.requestedByEmail}
                  </div>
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
                <Space size={4} wrap>
                  <Tag color={approvalColors[item.approvalStatus]}>
                    {displayLabel(item.approvalStatus)}
                  </Tag>
                  {item.approvalStatus === 'APPROVED' && (
                    <Tag>{displayLabel(item.applicationStatus)}</Tag>
                  )}
                </Space>
              ),
            },
            ...(mine
              ? [
                  {
                    title: 'Review progress',
                    render: (_: unknown, item: CurationRequest) =>
                      item.reviewReason || item.curatorReviewReason ? (
                        <span>{item.reviewReason ?? item.curatorReviewReason}</span>
                      ) : (
                        <span className="muted">
                          {item.approvalStatus === 'PENDING_CURATOR'
                            ? 'Waiting for Curator review'
                            : item.approvalStatus === 'PENDING_OWNER'
                              ? 'Waiting for Owner review'
                              : 'No response message'}
                        </span>
                      ),
                  },
                ]
              : []),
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
        title={mine ? 'My curation request details' : 'Curation request details'}
        open={Boolean(selected)}
        width={980}
        styles={{ body: { maxHeight: '72dvh', overflowY: 'auto' } }}
        onCancel={() => {
          setPaperPreview(undefined);
          setSelected(undefined);
        }}
        closable={!decision.isPending}
        mask={{ closable: !decision.isPending }}
        footer={
          !mine && displayed?.approvalStatus === pendingStatus ? (
            <Space>
              <Button
                danger
                icon={<CloseOutlined />}
                aria-label="Reject request"
                loading={decision.isPending && decision.variables?.decision === 'REJECT'}
                disabled={decision.isPending}
                onClick={() =>
                  decision.mutate({
                    requestId: displayed.requestId,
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
                aria-label={
                  reviewerRole === 'CURATOR'
                    ? 'Accept and forward request to Owner'
                    : 'Approve and apply request'
                }
                loading={decision.isPending && decision.variables?.decision === 'APPROVE'}
                disabled={decision.isPending}
                onClick={() =>
                  decision.mutate({
                    requestId: displayed.requestId,
                    decision: 'APPROVE',
                    reason: reviewReason.trim() || undefined,
                  })
                }
              >
                {reviewerRole === 'CURATOR' ? 'Forward to Owner' : 'Approve and apply'}
              </Button>
            </Space>
          ) : null
        }
      >
        {displayed && (
          <div className="page-stack compact-stack">
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label={mine ? 'Project' : 'Requested by'}>
                {mine
                  ? project.name
                  : `${displayed.requestedByName} · ${displayed.requestedByEmail}`}
              </Descriptions.Item>
              <Descriptions.Item label="Requester role">
                {displayLabel(displayed.requestedByRole)}
              </Descriptions.Item>
              <Descriptions.Item label="Action">
                {displayLabel(displayed.actionType)}
              </Descriptions.Item>
              {displayed.context.entityName && (
                <Descriptions.Item label="Source entity">
                  {displayed.context.entityName}
                </Descriptions.Item>
              )}
              {!displayed.context.entityName && sourceEntity && (
                <Descriptions.Item label="Source entity">
                  <strong>{sourceEntity.name}</strong>
                  {sourceEntity.type ? ` · ${displayLabel(sourceEntity.type)}` : ''}
                </Descriptions.Item>
              )}
              {displayed.context.mergeTargetEntityName && (
                <Descriptions.Item label="Target entity">
                  {displayed.context.mergeTargetEntityName}
                </Descriptions.Item>
              )}
              {!displayed.context.mergeTargetEntityName && mergeTargetEntity && (
                <Descriptions.Item label="Target entity">
                  <strong>{mergeTargetEntity.name}</strong>
                  {mergeTargetEntity.type ? ` · ${displayLabel(mergeTargetEntity.type)}` : ''}
                </Descriptions.Item>
              )}
              {displayed.context.relationName && (
                <Descriptions.Item label="Relation">
                  {displayLabel(displayed.context.relationName)}
                </Descriptions.Item>
              )}
              {displayed.context.assertion && (
                <Descriptions.Item label="Assertion">
                  {displayed.context.assertion}
                </Descriptions.Item>
              )}
              {!displayed.context.entityName &&
                !displayed.context.assertion &&
                !sourceEntity &&
                !relationEvidence.data?.assertions.length && (
                  <Descriptions.Item label="Graph target">
                    The saved graph target is no longer available in this build.
                  </Descriptions.Item>
                )}
              <Descriptions.Item label="Reason">{displayed.reason}</Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={approvalColors[displayed.approvalStatus]}>
                  {displayLabel(displayed.approvalStatus)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Application status">
                {displayLabel(displayed.applicationStatus)}
              </Descriptions.Item>
              {displayed.curatorReviewedByName && (
                <Descriptions.Item label="Curator review">
                  <strong>{displayed.curatorReviewedByName}</strong>
                  {displayed.curatorReviewedAt
                    ? ` · ${displayDate(displayed.curatorReviewedAt)}`
                    : ''}
                  {displayed.curatorReviewReason ? ` — ${displayed.curatorReviewReason}` : ''}
                </Descriptions.Item>
              )}
              {displayed.reviewedByName && (
                <Descriptions.Item label="Reviewed by">
                  {displayed.reviewedByName}
                  {displayed.reviewedAt ? ` · ${displayDate(displayed.reviewedAt)}` : ''}
                </Descriptions.Item>
              )}
              {displayed.reviewReason && (
                <Descriptions.Item label="Review note">{displayed.reviewReason}</Descriptions.Item>
              )}
            </Descriptions>
            {!hasResolvedEvidence &&
              !sourceEvidence.isFetching &&
              !mergeTargetEvidence.isFetching && (
                <section aria-label="Request evidence">
                  <h3>Evidence saved with this request</h3>
                  {evidence.length > 0 ? (
                    <div className="page-stack compact-stack">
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
                    </div>
                  ) : (
                    <p className="muted">
                      No evidence snapshot was stored for this legacy request. Evidence is being
                      resolved from the graph build that the Curator reviewed.
                    </p>
                  )}
                </section>
              )}
            {sourceEvidence.data?.evidence.length ? (
              <section aria-label="Source entity evidence">
                <h3>Source entity evidence</h3>
                <SourceEvidence
                  items={sourceEvidence.data.evidence}
                  paperFocus
                  onPaperPreview={(item) =>
                    setPaperPreview({
                      evidence: item,
                      fromEntity:
                        displayed.context.entityName ?? sourceEntity?.name ?? 'Source entity',
                      relation: 'Mentioned in',
                      toEntity: item.paperTitle ?? 'Source paper',
                      hopNumber: 1,
                    })
                  }
                />
              </section>
            ) : entityTargetIds[0] && !sourceEvidence.isFetching && !sourceEvidence.error ? (
              <section aria-label="Source entity evidence">
                <h3>Source entity evidence</h3>
                <p className="muted">
                  No traceable paper mention was recorded for this entity in the saved build.
                  Rebuild the graph to capture entity-level mentions from the source papers.
                </p>
              </section>
            ) : null}
            {mergeTargetEvidence.data?.evidence.length ? (
              <section aria-label="Target entity evidence">
                <h3>Target entity evidence</h3>
                <SourceEvidence
                  items={mergeTargetEvidence.data.evidence}
                  paperFocus
                  onPaperPreview={(item) =>
                    setPaperPreview({
                      evidence: item,
                      fromEntity:
                        displayed.context.mergeTargetEntityName ??
                        mergeTargetEntity?.name ??
                        'Target entity',
                      relation: 'Mentioned in',
                      toEntity: item.paperTitle ?? 'Source paper',
                      hopNumber: 1,
                    })
                  }
                />
              </section>
            ) : entityTargetIds[1] &&
              !mergeTargetEvidence.isFetching &&
              !mergeTargetEvidence.error ? (
              <section aria-label="Target entity evidence">
                <h3>Target entity evidence</h3>
                <p className="muted">
                  No traceable paper mention was recorded for this entity in the saved build.
                  Rebuild the graph to capture entity-level mentions from the source papers.
                </p>
              </section>
            ) : null}
            {relationEvidence.data?.evidence.length ? (
              <section aria-label="Relation evidence">
                <h3>Relation or assertion evidence</h3>
                <SourceEvidence
                  items={relationEvidence.data.evidence}
                  paperFocus
                  onPaperPreview={(item) =>
                    setPaperPreview({
                      evidence: item,
                      fromEntity: displayed.context.entityName ?? 'Source entity',
                      relation: displayLabel(
                        displayed.context.relationName ?? 'Supports assertion',
                      ),
                      toEntity: displayed.context.mergeTargetEntityName ?? 'Target entity',
                      hopNumber: 1,
                    })
                  }
                />
              </section>
            ) : null}
            <ResearchState
              pending={
                requestDetail.isFetching ||
                sourceEvidence.isFetching ||
                mergeTargetEvidence.isFetching ||
                relationEvidence.isFetching
              }
              error={
                requestDetail.error ??
                sourceEvidence.error ??
                mergeTargetEvidence.error ??
                relationEvidence.error
              }
            />
            {!mine && displayed.approvalStatus === pendingStatus && (
              <Input.TextArea
                aria-label={`${displayLabel(reviewerRole)} review note`}
                value={reviewReason}
                maxLength={5000}
                rows={3}
                placeholder={
                  reviewerRole === 'CURATOR'
                    ? 'Explain why this request should be forwarded or rejected'
                    : 'Optional final decision note for the Curator and Researcher'
                }
                onChange={(event) => setReviewReason(event.target.value)}
              />
            )}
            <ResearchState error={decision.error} />
          </div>
        )}
      </Modal>
      <EvidencePaperPreview value={paperPreview} onClose={() => setPaperPreview(undefined)} />
    </section>
  );
}
