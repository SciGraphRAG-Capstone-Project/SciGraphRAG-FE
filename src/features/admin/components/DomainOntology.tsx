import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Empty, Form, Input, Space, Table } from 'antd';
import { ArrowLeftOutlined, PlusOutlined } from '@ant-design/icons';
import { flattenDomains } from '@/shared/api/types';
import { ApiError } from '@/shared/api/client';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { StatusTag } from '@/shared/components/StatusTag';
import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { adminApi, adminKeys } from '../api';
import type { DomainOntology as Ontology, OntologyType } from '../types';
import { OntologyForm } from './OntologyForm';

export function DomainOntology() {
  const { domainId = '' } = useParams();
  const client = useQueryClient();
  const { message } = App.useApp();
  const confirm = useConfirmMutation();
  const [version, setVersion] = useState<string>();
  const [lookup] = Form.useForm<{ version: string }>();
  const [editor, setEditor] = useState<Ontology | 'new'>();
  const domains = useQuery({ queryKey: adminKeys.domains, queryFn: adminApi.domains });
  const releases = useQuery({
    queryKey: [...adminKeys.ontology(domainId), { list: true }],
    queryFn: () => adminApi.releases(domainId),
  });
  const query = useQuery({
    queryKey: [...adminKeys.ontology(domainId), version],
    queryFn: () => adminApi.ontology(domainId, version),
    retry: false,
  });
  const ontology = query.data;
  async function invalidate() {
    await Promise.all([
      client.invalidateQueries({ queryKey: adminKeys.ontology(domainId) }),
      client.invalidateQueries({ queryKey: adminKeys.audit }),
    ]);
  }
  const operation = useMutation({
    mutationFn: async (action: 'publish' | 'delete' | 'PUBLISHED' | 'INACTIVE') => {
      if (action === 'delete') return adminApi.deleteRelease(domainId, ontology!.releaseVersion);
      if (action === 'publish') return adminApi.publishRelease(domainId, ontology!.releaseVersion);
      return adminApi.releaseStatus(domainId, ontology!.releaseVersion, action);
    },
    onSuccess: async (_result, action) => {
      if (action === 'delete') {
        setVersion(undefined);
        lookup.resetFields();
      }
      void message.success(action === 'delete' ? 'Draft deleted.' : 'Ontology release updated.');
      await invalidate();
    },
  });
  function transition(action: 'publish' | 'delete' | 'PUBLISHED' | 'INACTIVE') {
    const title =
      action === 'publish'
        ? 'Publish this ontology release?'
        : action === 'delete'
          ? 'Delete this draft?'
          : action === 'INACTIVE'
            ? 'Deactivate this release?'
            : 'Reactivate this release?';
    void confirm({
      title,
      content:
        action === 'publish'
          ? 'The entity and relation definitions become immutable. Create a new release for future changes.'
          : action === 'delete'
            ? 'This removes the unpublished draft and its type definitions.'
            : 'The release definitions and scientific history are preserved.',
      okButtonProps: { danger: action === 'delete' },
      onOk: () => operation.mutateAsync(action),
    });
  }
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  const domain = flattenDomains(domains.data ?? []).find((item) => item.id === domainId);
  return (
    <div className="page-stack">
      <Link to="/admin/domains">
        <ArrowLeftOutlined aria-hidden="true" /> Back to domains
      </Link>
      <PageHeading
        title="Domain ontology"
        description={
          domain
            ? `${domain.name} · ${domain.code}`
            : 'Inspect and manage versioned entity and relation definitions.'
        }
        actions={
          <Button
            type="primary"
            icon={<PlusOutlined aria-hidden="true" />}
            onClick={() => setEditor('new')}
          >
            New draft
          </Button>
        }
      />
      <Card title="Release history">
        <RemoteState
          pending={releases.isPending}
          error={releases.error}
          retry={() => {
            void releases.refetch();
          }}
        >
          <Table<Ontology>
            rowKey="releaseVersion"
            dataSource={releases.data ?? []}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            locale={{ emptyText: 'No ontology releases yet.' }}
            columns={[
              {
                title: 'Version',
                dataIndex: 'releaseVersion',
                render: (value: string) => (
                  <Button
                    type="link"
                    onClick={() => {
                      setVersion(value);
                      lookup.setFieldsValue({ version: value });
                    }}
                  >
                    {value}
                  </Button>
                ),
              },
              {
                title: 'Status',
                dataIndex: 'releaseStatus',
                render: (value: string) => <StatusTag value={value} />,
              },
            ]}
          />
        </RemoteState>
      </Card>
      <Form
        form={lookup}
        layout="inline"
        className="admin-toolbar surface"
        onFinish={({ version: value }) => setVersion(value.trim())}
      >
        <Form.Item
          name="version"
          label="Release version"
          rules={[{ required: true, whitespace: true, max: 100 }]}
        >
          <Input maxLength={100} placeholder="Enter a version" />
        </Form.Item>
        <Button htmlType="submit" loading={query.isFetching}>
          Load release
        </Button>
        <Button
          onClick={() => {
            if (version === undefined) void query.refetch();
            else setVersion(undefined);
            lookup.resetFields();
          }}
        >
          Latest release
        </Button>
      </Form>
      {notFound ? (
        <div className="surface admin-empty">
          <Empty
            description={
              version
                ? `Release “${version}” was not found.`
                : 'No ontology release is available for this domain.'
            }
          />
          <p>Create a draft or load another release version.</p>
        </div>
      ) : (
        <RemoteState
          pending={query.isPending}
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        >
          {ontology && (
            <>
              <Card
                title={
                  <Space wrap>
                    <span>Release {ontology.releaseVersion}</span>
                    <StatusTag value={ontology.releaseStatus} />
                  </Space>
                }
              >
                <Space wrap>
                  {ontology.releaseStatus === 'DRAFT' ? (
                    <>
                      <Button disabled={operation.isPending} onClick={() => setEditor(ontology)}>
                        Edit draft
                      </Button>
                      <Button
                        type="primary"
                        disabled={operation.isPending}
                        onClick={() => transition('publish')}
                      >
                        Publish release
                      </Button>
                      <Button
                        danger
                        disabled={operation.isPending}
                        onClick={() => transition('delete')}
                      >
                        Delete draft
                      </Button>
                    </>
                  ) : (
                    <Button
                      disabled={operation.isPending}
                      onClick={() =>
                        transition(
                          ontology.releaseStatus === 'PUBLISHED' ? 'INACTIVE' : 'PUBLISHED',
                        )
                      }
                    >
                      {ontology.releaseStatus === 'PUBLISHED'
                        ? 'Deactivate release'
                        : 'Reactivate release'}
                    </Button>
                  )}
                </Space>
                {ontology.releaseStatus !== 'DRAFT' && (
                  <p className="inline-note">
                    Published type definitions are read-only. Create a new draft to make changes.
                  </p>
                )}
              </Card>
              {(['entityTypes', 'relationTypes'] as const).map((key) => (
                <Card key={key} title={key === 'entityTypes' ? 'Entity types' : 'Relation types'}>
                  <Table<OntologyType>
                    rowKey="id"
                    dataSource={ontology[key]}
                    pagination={false}
                    scroll={{ x: 600 }}
                    columns={[
                      { title: 'Code', dataIndex: 'code' },
                      { title: 'Name', dataIndex: 'name' },
                      {
                        title: 'Description',
                        dataIndex: 'description',
                        render: (value?: string) => value || '—',
                      },
                      {
                        title: 'Status',
                        dataIndex: 'status',
                        render: (value: string) => <StatusTag value={value} />,
                      },
                    ]}
                  />
                </Card>
              ))}
            </>
          )}
        </RemoteState>
      )}
      {editor && (
        <OntologyForm
          domainId={domainId}
          ontology={editor === 'new' ? undefined : editor}
          close={() => setEditor(undefined)}
          saved={async (result) => {
            setEditor(undefined);
            setVersion(result.releaseVersion);
            lookup.setFieldsValue({ version: result.releaseVersion });
            client.setQueryData([...adminKeys.ontology(domainId), result.releaseVersion], result);
            void message.success('Ontology draft saved.');
            await invalidate();
          }}
        />
      )}
      <Alert
        role="note"
        type="info"
        showIcon
        title="Ontology management does not rebuild a Project graph or change Project permissions."
      />
    </div>
  );
}
