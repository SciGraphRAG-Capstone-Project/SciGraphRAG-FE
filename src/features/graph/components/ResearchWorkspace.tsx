import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightOutlined,
  ExperimentOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FolderOutlined,
  ForkOutlined,
  MessageOutlined,
  PlusOutlined,
  ProjectOutlined,
  ShareAltOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { Alert, Button, Empty, Form, Input, Segmented, Space, Tag, Tooltip } from 'antd';
import { canResearch, can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { SaveFindingButton } from '@/features/findings';
import { jobApi, jobKeys } from '@/features/job/api';
import { PageHeading } from '@/shared/components/PageHeading';
import { ApiError } from '@/shared/api/client';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { useCommand } from '@/shared/hooks/useCommand';
import { chatApi, chatKeys } from '../api';
import type { ChatMessage, ChatSession, QaEvidencePath, QaResult } from '../types';
import { ResearchState } from './ResearchState';
import { QaCitations } from './QaCitations';
import { EvidencePaperPreview, type EvidencePaperPreviewValue } from './EvidencePaperPreview';
import { SourceEvidence } from './SourceEvidence';

export function ResearchWorkspace() {
  const project = useProject();
  return <ProjectResearchWorkspace key={project.id} />;
}

function ProjectResearchWorkspace() {
  const project = useProject();
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState('');
  const [mode, setMode] = useState<'PROJECT' | 'GRAPH'>('GRAPH');
  const messageListRef = useRef<HTMLDivElement>(null);
  const [form] = Form.useForm<{ question: string }>();
  const sessions = useQuery({
    queryKey: chatKeys.all(project.id),
    queryFn: () => chatApi.list(project.id),
    enabled: canResearch(project, 'GRAPH_QA'),
  });
  useEffect(() => {
    if (!selectedId && sessions.data?.length) setSelectedId(sessions.data[0].sessionId);
  }, [selectedId, sessions.data]);
  const detail = useQuery({
    queryKey: chatKeys.detail(project.id, selectedId),
    queryFn: () => chatApi.get(project.id, selectedId),
    enabled: Boolean(selectedId),
  });
  const refetchDetail = detail.refetch;
  const refresh = async (session: ChatSession) => {
    setSelectedId(session.sessionId);
    client.setQueryData(chatKeys.detail(project.id, session.sessionId), session);
    await client.invalidateQueries({ queryKey: chatKeys.all(project.id) });
  };
  const create = useMutation({
    mutationFn: () => chatApi.create(project.id),
    onSuccess: refresh,
  });
  const fork = useMutation({
    mutationFn: (sessionId: string) => chatApi.fork(project.id, sessionId),
    onSuccess: refresh,
  });
  const archive = useMutation({
    mutationFn: (sessionId: string) => chatApi.archive(project.id, sessionId),
    onSuccess: refresh,
  });
  const send = useCommand(
    (
      input: {
        sessionId: string;
        messageCount: number;
        question: string;
        mode: 'PROJECT' | 'GRAPH';
      },
      key,
    ) => chatApi.send(project.id, input.sessionId, input.question, input.mode, key),
    async (session) => {
      form.resetFields();
      await refresh(session);
    },
  );
  const selected = detail.data;
  const buildChanged =
    send.error instanceof ApiError && send.error.code === 'BUILD_VERSION_CONFLICT';
  const activeBuild = useQuery({
    queryKey: jobKeys.active(project.id),
    queryFn: () => jobApi.active(project.id),
    enabled: buildChanged || Boolean(selected?.readOnly),
  });
  useEffect(() => {
    if (send.error instanceof ApiError && send.error.code === 'IDEMPOTENCY_CONFLICT')
      void refetchDetail();
  }, [send.error, refetchDetail]);
  useEffect(() => {
    const messageList = messageListRef.current;
    if (messageList) messageList.scrollTop = messageList.scrollHeight;
  }, [selected?.sessionId, selected?.messageCount]);
  if (!canResearch(project, 'GRAPH_QA'))
    return (
      <Unavailable
        title="Question answering unavailable"
        detail="An Active Project, ready active graph and question-answering permission are required."
      />
    );
  return (
    <div className="page-stack research-chat-page">
      <PageHeading
        title="Research workspace"
        description="Continue evidence-grounded conversations and keep every answer connected to its graph build."
        actions={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            loading={create.isPending}
            onClick={() => create.mutate()}
          >
            New chat
          </Button>
        }
      />
      <div className="research-chat-layout">
        <aside className="surface chat-session-panel" aria-label="Research chat sessions">
          <div className="chat-session-heading">
            <strong>Conversations</strong>
            <Tag>{sessions.data?.length ?? 0}</Tag>
          </div>
          <RemoteState
            pending={sessions.isPending}
            error={sessions.error}
            retry={() => void sessions.refetch()}
          >
            {sessions.data?.length ? (
              <div className="chat-session-list">
                {sessions.data.map((session) => (
                  <button
                    type="button"
                    key={session.sessionId}
                    className={`chat-session-item ${selectedId === session.sessionId ? 'is-active' : ''}`}
                    onClick={() => setSelectedId(session.sessionId)}
                  >
                    <MessageOutlined />
                    <span>
                      <strong>{session.title}</strong>
                      <small>
                        Build {session.buildNumber} · {session.messageCount} messages
                      </small>
                    </span>
                    {session.readOnly && <Tag>Read only</Tag>}
                  </button>
                ))}
              </div>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No conversations yet" />
            )}
          </RemoteState>
        </aside>
        <main className="surface chat-thread-panel">
          {!selectedId ? (
            <Empty description="Start a research conversation" image={Empty.PRESENTED_IMAGE_SIMPLE}>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => create.mutate()}>
                New chat
              </Button>
            </Empty>
          ) : (
            <RemoteState
              pending={detail.isPending}
              error={detail.error}
              retry={() => void detail.refetch()}
            >
              {selected && (
                <>
                  <header className="chat-thread-header">
                    <div>
                      <h2>{selected.title}</h2>
                      <Space wrap size="small">
                        <Tag color={selected.readOnly ? 'default' : 'green'}>
                          Graph build {selected.buildNumber}
                        </Tag>
                        <span className="muted">{selected.messageCount} messages</span>
                      </Space>
                    </div>
                    <Space>
                      {selected.readOnly ? (
                        <Button
                          icon={<ForkOutlined />}
                          loading={fork.isPending}
                          onClick={() => fork.mutate(selected.sessionId)}
                        >
                          Fork to active build
                        </Button>
                      ) : (
                        <Tooltip title="Archive conversation">
                          <Button
                            aria-label="Archive conversation"
                            icon={<FolderOutlined />}
                            loading={archive.isPending}
                            onClick={() => archive.mutate(selected.sessionId)}
                          />
                        </Tooltip>
                      )}
                    </Space>
                  </header>
                  {selected.readOnly && (
                    <Alert
                      showIcon
                      type="info"
                      title="This conversation is read-only"
                      description="It is pinned to an older graph build. Fork it to continue with the active graph while preserving this history."
                    />
                  )}
                  <div ref={messageListRef} className="chat-message-list" aria-live="polite">
                    {selected.messages.length ? (
                      selected.messages.map((message) => (
                        <ChatMessageView
                          key={message.messageId}
                          message={message}
                          allowSave={!selected.readOnly}
                        />
                      ))
                    ) : (
                      <div className="chat-empty-state">
                        <ExperimentOutlined />
                        <h3>Ask your first research question</h3>
                        <p>The answer will stay in this conversation with its evidence.</p>
                      </div>
                    )}
                  </div>
                  {!selected.readOnly && (
                    <div className="chat-composer">
                      <Form
                        form={form}
                        className="chat-composer-form"
                        disabled={send.isPending || selected.busy}
                        onFinish={({ question }: { question: string }) =>
                          send.mutate({
                            sessionId: selected.sessionId,
                            messageCount: selected.messageCount,
                            question: question.trim(),
                            mode,
                          })
                        }
                      >
                        <Segmented
                          className="chat-mode-switch"
                          aria-label="Answer mode"
                          value={mode}
                          options={[
                            { label: 'Project', value: 'PROJECT', icon: <ProjectOutlined /> },
                            { label: 'Graph', value: 'GRAPH', icon: <ShareAltOutlined /> },
                          ]}
                          onChange={(value) => setMode(value as 'PROJECT' | 'GRAPH')}
                        />
                        <Form.Item
                          name="question"
                          rules={[{ required: true, whitespace: true, min: 3, max: 5000 }]}
                        >
                          <Input
                            aria-label="Research question"
                            placeholder={
                              mode === 'PROJECT'
                                ? 'Ask about this project, build, or its papers…'
                                : 'Explore entities, relations, paths, and evidence…'
                            }
                            maxLength={5000}
                          />
                        </Form.Item>
                        <Tooltip title="Send question">
                          <Button
                            type="primary"
                            htmlType="submit"
                            aria-label="Ask the graph"
                            icon={<SendOutlined />}
                            loading={send.isPending || selected.busy}
                          />
                        </Tooltip>
                      </Form>
                      <ResearchState
                        error={send.error}
                        buildConflict={{
                          previousBuildNumber: selected.buildNumber,
                          activeBuildNumber: activeBuild.data?.buildNumber,
                          continuing: fork.isPending,
                          onContinue: buildChanged
                            ? () =>
                                fork.mutate(selected.sessionId, {
                                  onSuccess: () => send.reset(),
                                })
                            : undefined,
                        }}
                      />
                    </div>
                  )}
                </>
              )}
            </RemoteState>
          )}
        </main>
      </div>
    </div>
  );
}

export function ChatMessageView({
  message,
  allowSave = true,
}: {
  message: ChatMessage;
  allowSave?: boolean;
}) {
  const project = useProject();
  if (message.role === 'USER')
    return (
      <article className="chat-message chat-message-user">
        <span className="chat-message-role">
          You {message.inherited && <Tag>From previous build</Tag>}
        </span>
        <p>{message.content}</p>
      </article>
    );
  const result = message.result as QaResult | undefined;
  const hasEvidence = Boolean(result?.citations?.length);
  const displayedContent = removeInternalCitationIds(message.content);
  return (
    <article className="chat-message chat-message-assistant">
      <span className="chat-message-role">
        {result?.mode === 'PROJECT' ? 'Project answer' : 'Evidence-grounded answer'}{' '}
        {result?.mode && (
          <Tag color={result.mode === 'PROJECT' ? 'blue' : 'green'}>{result.mode}</Tag>
        )}
        {message.inherited && <Tag>From previous build</Tag>}
      </span>
      {result?.outcome === 'INSUFFICIENT_EVIDENCE' ? (
        <Alert
          showIcon
          type="info"
          title={
            result.mode === 'PROJECT'
              ? "I couldn't find this in the current Project"
              : "I couldn't verify this from the active graph"
          }
          description={
            <span>
              {displayedContent}{' '}
              {result.mode === 'PROJECT'
                ? 'Try asking about the active build, Project scope, or a paper in the library.'
                : 'You can try naming the exact entities, relationship, or source paper you want to investigate.'}
            </span>
          }
        />
      ) : (
        <p className="answer-text">{displayedContent}</p>
      )}
      {result?.outcome === 'ANSWERED' && <AnswerDetails result={result} />}
      {result?.mode !== 'PROJECT' && result?.uncertainty && (
        <Alert type="warning" title="Uncertainty" description={result.uncertainty} />
      )}
      {result?.evidencePaths?.length ? (
        <AnswerEvidence paths={result.evidencePaths} />
      ) : result?.projectSources?.length ? (
        <div className="chat-project-sources">
          <h3>Project papers</h3>
          {result.projectSources.map((source) => (
            <div key={source.paperId}>
              <a href={`/projects/${project.id}/papers/${source.paperId}`}>
                {source.title}
                {source.publicationYear ? ` (${source.publicationYear})` : ''}
              </a>
              {source.excerpts?.map((excerpt, index) => (
                <details key={`${source.paperId}-${index}`}>
                  <summary>
                    Supporting excerpt{excerpt.page ? ` · Page ${excerpt.page}` : ''}
                    {excerpt.section ? ` · ${excerpt.section}` : ''}
                  </summary>
                  <p>{excerpt.text}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      ) : hasEvidence ? (
        <div className="chat-answer-evidence">
          <h3>Source citations</h3>
          <QaCitations projectId={project.id} citations={result?.citations} />
        </div>
      ) : null}
      {allowSave &&
        !message.inherited &&
        result?.outcome === 'ANSWERED' &&
        (hasEvidence || Boolean(result.projectSources?.length)) &&
        message.resultId &&
        can(project, 'FINDING_MANAGE') && (
          <SaveFindingButton resultType="SCIENTIFIC_QA" resultReferenceId={message.resultId} />
        )}
    </article>
  );
}

function AnswerDetails({ result }: { result: QaResult }) {
  const groups = [
    ['Metrics', result.metrics],
    ['Datasets', result.datasets],
    ['Experimental conditions', result.experimentalConditions],
    ['Qualifiers', result.qualifiers],
  ] as const;
  const available = groups.filter(([, values]) => values?.length);
  if (!available.length) return null;
  return (
    <dl className="chat-answer-details" aria-label="Structured answer details">
      {available.map(([label, values]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {values!.map((value) => (
              <Tag key={`${label}:${value}`}>{value}</Tag>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function AnswerEvidence({ paths }: { paths: QaEvidencePath[] }) {
  const [preview, setPreview] = useState<EvidencePaperPreviewValue>();
  const [expanded, setExpanded] = useState(false);
  const evidenceCount = paths.reduce((total, path) => total + path.evidence.length, 0);
  return (
    <div className="chat-answer-evidence path-result qa-answer-path">
      <header className="path-result-header">
        <div className="path-result-title">
          <Tag color="green">Evidence grounded</Tag>
          <h2>
            {paths.length} evidence-backed {paths.length === 1 ? 'hop' : 'hops'}
          </h2>
        </div>
        <div className="path-result-actions">
          <span className="muted small">
            {evidenceCount} source {evidenceCount === 1 ? 'excerpt' : 'excerpts'}
          </span>
          <Button
            type="text"
            aria-label={expanded ? 'Hide evidence' : 'View evidence'}
            aria-expanded={expanded}
            icon={expanded ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? 'Hide evidence' : 'View evidence'}
          </Button>
        </div>
      </header>
      <div className="path-chain" aria-label="Evidence path used for this answer">
        {paths.map((path, index) => (
          <span className="path-chain-segment" key={`${path.claimId}:${index}`}>
            {index === 0 && <span className="path-node">{path.fromEntity}</span>}
            <span className="path-relation">
              <span>{humanizeRelation(path.relation)}</span>
              <ArrowRightOutlined />
            </span>
            <span className="path-node">{path.toEntity}</span>
          </span>
        ))}
      </div>
      {expanded && (
        <div className="path-details">
          {paths.map((path, index) => (
            <section className="path-hop-detail" key={`${path.claimId}:evidence:${index}`}>
              <div className="path-hop-heading">
                <span className="path-hop-number">Hop {index + 1}</span>
                <h3>
                  {path.fromEntity}
                  <span>{humanizeRelation(path.relation)}</span>
                  {path.toEntity}
                </h3>
              </div>
              <SourceEvidence
                items={path.evidence}
                paperFocus
                onPaperPreview={(evidence) =>
                  setPreview({
                    evidence,
                    fromEntity: path.fromEntity,
                    relation: path.relation,
                    toEntity: path.toEntity,
                    hopNumber: index + 1,
                  })
                }
              />
            </section>
          ))}
        </div>
      )}
      <EvidencePaperPreview value={preview} onClose={() => setPreview(undefined)} />
    </div>
  );
}

function humanizeRelation(value: string) {
  return value.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
}

function removeInternalCitationIds(value: string) {
  return value
    .replace(
      /\s*\[\s*[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\s*\]/gi,
      '',
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}
