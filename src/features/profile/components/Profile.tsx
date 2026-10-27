import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Button, Descriptions, Form, Input, Modal, Space, Tag } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';
import { usePreviewProfile } from '@/entities/profile';

export function Profile() {
  const { profile, setProfile } = usePreviewProfile();
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState('');
  const [signOut, setSignOut] = useState(false);
  return (
    <PreviewPage
      title="Your profile"
      description="Your identity, account details, and research preferences."
    >
      <div className="split-grid">
        <section className="surface panel">
          <div className="panel-header">
            <Space size={16}>
              <Avatar size={56} icon={<UserOutlined />} />
              <div>
                <h2>{profile.name}</h2>
                <Tag color="green">Active</Tag>
                <Tag>Researcher</Tag>
              </div>
            </Space>
          </div>
          <Form
            layout="vertical"
            initialValues={profile}
            onFinish={(values: { name: string; bio?: string }) => {
              setProfile((current) => ({
                ...current,
                name: values.name.trim(),
                bio: values.bio?.trim() ?? '',
              }));
              setFeedback('Profile updated in this preview. Your account has not changed.');
            }}
            onValuesChange={() => setFeedback('')}
          >
            <Form.Item
              name="name"
              label="Display name"
              rules={[{ required: true, whitespace: true, message: 'Enter your display name.' }]}
            >
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item label="Email">
              <Input readOnly value={profile.email} />
            </Form.Item>
            <Form.Item name="bio" label="Research bio">
              <Input.TextArea rows={3} maxLength={500} showCount />
            </Form.Item>
            <Button type="primary" htmlType="submit">
              Preview profile changes
            </Button>
          </Form>
        </section>
        <aside className="page-stack">
          <section className="surface panel">
            <h2>Account overview</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'email', label: 'Email verification', children: 'Verified sample account' },
                { key: 'role', label: 'System role', children: 'Researcher' },
                { key: 'joined', label: 'Joined', children: 'October 2026' },
              ]}
            />
            <p className="muted small">
              Project permissions depend on your membership in each project.
            </p>
            <Link to="/billing/subscription">Manage your subscription →</Link>
          </section>
          <section className="surface panel">
            <h2>Session</h2>
            <p className="muted">
              Preview the sign-out confirmation and return to the sign-in screen.
            </p>
            <Button onClick={() => setSignOut(true)}>Sign out preview</Button>
          </section>
        </aside>
      </div>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title="Leave the demo workspace?"
        open={signOut}
        onCancel={() => setSignOut(false)}
        footer={
          <Space>
            <Button onClick={() => setSignOut(false)}>Stay here</Button>
            <Button type="primary" onClick={() => navigate('/login')}>
              Go to sign in
            </Button>
          </Space>
        }
      >
        <p>This opens the sign-in preview. No authenticated session exists in this demo.</p>
      </Modal>
    </PreviewPage>
  );
}
