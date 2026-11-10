import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Form, Input, Modal, Select, Space, Table } from 'antd';
import type { User } from '@/shared/api/types';
import { projectApi } from '@/features/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { adminApi } from '../api';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayLabel } from '@/shared/lib/presentation';
export function UserManagement() {
  const client = useQueryClient();
  const confirmMutation = useConfirmMutation();
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<User['status']>();
  const [selected, setSelected] = useState<User>();
  const [form] = Form.useForm<{ status: 'ACTIVE' | 'SUSPENDED'; reason: string }>();
  const users = useQuery({
    queryKey: ['admin', 'users', status, page],
    queryFn: () => adminApi.users(page, status),
  });
  const change = useMutation({
    mutationFn: (input: { status: 'ACTIVE' | 'SUSPENDED'; reason: string }) =>
      adminApi.status(selected!.id, input.status, input.reason),
    onSuccess: async () => {
      setSelected(undefined);
      form.resetFields();
      await client.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
  const remove = useMutation({
    mutationFn: adminApi.remove,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
  return (
    <div className="page-stack">
      <PageHeading
        title="Account administration"
        description="Account status and soft deletion are separate from Project membership and scientific authority."
      />
      <Select
        aria-label="Account status filter"
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(0);
        }}
        allowClear
        placeholder="All statuses"
        style={{ width: 260 }}
        options={['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'].map((value) => ({
          value,
          label: displayLabel(value),
        }))}
      />
      <MutationFeedback error={remove.error} />
      <RemoteState
        pending={users.isPending}
        error={users.error}
        retry={() => {
          void users.refetch();
        }}
      >
        <Table<User>
          className="surface"
          rowKey="id"
          dataSource={users.data?.items ?? []}
          scroll={{ x: 750 }}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: users.data?.page.totalElements ?? 0,
            showSizeChanger: false,
            onChange: (value) => setPage(value - 1),
          }}
          columns={[
            { title: 'Account', dataIndex: 'displayName' },
            { title: 'Email', dataIndex: 'email' },
            { title: 'System role', dataIndex: 'systemRole', render: displayLabel },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value) => <StatusTag value={value} />,
            },
            {
              title: 'Actions',
              render: (_, user) => (
                <Space wrap>
                  <Button
                    onClick={() => {
                      form.setFieldsValue({
                        status: user.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
                        reason: '',
                      });
                      change.reset();
                      setSelected(user);
                    }}
                  >
                    Change status
                  </Button>
                  <Button
                    danger
                    loading={remove.isPending}
                    onClick={() => {
                      void confirmMutation({
                        title: 'Soft-delete this account?',
                        content:
                          'All sessions are revoked. Project history, membership and research provenance are preserved. Ownership is not automatically transferred.',
                        okButtonProps: { danger: true },
                        onOk: () => remove.mutateAsync(user.id),
                      });
                    }}
                  >
                    Soft delete
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </RemoteState>
      <Modal
        title="Change account status"
        open={Boolean(selected)}
        destroyOnHidden
        footer={null}
        onCancel={() => setSelected(undefined)}
      >
        <Form form={form} layout="vertical" onFinish={(values) => change.mutate(values)}>
          <Form.Item label="Status" name="status" rules={[{ required: true }]}>
            <Select
              options={['ACTIVE', 'SUSPENDED'].map((value) => ({
                value,
                label: displayLabel(value),
              }))}
            />
          </Form.Item>
          <Form.Item
            label="Reason"
            name="reason"
            rules={[{ required: true, whitespace: true, max: 2000 }]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={change.isPending}>
            Update account status
          </Button>
        </Form>
        <MutationFeedback error={change.error} />
      </Modal>
    </div>
  );
}
export function DomainCatalog() {
  const query = useQuery({ queryKey: ['domains'], queryFn: projectApi.domains });
  return (
    <div className="page-stack">
      <PageHeading
        title="Scientific domain catalog"
        description="Approved research domains guide Project selection and scientific extraction."
      />
      <p className="inline-note">
        Browse scientific domains. Domain editing, ontology publication and recovery actions are not
        available yet.
      </p>
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table
          className="surface"
          rowKey="id"
          dataSource={query.data ?? []}
          pagination={false}
          scroll={{ x: 650 }}
          columns={[
            { title: 'Domain', dataIndex: 'name' },
            { title: 'Code', dataIndex: 'code' },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value) => <StatusTag value={value} />,
            },
            { title: 'Description', dataIndex: 'description' },
          ]}
        />
      </RemoteState>
    </div>
  );
}
