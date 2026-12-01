import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Grid, Input, Modal, Select, Space, Table } from 'antd';
import { can, canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import {
  graphApi,
  graphKeys,
  GraphEntitySelect,
  ResearchState,
  SourceEvidence,
} from '@/features/graph';
import { PageHeading } from '@/shared/components/PageHeading';
import { Unavailable } from '@/shared/components/RemoteState';
import { useCommand } from '@/shared/hooks/useCommand';
import { StatusTag } from '@/shared/components/StatusTag';
import { RecordedValue } from '@/shared/components/RecordedValue';
import { displayLabel } from '@/shared/lib/presentation';
import {
  curationActions,
  curationApi,
  curationKeys,
  type CurationInput,
  type ReviewAssertion,
  type CurationAction,
} from '../api';
import type { GraphNode } from '@/features/graph/types';
import { CurationRequests } from './CurationRequests';
const actionLabels: Record<CurationAction, string> = {
  MERGE_EXISTING_ENTITIES: 'Merge existing entities',
  DELETE_EXISTING_ENTITY: 'Delete existing entity',
  DELETE_EXISTING_RELATION: 'Delete existing relation',
  ACCEPT_EXISTING_ASSERTION: 'Accept existing Needs Review assertion',
  WITHDRAW_ACCEPTED_ASSERTION: 'Withdraw accepted assertion',
};
export function CurationWorkspace() {
  const project = useProject();
  return <ProjectCurationWorkspace key={project.id} />;
}
function ProjectCurationWorkspace() {
  const screens = Grid.useBreakpoint();
  const project = useProject();
  const client = useQueryClient();
  const { message } = App.useApp();
  const owner = project.currentMembership.role === 'OWNER';
  const curator = project.currentMembership.role === 'CURATOR';
  const [status, setStatus] = useState('NEEDS_REVIEW');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ReviewAssertion>();
  const [open, setOpen] = useState(false);
  const [relationSearch, setRelationSearch] = useState('');
  const [targetEntity, setTargetEntity] = useState<GraphNode>();
  const [mergeTargetEntity, setMergeTargetEntity] = useState<GraphNode>();
  const [form] = Form.useForm<CurationInput>();
  const actionType = Form.useWatch('actionType', form) as CurationAction | undefined;
  const targetId = Form.useWatch('targetId', form);
  const assertionAction =
    actionType === 'ACCEPT_EXISTING_ASSERTION' || actionType === 'WITHDRAW_ACCEPTED_ASSERTION';
  const targetStatus = actionType === 'WITHDRAW_ACCEPTED_ASSERTION' ? 'ACCEPTED' : 'NEEDS_REVIEW';
  const assertions = useQuery({
    queryKey: curationKeys.list(project.id, status, search, page),
    queryFn: () => curationApi.list(project.id, status, search, page),
    enabled: can(project, 'GRAPH_REVIEW'),
  });
  const graphInput = {
    queryType: 'SEARCH' as const,
    text: relationSearch || undefined,
    maxDepth: 1,
    maxNodes: 500,
  };
  const targetAssertions = useQuery({
    queryKey: curationKeys.list(project.id, targetStatus, '', 0),
    queryFn: () => curationApi.list(project.id, targetStatus, '', 0),
    enabled: open && assertionAction && can(project, 'GRAPH_REVIEW'),
  });
  const currentAssertion = [
    ...(targetAssertions.data?.items ?? []),
    ...(selected ? [selected] : []),
  ].find((item) => item.assertionId === targetId);
  const assertionGraphInput = {
    queryType: 'NEIGHBORHOOD' as const,
    entityIds: currentAssertion
      ? [currentAssertion.subjectEntityId, currentAssertion.objectEntityId]
      : [],
    maxDepth: 1,
    maxNodes: 10,
  };
  const assertionGraph = useQuery({
    queryKey: graphKeys.query(project.id, assertionGraphInput),
    queryFn: ({ signal }) => graphApi.query(project.id, assertionGraphInput, signal),
    enabled: open && assertionAction && Boolean(currentAssertion) && can(project, 'GRAPH_VIEW'),
  });
  const graph = useQuery({
    queryKey: graphKeys.query(project.id, graphInput),
    queryFn: ({ signal }) => graphApi.query(project.id, graphInput, signal),
    enabled:
      open &&
      actionType === 'DELETE_EXISTING_RELATION' &&
      can(project, 'GRAPH_VIEW'),
  });
  const targetEvidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      actionType === 'DELETE_EXISTING_RELATION' ? 'relations' : 'entities',
      targetId ?? '',
      '',
    ),
    queryFn: () =>
      graphApi.evidence(
        project.id,
        actionType === 'DELETE_EXISTING_RELATION' ? 'relations' : 'entities',
        targetId,
      ),
    enabled: open && Boolean(targetId) && !assertionAction && can(project, 'GRAPH_EVIDENCE_VIEW'),
  });
  const action = useCommand(
    (input: CurationInput, key) => curationApi.apply(project.id, input, key),
    async (result) => {
      if (
        result.status === 'APPLIED' ||
        result.status === 'PENDING_CURATOR_REVIEW' ||
        result.status === 'PENDING_OWNER_APPROVAL'
      ) {
        setOpen(false);
        setSelected(undefined);
        setTargetEntity(undefined);
        setMergeTargetEntity(undefined);
        form.resetFields();
        if (result.status !== 'APPLIED') {
          void message.success(
            result.status === 'PENDING_CURATOR_REVIEW'
              ? 'Correction request sent to the Project Curators for scientific review.'
              : 'Curation request sent to the Project Owner for final approval.',
          );
          await client.invalidateQueries({
            queryKey: ['project', project.id, 'my-curation-requests'],
          });
        } else {
          void message.success('Curation action applied.');
          await client.invalidateQueries({ queryKey: ['project', project.id] });
        }
      }
    },
  );
  if (!can(project, 'GRAPH_REVIEW'))
    return (
      <Unavailable
        title="Review access unavailable"
        detail="Your Project membership does not include review permission."
      />
    );
  const targets =
    actionType === 'DELETE_EXISTING_RELATION'
      ? graph.data?.edges
          .filter((item) => item.status === 'ACCEPTED' && item.active && item.valid)
          .map((item) => ({
            value: item.id,
            label: `${graph.data.nodes.find((node) => node.id === item.sourceId)?.label ?? 'Source'} → ${displayLabel(item.relationType)} → ${graph.data.nodes.find((node) => node.id === item.targetId)?.label ?? 'Target'}`,
          }))
      : [
          ...new Map(
            [...(targetAssertions.data?.items ?? []), ...(selected ? [selected] : [])].map(
              (item) => [item.assertionId, item],
            ),
          ).values(),
        ]
          .filter(
            (item) =>
              item.valid &&
              (actionType === 'ACCEPT_EXISTING_ASSERTION'
                ? item.status === 'NEEDS_REVIEW'
                : item.status === 'ACCEPTED' && item.active),
          )
          .map((item) => ({
            value: item.assertionId,
            label: `${graph.data?.nodes.find((node) => node.id === item.subjectEntityId)?.label ?? 'Source entity'} → ${displayLabel(item.predicate)} → ${graph.data?.nodes.find((node) => node.id === item.objectEntityId)?.label ?? 'Target entity'}`,
          }));
  return (
    <div className="page-stack">
      <PageHeading
        title="Scientific review"
        description="Inspect existing assertions, evidence and qualifiers before restricted curation."
        actions={
          canResearch(project, 'GRAPH_CURATION_REQUEST') && (
            <Button
              type="primary"
              onClick={() => {
                action.reset();
                form.resetFields();
                setRelationSearch('');
                setOpen(true);
              }}
            >
              {owner ? 'Apply curation action' : 'Request curation action'}
            </Button>
          )
        }
      />
      {owner && <CurationRequests />}
      {curator && <CurationRequests />}
      {!owner && can(project, 'GRAPH_CURATION_REQUEST') && <CurationRequests mode="mine" />}
      <p className="inline-note">
        {owner
          ? 'Owner actions apply immediately. Requests escalated by a Curator change the graph only after your approval.'
          : curator
            ? 'Review Researcher requests before forwarding them to the Owner. Your own requests go directly to the Owner.'
            : 'Your correction requests are reviewed by a Curator, then sent to the Owner for final approval.'}{' '}
        Fresh Full Builds do not carry these actions forward.
      </p>
      <Space wrap>
        <Select
          aria-label="Assertion status"
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(0);
            setSelected(undefined);
          }}
          options={['NEEDS_REVIEW', 'ACCEPTED'].map((value) => ({
            value,
            label: displayLabel(value),
          }))}
        />
        <Input.Search
          aria-label="Search assertions"
          placeholder="Search assertions"
          maxLength={500}
          onSearch={(value) => {
            setSearch(value);
            setPage(0);
            setSelected(undefined);
          }}
        />
      </Space>
      <div className={`review-workbench ${selected ? 'has-selection' : ''}`}>
        <ResearchState
          pending={assertions.isPending}
          error={assertions.error}
          retry={() => {
            void assertions.refetch();
          }}
        >
          <Table
            className="surface mobile-friendly-table"
            rowKey="assertionId"
            dataSource={assertions.data?.items ?? []}
            scroll={screens.md ? { x: 600 } : undefined}
            pagination={{
              current: page + 1,
              pageSize: 20,
              total: assertions.data?.page.totalElements ?? 0,
              showSizeChanger: false,
              onChange: (value) => {
                setPage(value - 1);
                setSelected(undefined);
              },
            }}
            columns={[
              {
                title: 'Assertion',
                render: (_, item) => (
                  <>
                    <Button type="link" onClick={() => setSelected(item)}>
                      {displayLabel(item.predicate)}
                    </Button>
                    <div className="mobile-row-meta">
                      <StatusTag value={item.status} />
                      <span>
                        {item.evidence.length} source{' '}
                        {item.evidence.length === 1 ? 'excerpt' : 'excerpts'} ·{' '}
                        <span>{item.active ? 'Active' : 'Inactive'}</span>
                      </span>
                    </div>
                  </>
                ),
              },
              {
                title: 'Status',
                responsive: ['md'],
                dataIndex: 'status',
                render: (value) => <StatusTag value={value} />,
              },
              { title: 'Evidence', responsive: ['md'], render: (_, item) => item.evidence.length },
              {
                title: 'Active',
                responsive: ['md'],
                render: (_, item) => (item.active ? 'Yes' : 'No'),
              },
            ]}
          />
        </ResearchState>
        {selected && (
          <section className="surface panel review-inspector" aria-label="Assertion evidence">
            <h2>Assertion evidence</h2>
            <StatusTag value={selected.status} />
            <h3>{displayLabel(selected.predicate)}</h3>
            <details className="qualifier-details">
              <summary>Entity references</summary>
              <p className="break-text">
                {graph.data?.nodes.find((node) => node.id === selected.subjectEntityId)?.label ??
                  'Source entity'}{' '}
                →{' '}
                {graph.data?.nodes.find((node) => node.id === selected.objectEntityId)?.label ??
                  'Target entity'}
              </p>
            </details>
            <h3>Experimental qualifiers</h3>
            <RecordedValue value={selected.qualifiers ?? {}} />
            <SourceEvidence items={selected.evidence} />
            {canResearch(project, 'GRAPH_CURATION_REQUEST') &&
              selected.valid &&
              (selected.status === 'NEEDS_REVIEW' || selected.active) && (
                <Button
                  onClick={() => {
                    action.reset();
                    form.setFieldsValue({
                      actionType:
                        selected.status === 'NEEDS_REVIEW'
                          ? 'ACCEPT_EXISTING_ASSERTION'
                          : 'WITHDRAW_ACCEPTED_ASSERTION',
                      targetId: selected.assertionId,
                      reason: '',
                    });
                    setOpen(true);
                  }}
                >
                  {selected.status === 'NEEDS_REVIEW' ? 'Accept assertion' : 'Withdraw assertion'}
                </Button>
              )}
          </section>
        )}
      </div>
      <Modal
        title={owner ? 'Apply restricted curation' : 'Request restricted curation'}
        open={open && canResearch(project, 'GRAPH_CURATION_REQUEST')}
        destroyOnHidden
        footer={null}
        closable={!action.isPending}
        mask={{ closable: !action.isPending }}
        keyboard={!action.isPending}
        onCancel={() => setOpen(false)}
      >
        <Form
          form={form}
          layout="vertical"
          disabled={action.isPending}
          onFinish={(input) => {
            const assertion =
              targetAssertions.data?.items.find((item) => item.assertionId === input.targetId) ??
              (selected?.assertionId === input.targetId ? selected : undefined);
            const relation = graph.data?.edges.find((item) => item.id === input.targetId);
            const from = graph.data?.nodes.find((item) => item.id === relation?.sourceId);
            const to = graph.data?.nodes.find((item) => item.id === relation?.targetId);
            const assertionFrom = assertionGraph.data?.nodes.find(
              (item) => item.id === assertion?.subjectEntityId,
            );
            const assertionTo = assertionGraph.data?.nodes.find(
              (item) => item.id === assertion?.objectEntityId,
            );
            const evidence = assertion?.evidence ?? targetEvidence.data?.evidence ?? [];
            action.mutate({
              actionType: input.actionType,
              targetId: input.targetId,
              reason: input.reason,
              ...(input.actionType === 'MERGE_EXISTING_ENTITIES'
                ? { mergeTargetEntityId: input.mergeTargetEntityId }
                : {}),
              ...(!owner
                ? {
                    context: {
                      entityName: targetEntity?.label ?? assertionFrom?.label,
                      mergeTargetEntityName: mergeTargetEntity?.label,
                      relationName: relation?.relationType ?? assertion?.predicate,
                      assertion: assertion
                        ? `${assertionFrom?.label ?? 'Source entity'} → ${displayLabel(assertion.predicate)} → ${assertionTo?.label ?? 'Target entity'}`
                        : relation
                          ? `${from?.label ?? 'Source entity'} → ${displayLabel(relation.relationType)} → ${to?.label ?? 'Target entity'}`
                          : undefined,
                      evidence: evidence.map((item) => ({
                        paperTitle: item.paperTitle,
                        text: item.text,
                        page: item.sourceLocation.page,
                        section: item.sourceLocation.section,
                      })),
                    },
                  }
                : {}),
            });
          }}
        >
          <Form.Item label="Action" name="actionType" rules={[{ required: true }]}>
            <Select
              onChange={() => {
                form.resetFields(['targetId', 'mergeTargetEntityId']);
                setTargetEntity(undefined);
                setMergeTargetEntity(undefined);
                setRelationSearch('');
              }}
              options={curationActions.map((value) => ({
                value,
                label: actionLabels[value],
                disabled:
                  !can(project, 'GRAPH_VIEW') &&
                  !['ACCEPT_EXISTING_ASSERTION', 'WITHDRAW_ACCEPTED_ASSERTION'].includes(value),
              }))}
            />
          </Form.Item>
          {actionType === 'DELETE_EXISTING_RELATION' && (
            <Form.Item label="Find relations by entity name" htmlFor="curation-relation-search">
              <Input.Search
                id="curation-relation-search"
                enterButton="Find relations"
                maxLength={2000}
                placeholder="Search an existing entity"
                onSearch={(text) => {
                  form.resetFields(['targetId']);
                  setRelationSearch(text.trim());
                }}
              />
            </Form.Item>
          )}
          <Form.Item label="Existing target" name="targetId" rules={[{ required: true }]}>
            {assertionAction || actionType === 'DELETE_EXISTING_RELATION' ? (
              <Select
                showSearch
                optionFilterProp="label"
                options={targets}
                loading={assertionAction ? targetAssertions.isFetching : graph.isFetching}
                disabled={!assertionAction && (!graph.isSuccess || graph.isFetching)}
              />
            ) : (
              <GraphEntitySelect
                key={actionType}
                disabled={!actionType || !can(project, 'GRAPH_VIEW')}
                onEntitySelect={setTargetEntity}
              />
            )}
          </Form.Item>
          {actionType === 'MERGE_EXISTING_ENTITIES' && (
            <Form.Item
              label="Merge into existing entity"
              name="mergeTargetEntityId"
              dependencies={['targetId']}
              rules={[
                { required: true },
                {
                  validator: (_, value: string) =>
                    value === form.getFieldValue('targetId')
                      ? Promise.reject(new Error('Choose a different existing entity.'))
                      : Promise.resolve(),
                },
              ]}
            >
              <GraphEntitySelect onEntitySelect={setMergeTargetEntity} />
            </Form.Item>
          )}
          <Form.Item
            label="Reason"
            name="reason"
            rules={[{ required: true, whitespace: true, max: 5000 }]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={action.isPending}
            disabled={!owner && (targetEvidence.isFetching || assertionGraph.isFetching)}
          >
            {owner ? 'Apply action' : 'Send request'}
          </Button>
        </Form>
        <ResearchState
          error={actionType === 'DELETE_EXISTING_RELATION' ? graph.error : undefined}
        />
        <ResearchState error={assertionAction ? targetAssertions.error : undefined} />
        <ResearchState error={assertionAction ? assertionGraph.error : targetEvidence.error} />
        <ResearchState error={action.error} />
        {action.isSuccess &&
          action.data.status !== 'APPLIED' &&
          action.data.status !== 'PENDING_CURATOR_REVIEW' &&
          action.data.status !== 'PENDING_OWNER_APPROVAL' && (
            <Alert
              role="alert"
              type="error"
              title={
                action.data.status === 'FAILED_VALIDATION'
                  ? 'Scientific validation failed'
                  : 'The action could not be applied'
              }
              description="Refresh the target and review its current evidence before trying again."
            />
          )}
      </Modal>
    </div>
  );
}
