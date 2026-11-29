import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Grid, Input, Modal, Select, Space, Table } from 'antd';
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
  const [status, setStatus] = useState('NEEDS_REVIEW');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ReviewAssertion>();
  const [open, setOpen] = useState(false);
  const [relationSearch, setRelationSearch] = useState('');
  const [form] = Form.useForm<CurationInput>();
  const actionType = Form.useWatch('actionType', form) as CurationAction | undefined;
  const assertionAction =
    actionType === 'ACCEPT_EXISTING_ASSERTION' || actionType === 'WITHDRAW_ACCEPTED_ASSERTION';
  const targetStatus = actionType === 'WITHDRAW_ACCEPTED_ASSERTION' ? 'ACCEPTED' : 'NEEDS_REVIEW';
  const assertions = useQuery({
    queryKey: curationKeys.list(project.id, status, search, page),
    queryFn: () => curationApi.list(project.id, status, search, page),
    enabled: can(project, 'GRAPH_REVIEW'),
  });
  const graphInput = { queryType: 'SEARCH' as const, text: relationSearch, maxNodes: 100 };
  const targetAssertions = useQuery({
    queryKey: curationKeys.list(project.id, targetStatus, '', 0),
    queryFn: () => curationApi.list(project.id, targetStatus, '', 0),
    enabled: open && assertionAction && can(project, 'GRAPH_REVIEW'),
  });
  const graph = useQuery({
    queryKey: graphKeys.query(project.id, graphInput),
    queryFn: ({ signal }) => graphApi.query(project.id, graphInput, signal),
    enabled:
      open &&
      actionType === 'DELETE_EXISTING_RELATION' &&
      Boolean(relationSearch) &&
      can(project, 'GRAPH_VIEW'),
  });
  const action = useCommand(
    (input: CurationInput, key) => curationApi.apply(project.id, input, key),
    async (result) => {
      if (result.status === 'APPLIED') {
        setOpen(false);
        setSelected(undefined);
        form.resetFields();
        await client.invalidateQueries({ queryKey: ['project', project.id] });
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
      ? graph.data?.edges.map((item) => ({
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
            label: `${item.predicate} · ${item.assertionId}`,
          }));
  return (
    <div className="page-stack">
      <PageHeading
        title="Scientific review"
        description="Inspect existing assertions, evidence and qualifiers before restricted curation."
        actions={
          canResearch(project, 'GRAPH_CURATE') && (
            <Button
              type="primary"
              onClick={() => {
                action.reset();
                form.resetFields();
                setRelationSearch('');
                setOpen(true);
              }}
            >
              Apply curation action
            </Button>
          )
        }
      />
      <p className="inline-note">
        Curation preserves source provenance, evidence, and qualifiers. Fresh Full Builds do not
        carry these actions forward.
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
                {selected.subjectEntityId} → {selected.objectEntityId}
              </p>
            </details>
            <h3>Experimental qualifiers</h3>
            <RecordedValue value={selected.qualifiers ?? {}} />
            <SourceEvidence items={selected.evidence} />
            {canResearch(project, 'GRAPH_CURATE') &&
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
        title="Apply restricted curation"
        open={open && canResearch(project, 'GRAPH_CURATE')}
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
          onFinish={(input) =>
            action.mutate({
              actionType: input.actionType,
              targetId: input.targetId,
              reason: input.reason,
              ...(input.actionType === 'MERGE_EXISTING_ENTITIES'
                ? { mergeTargetEntityId: input.mergeTargetEntityId }
                : {}),
            })
          }
        >
          <Form.Item label="Action" name="actionType" rules={[{ required: true }]}>
            <Select
              onChange={() => {
                form.resetFields(['targetId', 'mergeTargetEntityId']);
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
              <GraphEntitySelect />
            </Form.Item>
          )}
          <Form.Item
            label="Reason"
            name="reason"
            rules={[{ required: true, whitespace: true, max: 5000 }]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={action.isPending}>
            Apply action
          </Button>
        </Form>
        <ResearchState
          error={actionType === 'DELETE_EXISTING_RELATION' ? graph.error : undefined}
        />
        <ResearchState error={assertionAction ? targetAssertions.error : undefined} />
        <ResearchState error={action.error} />
        {action.isSuccess && action.data.status !== 'APPLIED' && (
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
