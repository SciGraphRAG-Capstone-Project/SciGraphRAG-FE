import { useState } from 'react';
import { Alert, Avatar, Button, Form, Input, Modal, Select, Table, Tag } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { PageHeading } from '@/shared/components/PageHeading';
import {
  accountStatusOptions,
  demoUsers,
  roleLabels,
  roleOptions,
  statusColors,
  statusLabels,
  type DemoUser,
} from '../model/demo';
import '../admin.css';

export function UserManagement() {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<DemoUser | null>(null);
  const [previewed, setPreviewed] = useState(false);
  const normalizedSearch = search.trim().toLowerCase();
  const users = demoUsers.filter((user) =>
    `${user.name} ${user.email} ${user.role} ${roleLabels[user.role]}`
      .toLowerCase()
      .includes(normalizedSearch),
  );
  return (
    <div className="page-stack admin-page">
      <PageHeading
        title="User management"
        description="Manage account access while keeping research history intact."
        actions={<Tag>Sample accounts</Tag>}
      />
      <div className="surface">
        <div className="table-toolbar">
          <span className="muted">{users.length} accounts</span>
          <Input
            aria-label="Search users"
            prefix={<SearchOutlined />}
            placeholder="Search name, email, or role"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={{ maxWidth: 330 }}
          />
        </div>
        <Table<DemoUser>
          rowKey="id"
          dataSource={users}
          pagination={false}
          scroll={{ x: 790 }}
          locale={{ emptyText: 'No accounts match your search' }}
          columns={[
            {
              title: 'User',
              key: 'user',
              render: (_, user) => (
                <div className="admin-person">
                  <Avatar style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    {user.name
                      .split(' ')
                      .map((part) => part[0])
                      .join('')}
                  </Avatar>
                  <div>
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
              ),
            },
            {
              title: 'Account role',
              dataIndex: 'role',
              render: (role: DemoUser['role']) => roleLabels[role],
            },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (status: DemoUser['status']) => (
                <Tag color={statusColors[status]}>{statusLabels[status]}</Tag>
              ),
            },
            { title: 'Joined', dataIndex: 'joined' },
            {
              title: '',
              key: 'action',
              render: (_, user) => (
                <Button
                  aria-label={`Edit ${user.name}`}
                  onClick={() => {
                    setSelected(user);
                    setPreviewed(false);
                  }}
                >
                  Edit
                </Button>
              ),
            },
          ]}
        />
        <p className="admin-table-note">
          Account roles are separate from project membership. Curator is a project role.
        </p>
      </div>
      <Modal
        title="Edit user"
        open={selected !== null}
        onCancel={() => setSelected(null)}
        footer={null}
        destroyOnHidden
      >
        {selected && (
          <div className="page-stack">
            <div>
              <h2>{selected.name}</h2>
              <p className="muted">{selected.email}</p>
            </div>
            <Form
              key={selected.id}
              layout="vertical"
              initialValues={{ role: selected.role, status: selected.status }}
              onFinish={() => setPreviewed(true)}
              onValuesChange={() => setPreviewed(false)}
            >
              <div className="admin-form-row">
                <Form.Item label="Account role" name="role">
                  <Select options={roleOptions} />
                </Form.Item>
                <Form.Item label="Account status" name="status">
                  <Select options={accountStatusOptions} />
                </Form.Item>
              </div>
              <Form.Item
                label="Reason for change"
                name="reason"
                rules={[
                  { required: true, whitespace: true, message: 'Enter a reason for this change.' },
                ]}
              >
                <Input.TextArea
                  rows={3}
                  maxLength={500}
                  placeholder="Explain the intended account change"
                />
              </Form.Item>
              <p className="muted small">
                This is a design preview. Changes do not affect accounts or project access.
              </p>
              <Button type="primary" htmlType="submit">
                Preview changes
              </Button>
              {previewed && (
                <Alert
                  className="admin-feedback"
                  type="info"
                  title="Preview only. No user was updated."
                  showIcon
                />
              )}
            </Form>
          </div>
        )}
      </Modal>
    </div>
  );
}
