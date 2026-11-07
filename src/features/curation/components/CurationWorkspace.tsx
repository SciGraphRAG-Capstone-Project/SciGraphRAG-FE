import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal, Select, Space, Table, Tag } from 'antd';
import { can, canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { graphApi, graphKeys, SourceEvidence } from '@/features/graph';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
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
  const client = useQueryClient();
  const [status, setStatus] = useState('NEEDS_REVIEW');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ReviewAssertion>();
  const [open, setOpen] = useState(false);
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
  const graphInput = { queryType: 'SEARCH' as const, maxNodes: 100 };
  const targetAssertions = useQuery({
    queryKey: curationKeys.list(project.id, targetStatus, '', 0),
    queryFn: () => curationApi.list(project.id, targetStatus, '', 0),
    enabled: open && assertionAction && can(project, 'GRAPH_REVIEW'),
  });
  const graph = useQuery({
    queryKey: graphKeys.query(project.id, graphInput),
    queryFn: () => graphApi.query(project.id, graphInput),
    enabled: open && !assertionAction && Boolean(actionType) && can(project, 'GRAPH_VIEW'),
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
  const nodes = graph.data?.nodes ?? [];
  const targets =
    actionType === 'DELETE_EXISTING_RELATION'
      ? graph.data?.edges.map((item) => ({ value: item.id, label: item.relationType }))
      : actionType === 'MERGE_EXISTING_ENTITIES' || actionType === 'DELETE_EXISTING_ENTITY'
        ? nodes.map((item) => ({ value: item.id, label: item.label }))
        : [
            ...new Map(
              [...(targetAssertions.data?.items ?? []), ...(selected ? [selected] : [])].map(
                (item) => [item.assertionId, item],
              ),
            ).values(),
          ]
            .filter(
              (item) =>
                item.active &&
                item.valid &&
                (actionType === 'ACCEPT_EXISTING_ASSERTION'
                  ? item.status === 'NEEDS_REVIEW'
                  : item.status === 'ACCEPTED'),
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
                setOpen(true);
              }}
            >
              Apply curation action
            </Button>
          )
        }
      />
      <Alert
        type="info"
        title="Evidence remains unchanged"
        description="Curation preserves source provenance. It does not edit assertion content, evidence or qualifiers. Fresh Full Builds do not carry these actions forward."
      />
      <Space wrap>
        <Select
          aria-label="Assertion status"
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(0);
            setSelected(undefined);
          }}
          options={['NEEDS_REVIEW', 'ACCEPTED'].map((value) => ({ value, label: value }))}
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
      <RemoteState
        pending={assertions.isPending}
        error={assertions.error}
        retry={() => {
          void assertions.refetch();
        }}
      >
        <Table
          rowKey="assertionId"
          dataSource={assertions.data?.items ?? []}
          scroll={{ x: 600 }}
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
                <Button type="link" onClick={() => setSelected(item)}>
                  {item.predicate}
                </Button>
              ),
            },
            { title: 'Status', dataIndex: 'status', render: (value) => <Tag>{value}</Tag> },
            { title: 'Evidence', render: (_, item) => item.evidence.length },
            { title: 'Active', render: (_, item) => (item.active ? 'Yes' : 'No') },
          ]}
        />
      </RemoteState>
      {selected && (
        <section className="surface panel">
          <h2>Assertion evidence</h2>
          <Tag>{selected.status}</Tag>
          <p>
            {selected.subjectEntityId} → {selected.predicate} → {selected.objectEntityId}
          </p>
          <p>Qualifiers: {JSON.stringify(selected.qualifiers ?? {})}</p>
          <SourceEvidence items={selected.evidence} />
          {canResearch(project, 'GRAPH_CURATE') && selected.active && selected.valid && (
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
      <Modal
        title="Apply restricted curation"
        open={open}
        destroyOnHidden
        footer={null}
        onCancel={() => setOpen(false)}
      >
        <Form
          form={form}
          layout="vertical"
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
              onChange={() => form.resetFields(['targetId', 'mergeTargetEntityId'])}
              options={curationActions.map((value) => ({
                value,
                label: actionLabels[value],
                disabled:
                  !can(project, 'GRAPH_VIEW') &&
                  !['ACCEPT_EXISTING_ASSERTION', 'WITHDRAW_ACCEPTED_ASSERTION'].includes(value),
              }))}
            />
          </Form.Item>
          <Form.Item label="Existing target" name="targetId" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={targets}
              loading={assertionAction ? targetAssertions.isFetching : graph.isFetching}
            />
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
              <Select options={nodes.map((item) => ({ value: item.id, label: item.label }))} />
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
        <RemoteState error={graph.error} />
        <RemoteState error={assertionAction ? targetAssertions.error : undefined} />
        <MutationFeedback error={action.error} />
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
