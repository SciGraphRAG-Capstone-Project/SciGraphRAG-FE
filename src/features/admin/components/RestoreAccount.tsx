import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Input, Modal, Space } from 'antd';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { adminApi, adminKeys } from '../api';
import { accountIdPattern } from '../validation';

export function RestoreAccount({
  targetId,
  label = 'Restore account',
}: {
  targetId?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ userId: string }>();
  const client = useQueryClient();
  const { message } = App.useApp();
  const restore = useMutation({
    mutationFn: ({ userId }: { userId: string }) => adminApi.restore(userId.trim()),
    onSuccess: async (user) => {
      void message.success(`${user.displayName} was restored as suspended.`);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin', 'users'] }),
        client.invalidateQueries({ queryKey: adminKeys.audit }),
      ]);
    },
  });
  useServerValidation(form, restore.error, ['userId']);
  return (
    <>
      <Button
        onClick={() => {
          restore.reset();
          form.setFieldsValue({ userId: targetId ?? '' });
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Modal
        title="Restore soft-deleted account"
        open={open}
        footer={null}
        onCancel={() => setOpen(false)}
        closable={!restore.isPending}
        mask={{ closable: !restore.isPending }}
        keyboard={!restore.isPending}
      >
        {restore.isSuccess ? (
          <>
            <Alert
              role="status"
              type="success"
              showIcon
              title={`${restore.data.displayName} was restored.`}
              description="The account is suspended. Review it in Accounts before deciding whether to activate it."
            />
            <Space className="form-actions">
              <Button onClick={() => setOpen(false)}>Done</Button>
              <Link to="/admin/users" onClick={() => setOpen(false)}>
                Review accounts
              </Link>
            </Space>
          </>
        ) : (
          <Form
            form={form}
            layout="vertical"
            disabled={restore.isPending}
            onFinish={(values) => restore.mutate(values)}
          >
            <Alert
              role="note"
              type="warning"
              showIcon
              title="Restored accounts stay suspended."
              description="Restoring an account does not activate it or transfer Project ownership."
            />
            <p>
              {targetId
                ? 'Review the selected account before restoring it.'
                : 'Use the account ID from Deleted accounts or a soft-deletion audit event.'}
            </p>
            <Form.Item
              label="Account ID"
              name="userId"
              rules={[
                { required: true },
                { pattern: accountIdPattern, message: 'Enter a valid account UUID.' },
              ]}
            >
              <Input
                readOnly={Boolean(targetId)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              />
            </Form.Item>
            <MutationFeedback error={restore.error} />
            <Space className="form-actions">
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={restore.isPending}>
                Restore as suspended
              </Button>
            </Space>
          </Form>
        )}
      </Modal>
    </>
  );
}
