import { useState } from 'react';
import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Collapse, Descriptions, Modal, Space, Table, Tag, Typography } from 'antd';
import type { ProcessingVersion } from '@/entities/paper/types';
import { canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { paperApi, paperKeys } from '../api';
import { PaperContent } from './PaperContent';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
export function PaperDetail() {
  const project = useProject();
  const { paperId = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const confirmMutation = useConfirmMutation();
  const [selectedVersion, setSelectedVersion] = useState<ProcessingVersion>();
  const paper = useQuery({
    queryKey: paperKeys.detail(project.id, paperId),
    queryFn: () => paperApi.detail(project.id, paperId),
  });
  const entry = useQuery({
    queryKey: paperKeys.libraryEntry(project.id, paperId),
    queryFn: ({ signal }) => paperApi.libraryEntry(project.id, paper.data!, signal),
    enabled: Boolean(paper.data),
  });
  const versions = useQuery({
    queryKey: paperKeys.versions(project.id, paperId),
    queryFn: () => paperApi.versions(project.id, paperId),
    enabled: Boolean(paper.data),
  });
  const reprocess = useCommand(
    (_input: void, key) => paperApi.reprocess(project.id, paperId, key),
    async () => {
      await client.invalidateQueries({ queryKey: paperKeys.versions(project.id, paperId) });
    },
  );
  const unlink = useMutation({
    mutationFn: () => paperApi.unlink(project.id, paperId),
    onSuccess: async () => {
      client.removeQueries({ queryKey: paperKeys.detail(project.id, paperId) });
      await client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
      navigate(`/projects/${project.id}/papers`);
    },
  });
  const item = paper.data;
  const source = entry.data;
  return (
    <RemoteState
      pending={paper.isPending}
      error={paper.error}
      retry={() => {
        void paper.refetch();
      }}
    >
      {item && (
        <div className="page-stack">
          <PageHeading
            title={item.title}
            description={`${item.authors?.join(', ') || 'Authors not provided'} · ${item.publicationYear ?? 'Year not provided'}`}
            actions={<Link to={`/projects/${project.id}/papers`}>Back to Library</Link>}
          />
          <section className="surface panel">
            <h2>Paper metadata</h2>
            <Descriptions
              column={{ xs: 1, md: 2 }}
              items={[
                { key: 'doi', label: 'DOI', children: item.doi || 'Not provided' },
                { key: 'arxiv', label: 'arXiv ID', children: item.arxivId || 'Not provided' },
                { key: 'venue', label: 'Venue', children: item.venue || 'Not provided' },
                { key: 'created', label: 'Created', children: displayDate(item.createdAt) },
                {
                  key: 'abstract',
                  label: 'Abstract',
                  span: 'filled',
                  children: item.abstract || 'Not provided',
                },
              ]}
            />
          </section>
          <section className="surface panel">
            <h2>Source and provenance</h2>
            <RemoteState
              pending={entry.isPending}
              error={entry.error}
              retry={() => {
                void entry.refetch();
              }}
            >
              {source ? (
                <>
                  <StatusTag value={source.status} />
                  {source.domainSoftWarning && (
                    <Alert
                      type="warning"
                      title="Domain relevance warning"
                      description={source.domainSoftWarning}
                    />
                  )}
                  <Descriptions
                    column={{ xs: 1, md: 2 }}
                    items={[
                      {
                        key: 'method',
                        label: 'Ingestion method',
                        children: displayLabel(source.provenance.ingestionMethod),
                      },
                      {
                        key: 'source',
                        label: 'Full-text source',
                        children: source.provenance.fullTextSource,
                      },
                      {
                        key: 'metadata',
                        label: 'Metadata source',
                        children: source.provenance.metadataSource,
                      },
                      {
                        key: 'retrieved',
                        label: 'Retrieved',
                        children: displayDate(source.provenance.retrievedAt),
                      },
                      {
                        key: 'sha',
                        label: 'SHA-256',
                        children: (
                          <details>
                            <summary>View checksum</summary>
                            <code className="break-text">{source.provenance.sha256}</code>
                          </details>
                        ),
                      },
                      {
                        key: 'rights',
                        label: 'Access level',
                        children: (
                          <Tag>{displayLabel(source.provenance.accessLevel ?? 'UNKNOWN')}</Tag>
                        ),
                      },
                      {
                        key: 'basis',
                        label: 'Rights basis',
                        children: source.provenance.rightsBasis,
                      },
                      {
                        key: 'terms',
                        label: 'Policy checked',
                        children: displayDate(source.provenance.termsCheckedAt),
                      },
                    ]}
                  />
                  <PaperContent item={source} />
                </>
              ) : (
                <Alert type="info" title="This Paper is not linked in the current Library." />
              )}
            </RemoteState>
          </section>
          <section className="surface panel">
            <h2>Processing history</h2>
            <RemoteState pending={versions.isPending} error={versions.error}>
              <Table
                rowKey="id"
                dataSource={versions.data ?? []}
                pagination={false}
                scroll={{ x: 680 }}
                columns={[
                  {
                    title: 'Version',
                    dataIndex: 'versionNumber',
                    render: (value, version) => (
                      <div className="processing-version-cell">
                        <strong>Version {value}</strong>
                        <span>
                          {version.previousProcessingVersionId
                            ? 'Reprocessed version'
                            : 'Initial processing'}
                        </span>
                      </div>
                    ),
                  },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    render: (value) => <StatusTag value={value} />,
                  },
                  { title: 'Started', dataIndex: 'createdAt', render: displayDate },
                  {
                    title: 'Processing time',
                    dataIndex: 'durationSeconds',
                    render: (value, version) =>
                      value === undefined
                        ? version.status === 'QUEUED'
                          ? 'Waiting to start'
                          : 'In progress'
                        : formatDuration(value),
                  },
                  {
                    title: '',
                    render: (_, version) => (
                      <Button type="link" onClick={() => setSelectedVersion(version)}>
                        View details
                      </Button>
                    ),
                  },
                ]}
              />
            </RemoteState>
            <p className="muted">
              Reprocessing preserves canonical identity and does not rebuild the graph.
            </p>
            <Space wrap>
              {canResearch(project, 'PAPER_REPROCESS') && (
                <Button loading={reprocess.isPending} onClick={() => reprocess.mutate()}>
                  Reprocess paper
                </Button>
              )}
              {project.currentMembership.role === 'OWNER' &&
                canResearch(project, 'PAPER_UNLINK') && (
                  <Button
                    danger
                    loading={unlink.isPending}
                    onClick={() => {
                      void confirmMutation({
                        title: 'Unlink this Paper?',
                        content:
                          'The current Library link is removed. Historical builds, evidence and provenance remain. Re-adding requires fresh ingestion.',
                        onOk: () => unlink.mutateAsync(),
                      });
                    }}
                  >
                    Unlink paper
                  </Button>
                )}
            </Space>
            <MutationFeedback
              error={reprocess.error ?? unlink.error}
              success={reprocess.isSuccess && 'Reprocessing accepted.'}
            />
          </section>
          <ProcessingVersionModal
            value={selectedVersion}
            versions={versions.data ?? []}
            onClose={() => setSelectedVersion(undefined)}
          />
        </div>
      )}
    </RemoteState>
  );
}

function ProcessingVersionModal({
  value,
  versions,
  onClose,
}: {
  value?: ProcessingVersion;
  versions: ProcessingVersion[];
  onClose: () => void;
}) {
  if (!value) return null;
  const previous = versions.find((version) => version.id === value.previousProcessingVersionId);
  const status = processingStatus(value.status);
  const qualityItems = [
    ...(value.language
      ? [{ key: 'language', label: 'Detected language', children: displayLanguage(value.language) }]
      : []),
    ...(value.machineReadable !== undefined && value.machineReadable !== null
      ? [
          {
            key: 'machine-readable',
            label: 'PDF text',
            children: value.machineReadable
              ? 'Machine-readable text detected'
              : 'OCR or image-based extraction required',
          },
        ]
      : []),
    {
      key: 'issues',
      label: 'Quality checks',
      children: value.issueCodes.length ? (
        <Space size={[4, 4]} wrap>
          {value.issueCodes.map((issue) => (
            <Tag color="orange" key={issue}>
              {displayLabel(issue)}
            </Tag>
          ))}
        </Space>
      ) : (
        'Completed without reported warnings'
      ),
    },
  ];
  return (
    <Modal
      className="processing-version-modal"
      title={
        <div className="processing-version-title">
          <span>Processing version {value.versionNumber}</span>
          <small>
            {previous ? `Reprocessed from version ${previous.versionNumber}` : 'Initial processing'}
          </small>
        </div>
      }
      open
      footer={null}
      width={820}
      onCancel={onClose}
    >
      <Alert showIcon type={status.type} title={status.title} description={status.description} />

      <section className="processing-version-section">
        <h3>Run summary</h3>
        <Descriptions
          size="small"
          column={{ xs: 1, sm: 2 }}
          items={[
            {
              key: 'pipeline',
              label: 'Processing pipeline',
              children: value.configurationId ? 'Recorded for this version' : 'Not recorded',
            },
            {
              key: 'duration',
              label: 'Total processing time',
              children:
                value.durationSeconds === undefined
                  ? value.status === 'QUEUED'
                    ? 'Waiting to start'
                    : 'In progress'
                  : formatDuration(value.durationSeconds),
            },
            { key: 'started', label: 'Started', children: displayDate(value.createdAt) },
            {
              key: 'completed',
              label: 'Completed',
              children: value.completedAt ? displayDate(value.completedAt) : 'Not completed yet',
            },
          ]}
        />
      </section>

      <section className="processing-version-section">
        <h3>Generated outputs</h3>
        <div className="processing-output-grid">
          <ProcessingOutput
            title="Parsed document"
            description="Structured text extracted from the source PDF."
            available={value.parseArtifact.available}
          />
          <ProcessingOutput
            title="Searchable chunks"
            description="Content prepared for graph building and evidence retrieval."
            available={value.chunkArtifact.available}
          />
        </div>
      </section>

      <section className="processing-version-section">
        <h3>Processing quality</h3>
        <Descriptions size="small" column={1} items={qualityItems} />
      </section>

      <Collapse
        className="processing-technical-details"
        size="small"
        items={[
          {
            key: 'technical',
            label: 'Technical details',
            children: (
              <Descriptions
                size="small"
                column={1}
                items={[
                  {
                    key: 'job',
                    label: 'Processing job ID',
                    children: <CopyableTechnicalValue value={value.jobId} />,
                  },
                  {
                    key: 'source',
                    label: 'Source ID',
                    children: <CopyableTechnicalValue value={value.sourceId} />,
                  },
                  {
                    key: 'input',
                    label: 'Input checksum',
                    children: <CopyableTechnicalValue value={value.inputSha256} />,
                  },
                  ...(value.parseArtifact.sha256
                    ? [
                        {
                          key: 'parse-checksum',
                          label: 'Parsed document checksum',
                          children: <CopyableTechnicalValue value={value.parseArtifact.sha256} />,
                        },
                      ]
                    : []),
                  ...(value.chunkArtifact.sha256
                    ? [
                        {
                          key: 'chunk-checksum',
                          label: 'Search chunks checksum',
                          children: <CopyableTechnicalValue value={value.chunkArtifact.sha256} />,
                        },
                      ]
                    : []),
                ]}
              />
            ),
          },
        ]}
      />
    </Modal>
  );
}

function ProcessingOutput({
  title,
  description,
  available,
}: {
  title: string;
  description: string;
  available: boolean;
}) {
  return (
    <div className="processing-output-card">
      <div>
        <strong>{title}</strong>
        <Tag color={available ? 'green' : 'default'}>{available ? 'Generated' : 'Pending'}</Tag>
      </div>
      <span>{description}</span>
    </div>
  );
}

function CopyableTechnicalValue({ value }: { value: string }) {
  return (
    <Typography.Text className="processing-technical-value" code copyable={{ text: value }}>
      {value}
    </Typography.Text>
  );
}

function processingStatus(status: ProcessingVersion['status']): {
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description: string;
} {
  switch (status) {
    case 'READY':
      return {
        type: 'success',
        title: 'Processing completed',
        description: 'The paper is ready for graph building, search, and evidence retrieval.',
      };
    case 'PARTIAL':
      return {
        type: 'warning',
        title: 'Processing completed with warnings',
        description: 'The available outputs can be used, but review the quality checks below.',
      };
    case 'FAILED':
      return {
        type: 'error',
        title: 'Processing failed',
        description: 'Required outputs were not generated. Reprocess the paper to try again.',
      };
    case 'RUNNING':
      return {
        type: 'info',
        title: 'Processing in progress',
        description: 'The source PDF is being parsed and prepared for research workflows.',
      };
    default:
      return {
        type: 'info',
        title: 'Waiting to process',
        description: 'This version is queued and will start when a worker is available.',
      };
  }
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return remaining ? `${minutes} min ${remaining} sec` : `${minutes} min`;
}

function displayLanguage(language: string) {
  const names: Record<string, string> = {
    en: 'English',
    vi: 'Vietnamese',
    und: 'Not determined',
  };
  return names[language.toLowerCase()] ?? language;
}
