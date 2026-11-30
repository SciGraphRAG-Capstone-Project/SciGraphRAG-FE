import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Empty, Input, Select, Space, Table } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { Domain } from '@/shared/api/types';
import { flattenDomains } from '@/shared/api/types';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { StatusTag } from '@/shared/components/StatusTag';
import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { displayLabel } from '@/shared/lib/presentation';
import { adminApi, adminKeys } from '../api';
import { DomainForm } from './DomainForm';

export function DomainCatalog() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { message } = App.useApp();
  const confirm = useConfirmMutation();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Domain['status']>();
  const [editor, setEditor] = useState<Domain | 'new'>();
  const query = useQuery({ queryKey: adminKeys.domains, queryFn: adminApi.domains });
  async function invalidate() {
    await Promise.all([
      client.invalidateQueries({ queryKey: adminKeys.domains }),
      client.invalidateQueries({ queryKey: ['domains'] }),
      client.invalidateQueries({ queryKey: adminKeys.audit }),
    ]);
  }
  const change = useMutation({
    mutationFn: ({ id, next }: { id: string; next: Domain['status'] }) =>
      adminApi.domainStatus(id, next),
    onSuccess: invalidate,
  });
  const domains = flattenDomains(query.data ?? []);
  const names = new Map(domains.map((domain) => [domain.id, domain.name]));
  const filtered = domains.filter(
    (domain) =>
      (!status || domain.status === status) &&
      `${domain.name} ${domain.code}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="page-stack">
      <PageHeading
        title="Scientific domain catalog"
        description="Manage the research domains used for Project selection and scientific extraction."
        actions={
          <Button
            type="primary"
            icon={<PlusOutlined aria-hidden="true" />}
            onClick={() => setEditor('new')}
          >
            New domain
          </Button>
        }
      />
      <div className="admin-toolbar surface">
        <Input.Search
          aria-label="Search domains"
          placeholder="Search by name or code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
        />
        <Select
          aria-label="Domain status filter"
          value={status}
          onChange={setStatus}
          allowClear
          placeholder="All statuses"
          options={['DRAFT', 'ACTIVE', 'INACTIVE'].map((value) => ({
            value,
            label: displayLabel(value),
          }))}
        />
      </div>
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table<Domain>
          className="surface admin-domain-table"
          rowKey="id"
          dataSource={filtered}
          childrenColumnName="unusedChildren"
          locale={{
            emptyText: (
              <Empty
                description={
                  domains.length
                    ? 'No domains match these filters.'
                    : 'Create a domain to start organizing research.'
                }
              />
            ),
          }}
          scroll={{ x: 1000 }}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          columns={[
            {
              title: 'Domain',
              dataIndex: 'name',
              render: (name: string, domain) => (
                <div>
                  <Link to={`/admin/domains/${domain.id}/ontology`}>{name}</Link>
                  <div className="inline-note">{domain.description || 'No description'}</div>
                </div>
              ),
            },
            { title: 'Code', dataIndex: 'code' },
            {
              title: 'Parent',
              render: (_, domain) =>
                domain.parentId ? (names.get(domain.parentId) ?? domain.parentId) : 'Root domain',
            },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value: string) => <StatusTag value={value} />,
            },
            {
              title: 'Actions',
              render: (_, domain) => (
                <Space wrap>
                  <Button onClick={() => setEditor(domain)} aria-label={`Edit ${domain.name}`}>
                    Edit
                  </Button>
                  <Button onClick={() => navigate(`/admin/domains/${domain.id}/ontology`)}>
                    Manage ontology
                  </Button>
                  <Button
                    disabled={change.isPending}
                    onClick={() => {
                      const next = domain.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
                      void confirm({
                        title: `${next === 'ACTIVE' ? 'Activate' : 'Deactivate'} ${domain.name}?`,
                        content:
                          next === 'ACTIVE'
                            ? 'This domain becomes available for Project domain selection.'
                            : 'This domain stops being available for new Project domain selections. Existing research is preserved.',
                        onOk: () => change.mutateAsync({ id: domain.id, next }),
                      });
                    }}
                  >
                    {domain.status === 'ACTIVE'
                      ? 'Deactivate'
                      : domain.status === 'INACTIVE'
                        ? 'Reactivate'
                        : 'Activate'}
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </RemoteState>
      <p className="inline-note">
        Inactive domains retain their history. Domain deletion is not available.
      </p>
      {editor && (
        <DomainForm
          domain={editor === 'new' ? undefined : editor}
          domains={query.data ?? []}
          close={() => setEditor(undefined)}
          saved={async () => {
            setEditor(undefined);
            void message.success('Domain saved.');
            await invalidate();
          }}
        />
      )}
    </div>
  );
}
