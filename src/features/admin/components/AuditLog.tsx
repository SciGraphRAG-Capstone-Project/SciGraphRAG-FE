import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Form, Input, Space, Table, Typography } from 'antd';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
import { adminApi, adminKeys } from '../api';
import type { AuditEvent, AuditFilters } from '../types';
import { accountIdPattern } from '../validation';
import { RestoreAccount } from './RestoreAccount';

export function AuditLog() {
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get('page'));
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const filters: AuditFilters = {
    action: params.get('action') || undefined,
    targetType: params.get('targetType') || undefined,
    targetId: params.get('targetId') || undefined,
  };
  const validTarget = !filters.targetId || accountIdPattern.test(filters.targetId);
  const [form] = Form.useForm<AuditFilters>();
  useEffect(() => {
    form.setFieldsValue({
      action: params.get('action') ?? '',
      targetType: params.get('targetType') ?? '',
      targetId: params.get('targetId') ?? '',
    });
  }, [form, params]);
  const query = useQuery({
    queryKey: [...adminKeys.audit, filters, page],
    queryFn: () => adminApi.audit(page, filters),
    enabled: validTarget,
  });
  function apply(values: AuditFilters, nextPage = 0) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(values))
      if (value?.trim()) next.set(key, value.trim());
    if (nextPage) next.set('page', String(nextPage));
    setParams(next);
  }
  return (
    <div className="page-stack">
      <PageHeading
        title="Audit log"
        description="Review recorded administration actions, their actors and affected resources."
        actions={
          <Button
            aria-label="Refresh audit log"
            onClick={() => {
              void query.refetch();
            }}
            disabled={!validTarget}
            loading={query.isFetching}
          >
            Refresh audit log
          </Button>
        }
      />
      <Form
        form={form}
        layout="vertical"
        className="surface admin-filter-form"
        initialValues={filters}
        onFinish={(values) => apply(values)}
      >
        <div className="admin-form-grid">
          <Form.Item name="action" label="Action" rules={[{ max: 120 }]}>
            <Input maxLength={120} placeholder="For example, USER_SOFT_DELETED" allowClear />
          </Form.Item>
          <Form.Item name="targetType" label="Target type" rules={[{ max: 80 }]}>
            <Input maxLength={80} placeholder="For example, USER" allowClear />
          </Form.Item>
          <Form.Item
            name="targetId"
            label="Target ID"
            rules={[{ pattern: accountIdPattern, message: 'Enter a valid target UUID.' }]}
          >
            <Input placeholder="Resource UUID" allowClear />
          </Form.Item>
        </div>
        <Space>
          <Button type="primary" htmlType="submit">
            Apply filters
          </Button>
          <Button
            onClick={() => {
              form.resetFields();
              setParams({});
            }}
          >
            Clear filters
          </Button>
        </Space>
      </Form>
      {!validTarget ? (
        <p role="alert">
          The target ID in this URL is invalid. Clear the filters or enter a valid UUID.
        </p>
      ) : (
        <RemoteState
          pending={query.isPending}
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        >
          <Table<AuditEvent>
            className="surface"
            rowKey="id"
            dataSource={query.data?.items ?? []}
            scroll={{ x: 1100 }}
            pagination={{
              current: page + 1,
              pageSize: 20,
              total: query.data?.totalElements ?? 0,
              showSizeChanger: false,
              onChange: (value) => apply(filters, value - 1),
            }}
            locale={{ emptyText: 'No audit events match these filters.' }}
            columns={[
              { title: 'Time', dataIndex: 'createdAt', render: displayDate, width: 160 },
              {
                title: 'Action',
                dataIndex: 'action',
                render: (value: string) => <span title={value}>{displayLabel(value)}</span>,
              },
              {
                title: 'Actor',
                render: (_, event) =>
                  event.actorUserId ? (
                    <Typography.Text copyable={{ text: event.actorUserId }} className="break-text">
                      Copy actor reference
                    </Typography.Text>
                  ) : (
                    'System / not recorded'
                  ),
              },
              {
                title: 'Target',
                render: (_, event) => (
                  <div>
                    {event.targetType ? displayLabel(event.targetType) : 'Not recorded'}
                    {event.targetId && (
                      <div>
                        <Typography.Text copyable={{ text: event.targetId }} className="break-text">
                          Copy target reference
                        </Typography.Text>
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Reason',
                dataIndex: 'reason',
                render: (value?: string) => <span className="break-text">{value || '—'}</span>,
              },
              {
                title: 'Follow-up',
                render: (_, event) =>
                  event.action === 'USER_SOFT_DELETED' &&
                  event.targetType === 'USER' &&
                  event.targetId ? (
                    <RestoreAccount targetId={event.targetId} />
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        </RemoteState>
      )}
      <p className="inline-note">
        A historical deletion event may refer to an account that has already been restored. The
        server checks the current account state.
      </p>
    </div>
  );
}
