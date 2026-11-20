import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal, Select, Space, Table, Tabs } from 'antd';
import type { User } from '@/shared/api/types';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { adminApi } from '../api';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayLabel } from '@/shared/lib/presentation';
import { RestoreAccount } from './RestoreAccount';
export function UserManagement() {
  const client = useQueryClient();
  const confirmMutation = useConfirmMutation();
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<User['status']>();
  const [view, setView] = useState('current');
  const deleted = view === 'deleted';
  const [selected, setSelected] = useState<User>();
  const [form] = Form.useForm<{ status: 'ACTIVE' | 'SUSPENDED'; reason: string }>();
  const users = useQuery({
    queryKey: ['admin', 'users', view, status, page],
    queryFn: () => (deleted ? adminApi.deletedUsers(page) : adminApi.users(page, status)),
  });
  const change = useMutation({
    mutationFn: (input: { status: 'ACTIVE' | 'SUSPENDED'; reason: string }) =>
      adminApi.status(selected!.id, input.status, input.reason),
    onSuccess: async () => {
      setSelected(undefined);
      form.resetFields();
      await client.invalidateQueries({ queryKey: ['admin', 'users'] });
      await client.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
  const remove = useMutation({
    mutationFn: adminApi.remove,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['admin', 'users'] });
      await client.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
  return (
    <div className="page-stack">
      <PageHeading
        title="Account administration"
        description="Account status and soft deletion are separate from Project membership and scientific authority."
        actions={
          <Space wrap>
            <Link to="/admin/audit?action=USER_SOFT_DELETED&targetType=USER">Deletion history</Link>
            <RestoreAccount />
          </Space>
        }
      />
      <Tabs
        activeKey={view}
        onChange={(value) => {
          setView(value);
          setPage(0);
        }}
        items={[
          { key: 'current', label: 'Current accounts' },
          { key: 'deleted', label: 'Deleted accounts' },
        ]}
      />
      {deleted ? (
        <Alert
          type="info"
          showIcon
          title="Restored accounts remain suspended until an administrator activates them."
        />
      ) : (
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
      )}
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
              render: (_, user) =>
                deleted ? (
                  <RestoreAccount targetId={user.id} />
                ) : (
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
