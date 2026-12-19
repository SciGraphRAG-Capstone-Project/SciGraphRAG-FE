import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Descriptions, Space, Steps, Table, Timeline } from 'antd';
import { canResearch } from '@/entities/project/types';
import { paperBuildReady, paperProcessing, type ProjectPaper } from '@/entities/paper/types';
import { useProject } from '@/entities/project';
import { paperApi, paperKeys, PaperReadiness } from '@/features/paper';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { RecordedValue } from '@/shared/components/RecordedValue';
import { useCommand } from '@/shared/hooks/useCommand';
import { ApiError } from '@/shared/api/client';
import { jobApi, jobKeys } from '../api';
import { buildTerminal, type BuildInput, type BuildPaper, type GraphBuild } from '../types';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
export function GraphBuilds() {
  const project = useProject();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { message, modal } = App.useApp();
  const [page, setPage] = useState(0);
  const [paperPage, setPaperPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const allowed =
    project.currentMembership.role === 'OWNER' && canResearch(project, 'GRAPH_BUILD_INITIATE');
  const active = useQuery({
    queryKey: jobKeys.active(project.id),
    queryFn: () => jobApi.active(project.id),
    enabled: allowed,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const builds = useQuery({
    queryKey: jobKeys.builds(project.id, page),
    queryFn: () => jobApi.builds(project.id, page),
    refetchInterval: (q) =>
      q.state.dataUpdateCount < 150 &&
      q.state.data?.items.some((build) => !buildTerminal(build.status))
        ? 3000
        : false,
    refetchIntervalInBackground: false,
  });
  const papers = useQuery({
    queryKey: paperKeys.list(project.id, paperPage),
    queryFn: () => paperApi.list(project.id, paperPage),
    enabled: allowed,
    refetchInterval: (q) =>
      q.state.dataUpdateCount < 150 &&
      q.state.data?.items.some((item) => paperProcessing(item.status))
        ? 2000
        : false,
    refetchIntervalInBackground: false,
  });
  const start = useCommand(
    (input: BuildInput, key) => jobApi.start(project.id, input, key),
    async (result) => {
      await client.invalidateQueries({ queryKey: ['project', project.id, 'builds'] });
      navigate(`/projects/${project.id}/builds/${result.graphBuild.id}`);
    },
  );
  const activate = useCommand(
    (buildId: string) => jobApi.activate(project.id, buildId),
    async () => {
      await client.invalidateQueries({ queryKey: ['project', project.id, 'builds'] });
      await client.invalidateQueries({ queryKey: ['project', project.id, 'graph'] });
      void message.success('Active graph changed successfully.');
    },
  );
  return (
    <div className="page-stack">
      <PageHeading
        title="Graph builds"
        description="Turn selected, processed papers into a connected research graph."
      />
      <p className="inline-note">
        A new graph becomes active after all mandatory checks pass. Your previous active graph
        remains available during a rebuild or after failure.
      </p>
      <RemoteState
        pending={builds.isPending}
        error={builds.error}
        retry={() => {
          void builds.refetch();
        }}
      >
        <Table<GraphBuild>
          className="surface"
          rowKey="id"
          dataSource={builds.data?.items ?? []}
          pagination={{
            current: page + 1,
            total: builds.data?.page.totalElements ?? 0,
            pageSize: 20,
            showSizeChanger: false,
            onChange: (value) => setPage(value - 1),
          }}
          columns={[
            {
              title: 'Build',
              render: (_, build) => (
                <Link to={`/projects/${project.id}/builds/${build.id}`}>
                  Build {build.buildNumber}
                </Link>
              ),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value) => <StatusTag value={value} />,
            },
            { title: 'Selected papers', render: (_, build) => build.paperIds.length },
            { title: 'Started', dataIndex: 'createdAt', render: displayDate },
            {
              title: 'Completed',
              dataIndex: 'completedAt',
              render: (value) => (value ? displayDate(value) : 'In progress'),
            },
            { title: 'Active graph', render: (_, build) => (build.active ? 'Yes' : 'No') },
            {
              title: '',
              render: (_, build) =>
                allowed && !build.active && build.status === 'SUPERSEDED' ? (
                  <Button
                    size="small"
                    loading={activate.isPending && activate.variables === build.id}
                    onClick={() =>
                      modal.confirm({
                        title: `Make build ${build.buildNumber} active?`,
                        content:
                          'Graph search, research chat and curation will use this build. The current active build remains available as read-only history.',
                        okText: 'Make active',
                        onOk: () => activate.mutateAsync(build.id),
                      })
                    }
                  >
                    Make active
                  </Button>
                ) : null,
            },
          ]}
        />
      </RemoteState>
      <MutationFeedback error={activate.error} />
      {allowed && (
        <section className="surface panel">
          <h2>Select Papers for a Full Build</h2>
          <RemoteState
            pending={active.isPending || papers.isPending}
            error={active.error ?? papers.error}
            retry={() => {
              void active.refetch();
              void papers.refetch();
            }}
          >
            <Table<ProjectPaper>
              rowKey={(item) => item.paper.id}
              dataSource={papers.data?.items ?? []}
              rowSelection={{
                preserveSelectedRowKeys: true,
                selectedRowKeys: selected,
                onChange: (keys) => setSelected(keys.map(String)),
                getCheckboxProps: (item) => ({
                  disabled: start.isPending || !paperBuildReady(item.status) || !item.linked,
                }),
              }}
              pagination={{
                current: paperPage + 1,
                total: papers.data?.page.totalElements ?? 0,
                pageSize: 10,
                showSizeChanger: false,
                onChange: (value) => setPaperPage(value - 1),
              }}
              columns={[
                { title: 'Paper', render: (_, item) => item.paper.title },
                {
                  title: 'Readiness',
                  dataIndex: 'status',
                  render: (_, item) => <PaperReadiness status={item.status} />,
                },
              ]}
            />
          </RemoteState>
          <div className="build-startbar">
            <div>
              <strong>{selected.length} papers selected</strong>
              <p className="muted small">Fresh builds do not carry forward manual curation.</p>
            </div>
            <Button
              type="primary"
              loading={start.isPending}
              disabled={
                !selected.length ||
                !active.isSuccess ||
                active.isFetching ||
                !builds.isSuccess ||
                builds.isFetching ||
                !papers.isSuccess ||
                papers.isFetching ||
                Boolean(builds.data?.items.some((build) => !buildTerminal(build.status)))
              }
              onClick={() =>
                start.mutate({
                  paperIds: selected,
                  buildMode: active.data ? 'REBUILD' : 'BUILD',
                })
              }
            >
              Start Full Build ({selected.length} Papers)
            </Button>
          </div>
          <MutationFeedback
            error={start.error}
            errorTitle={
              start.error instanceof ApiError && start.error.code === 'DOMAIN_INACTIVE'
                ? 'Publish the Project domain ontology release before starting a graph build.'
                : undefined
            }
          />
        </section>
      )}
    </div>
  );
}
export function BuildDetail() {
  const project = useProject();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { message, modal } = App.useApp();
  const { buildId = '' } = useParams();
  const allowed =
    project.currentMembership.role === 'OWNER' && canResearch(project, 'GRAPH_BUILD_INITIATE');
  const build = useQuery({
    queryKey: jobKeys.build(project.id, buildId),
    queryFn: () => jobApi.build(project.id, buildId),
    refetchInterval: (q) =>
      q.state.data && !buildTerminal(q.state.data.status) && q.state.dataUpdateCount < 150
        ? 2000
        : false,
    refetchIntervalInBackground: false,
  });
  const activate = useCommand(
    () => jobApi.activate(project.id, buildId),
    async (result) => {
      client.setQueryData(jobKeys.build(project.id, buildId), result);
      await client.invalidateQueries({ queryKey: ['project', project.id, 'builds'] });
      await client.invalidateQueries({ queryKey: ['project', project.id, 'graph'] });
      void message.success(`Graph build ${result.buildNumber} is now active.`);
    },
  );
  const rebuild = useCommand(
    (paperIds: string[], key) =>
      jobApi.start(
        project.id,
        { paperIds, buildMode: 'REBUILD', reuseArtifactFromBuildId: buildId },
        key,
      ),
    async (result) => {
      await client.invalidateQueries({ queryKey: ['project', project.id, 'builds'] });
      navigate(`/projects/${project.id}/builds/${result.graphBuild.id}`);
    },
  );
  useEffect(() => {
    if (!build.data?.active) return;
    for (const resource of ['graph', 'assertions', 'findings'])
      void client.invalidateQueries({ queryKey: ['project', project.id, resource] });
    void client.invalidateQueries({ queryKey: jobKeys.active(project.id) });
  }, [build.data?.active, buildId, client, project.id]);
  const qualityEntries = Object.entries(build.data?.qualitySummary ?? {}).filter(
    ([key, value]) => !/(?:^id$|Id$|sha|hash|config)/i.test(key) && typeof value !== 'object',
  );
  return (
    <RemoteState
      pending={build.isPending}
      error={build.error}
      retry={() => {
        void build.refetch();
      }}
    >
      {build.data && (
        <div className="page-stack">
          <PageHeading
            title={`Graph build ${build.data.buildNumber}`}
            description="Follow the build progress, review its papers, and open the resulting graph."
            actions={
              <Space wrap>
                <Button onClick={() => void build.refetch()} loading={build.isFetching}>
                  Refresh status
                </Button>
                <Link to={`/projects/${project.id}/builds`}>All builds</Link>
              </Space>
            }
          />
          {build.data.status !== 'FAILED' && (
            <section className="surface panel">
              <Steps
                size="small"
                current={Math.max(
                  0,
                  ['QUEUED', 'RUNNING', 'VALIDATING', 'ACTIVE'].indexOf(
                    build.data.status === 'SUPERSEDED' ? 'ACTIVE' : build.data.status,
                  ),
                )}
                items={[
                  { title: 'Queued', description: stageTime(build.data, 'QUEUED') },
                  { title: 'Processing', description: stageTime(build.data, 'RUNNING') },
                  { title: 'Validating', description: stageTime(build.data, 'VALIDATING') },
                  { title: 'Active', description: stageTime(build.data, 'ACTIVE') },
                ]}
              />
            </section>
          )}
          {(build.data.stageHistory?.length ?? 0) > 0 && (
            <section className="surface panel build-stage-history-panel">
              <h3>Build stage history</h3>
              <Timeline
                items={build.data.stageHistory?.map((stage) => ({
                  children: (
                    <>
                      <strong>{stageLabel(stage.status)}</strong>
                      <span className="muted"> · {displayDate(stage.enteredAt)}</span>
                    </>
                  ),
                }))}
              />
            </section>
          )}
          <section className="surface panel build-summary-panel">
            <div className="section-heading">
              <div>
                <h2>Build summary</h2>
                <p className="muted">Status and timing for this graph version.</p>
              </div>
            </div>
            <Descriptions
              column={{ xs: 1, md: 2 }}
              items={[
                {
                  key: 'status',
                  label: 'Status',
                  children: <StatusTag value={build.data.status} />,
                },
                {
                  key: 'active',
                  label: 'Active graph',
                  children: build.data.active ? 'Yes' : 'No',
                },
                { key: 'papers', label: 'Selected Papers', children: build.data.paperIds.length },
                {
                  key: 'started',
                  label: 'Build started',
                  children: displayDate(build.data.createdAt),
                },
                {
                  key: 'completed',
                  label: 'Build completed',
                  children: build.data.completedAt
                    ? displayDate(build.data.completedAt)
                    : 'In progress',
                },
                ...(build.data.completedAt
                  ? [
                      {
                        key: 'duration',
                        label: 'Build duration',
                        children: displayDuration(build.data.createdAt, build.data.completedAt),
                      },
                    ]
                  : []),
              ]}
            />
            <Space wrap className="build-summary-actions">
              {(build.data.status === 'ACTIVE' || build.data.status === 'SUPERSEDED') && (
                <Button
                  type="primary"
                  onClick={() =>
                    navigate(
                      build.data!.active
                        ? `/projects/${project.id}/graph`
                        : `/projects/${project.id}/graph?buildId=${encodeURIComponent(build.data!.id)}`,
                    )
                  }
                >
                  {build.data.active ? 'Explore active graph' : 'View historical graph'}
                </Button>
              )}
              {allowed && build.data.status === 'FAILED' && build.data.paperIds.length > 0 && (
                <Button
                  type="primary"
                  loading={rebuild.isPending}
                  onClick={() =>
                    modal.confirm({
                      title: `Rebuild these ${build.data.paperIds.length} papers?`,
                      content:
                        'A new build will use the same papers and reuse the completed K8 artifact when its inputs and model settings still match. If the saved artifact is unavailable or incompatible, the rebuild will fail without rerunning extraction.',
                      okText: 'Start rebuild',
                      onOk: () => rebuild.mutateAsync(build.data!.paperIds),
                    })
                  }
                >
                  Rebuild these papers
                </Button>
              )}
              {allowed && !build.data.active && build.data.status === 'SUPERSEDED' && (
                <Button
                  loading={activate.isPending}
                  onClick={() =>
                    modal.confirm({
                      title: `Make graph build ${build.data.buildNumber} active?`,
                      content:
                        'All graph search, chat, hidden connections and curation actions will switch to this build.',
                      okText: 'Make active',
                      onOk: () => activate.mutateAsync(),
                    })
                  }
                >
                  Make active graph
                </Button>
              )}
            </Space>
            <MutationFeedback error={activate.error} />
            <MutationFeedback error={rebuild.error} />
          </section>
          <section className="surface panel" aria-label="Papers used for this build">
            <h2>Papers used for this build</h2>
            <p className="muted small">
              Select a paper to read its details. The source used by this build remains fixed.
            </p>
            <Table<BuildPaper>
              className="build-papers-table"
              rowKey="paperId"
              pagination={false}
              scroll={{ x: 680 }}
              dataSource={build.data.papers ?? build.data.paperIds.map((paperId) => ({ paperId }))}
              columns={[
                {
                  title: 'Paper',
                  render: (_, paper) => (
                    <Link
                      className="record-title"
                      to={`/projects/${project.id}/papers/${paper.paperId}`}
                      state={{ fromBuild: build.data.id, buildNumber: build.data.buildNumber }}
                    >
                      {paper.title || 'View paper details'}
                    </Link>
                  ),
                },
                {
                  title: 'Authors',
                  render: (_, paper) => paper.authors?.join(', ') || 'Not recorded',
                },
                {
                  title: 'Year',
                  dataIndex: 'publicationYear',
                  render: (value) => value ?? 'Not recorded',
                },
                { title: 'Venue', dataIndex: 'venue', render: (value) => value || 'Not recorded' },
              ]}
            />
          </section>
          {qualityEntries.length > 0 && (
            <section className="surface panel" aria-label="Build quality">
              <h2>Build quality</h2>
              <Descriptions
                column={1}
                items={qualityEntries.map(([key, value]) => ({
                  key,
                  label:
                    (
                      {
                        entities: 'Entities',
                        claims: 'Scientific claims',
                        eligibleClaims: 'Eligible claims',
                        tripleContextEmbeddings: 'Triple Context embeddings',
                      } as Record<string, string>
                    )[key] ?? displayLabel(key.replace(/([a-z0-9])([A-Z])/g, '$1_$2')),
                  children: <RecordedValue value={value} />,
                }))}
              />
            </section>
          )}
          {build.data.status === 'FAILED' && (
            <Alert
              type="error"
              title="Candidate build failed"
              description="The previous active graph has not been replaced."
            />
          )}
        </div>
      )}
    </RemoteState>
  );
}

function displayDuration(start: string, end: string) {
  const seconds = Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 1000));
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return minutes ? `${minutes}m ${remaining}s` : `${remaining}s`;
}

function stageTime(
  build: GraphBuild,
  status: NonNullable<GraphBuild['stageHistory']>[number]['status'],
) {
  const stage = build.stageHistory?.find((item) => item.status === status);
  return stage ? displayDate(stage.enteredAt) : undefined;
}

function stageLabel(status: NonNullable<GraphBuild['stageHistory']>[number]['status']) {
  return {
    QUEUED: 'Queued',
    RUNNING: 'Processing',
    VALIDATING: 'Validating',
    ACTIVE: 'Active',
    FAILED: 'Failed',
  }[status];
}
