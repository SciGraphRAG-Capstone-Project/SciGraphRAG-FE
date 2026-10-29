import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpOutlined,
  BookOutlined,
  HistoryOutlined,
  PlusOutlined,
  ShareAltOutlined,
  StarFilled,
  StarOutlined,
} from '@ant-design/icons';
import { Alert, Button, Drawer, Form, Grid, Input, Select, Skeleton, Space, Tag } from 'antd';
import { usePreviewProjects } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import {
  citationNumbers,
  researchExamples,
  type PreviewState,
  type ResearchExample,
} from '../model/demo';
import { EvidencePanel } from './EvidencePanel';
import '../research.css';

export function ResearchWorkspace() {
  const [params, setParams] = useSearchParams();
  const questionId = params.get('question');
  const previousQuestionId = useRef(questionId);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const example = researchExamples.find((item) => item.id === questionId) ?? researchExamples[0];

  useEffect(() => {
    const shouldReveal = questionId !== null || previousQuestionId.current !== questionId;
    previousQuestionId.current = questionId;
    if (!shouldReveal) return;
    const frame = requestAnimationFrame(() => revealQuestionHeading(questionHeading.current));
    return () => cancelAnimationFrame(frame);
  }, [questionId]);

  return (
    <ResearchConversation
      key={example.id}
      example={example}
      questionHeading={questionHeading}
      onChooseExample={(id) =>
        setParams((current) => {
          const next = new URLSearchParams(current);
          next.set('question', id);
          return next;
        })
      }
    />
  );
}

function ResearchConversation({
  example,
  questionHeading,
  onChooseExample,
}: {
  example: ResearchExample;
  questionHeading: RefObject<HTMLHeadingElement | null>;
  onChooseExample: (id: ResearchExample['id']) => void;
}) {
  const { activeProject } = usePreviewProjects();
  const readOnly = activeProject.status !== 'Active';
  const [state, setState] = useState<PreviewState>('populated');
  const [paperId, setPaperId] = useState<string | null>(null);
  const [tab, setTab] = useState('passage');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [customQuestion, setCustomQuestion] = useState('');
  const [saved, setSaved] = useState(false);
  const pendingHistoryQuestionFocus = useRef(false);
  const evidenceTrigger = useRef<HTMLButtonElement | null>(null);
  const composer = useRef<ComponentRef<typeof Input.TextArea>>(null);
  const [form] = Form.useForm<{ question: string }>();
  const draft = Form.useWatch('question', form) as string | undefined;
  const wide = Grid.useBreakpoint().xl;
  const sourceCount = new Set(example.sections.map((section) => section.paper)).size;

  const revealQuestion = useCallback(() => {
    revealQuestionHeading(questionHeading.current);
  }, [questionHeading]);

  function openCitation(id: string, trigger?: HTMLButtonElement) {
    if (trigger) evidenceTrigger.current = trigger;
    setPaperId(id);
    setTab('passage');
  }
  function closeEvidence() {
    setPaperId(null);
    if (wide) evidenceTrigger.current?.focus({ preventScroll: true });
  }
  function chooseExample(id: ResearchExample['id']) {
    pendingHistoryQuestionFocus.current = historyOpen;
    onChooseExample(id);
    setState('populated');
    setCustomQuestion('');
    setSaved(false);
    setPaperId(null);
    setHistoryOpen(false);
    form.resetFields();
    if (!historyOpen) requestAnimationFrame(revealQuestion);
  }
  function startQuestion() {
    if (readOnly) return;
    setState('empty');
    setCustomQuestion('');
    setPaperId(null);
    setSaved(false);
    form.resetFields();
    requestAnimationFrame(() => composer.current?.focus());
  }
  function submitQuestion(values: { question: string }) {
    if (readOnly) return;
    setCustomQuestion(values.question.trim());
    setState('insufficient');
    setPaperId(null);
    setSaved(false);
    form.resetFields();
    requestAnimationFrame(revealQuestion);
  }

  const evidence = paperId && (
    <EvidencePanel
      paperId={paperId}
      example={example}
      tab={tab}
      onTabChange={setTab}
      onCitation={openCitation}
      onClose={closeEvidence}
    />
  );
  return (
    <div className="page-stack research-page">
      <PageHeading
        title="Research workspace"
        description="Find a clearer answer. Keep the evidence close."
        actions={
          <Space>
            <Button
              aria-label="Conversation history"
              icon={<HistoryOutlined />}
              onClick={() => setHistoryOpen(true)}
            >
              History
            </Button>
            <Button
              disabled={readOnly}
              aria-label="New question"
              icon={<PlusOutlined />}
              onClick={startQuestion}
            >
              New question
            </Button>
          </Space>
        }
      />
      <div className="research-context-bar">
        <Space wrap>
          <span className="context-dot" />
          <Select
            aria-label="Research corpus"
            variant="borderless"
            defaultValue="scientific-qa"
            options={[
              {
                value: 'scientific-qa',
                label: 'Scientific question answering',
              },
            ]}
            style={{ width: 245 }}
          />
          <span className="muted">3 papers ready</span>
        </Space>
        <Space size={8}>
          <span className="muted preview-label">Preview</span>
          <Select
            aria-label="Workspace preview state"
            size="small"
            value={state}
            onChange={(next: PreviewState) => {
              setState(next);
              setPaperId(null);
              if (next === 'populated') setCustomQuestion('');
            }}
            options={[
              { value: 'populated', label: 'Answer' },
              { value: 'empty', label: 'Empty' },
              { value: 'loading', label: 'Loading' },
              { value: 'error', label: 'Error' },
              { value: 'insufficient', label: 'Insufficient evidence' },
            ]}
            style={{ width: 165 }}
          />
        </Space>
      </div>
      <div
        className={`research-columns ${paperId && wide && state === 'populated' ? 'with-evidence' : ''}`}
      >
        <section className="research-thread surface" aria-label="Research conversation">
          <div className="research-thread-body">
            {state === 'empty' ? (
              <div className="research-welcome">
                <div className="welcome-mark">
                  <ShareAltOutlined />
                </div>
                <span className="eyebrow">MAKE CONNECTIONS ACROSS YOUR PAPERS</span>
                <h2>
                  What would you like
                  <br />
                  to understand?
                </h2>
                <p className="muted">
                  Compare findings, connect concepts, or follow an explanation back to its original
                  source.
                </p>
                <div className="research-suggestions">
                  {researchExamples.map((item) => (
                    <button key={item.id} onClick={() => chooseExample(item.id)}>
                      <span className="eyebrow">{item.kind}</span>
                      <span>{item.question}</span>
                      <span aria-hidden="true">↗</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="research-question">
                  <span className="eyebrow">YOUR QUESTION</span>
                  <h2 ref={questionHeading} tabIndex={-1}>
                    {customQuestion || example.question}
                  </h2>
                </div>
                {state === 'populated' && (
                  <article className="research-answer">
                    <div className="answer-byline">
                      <Space>
                        <span className="answer-mark">
                          <ShareAltOutlined />
                        </span>
                        <strong>SciGraph</strong>
                        <Tag variant="filled">Prepared example</Tag>
                      </Space>
                      <Button
                        type="text"
                        icon={saved ? <StarFilled /> : <StarOutlined />}
                        aria-label={saved ? 'Unsave answer' : 'Save answer'}
                        onClick={() => setSaved(!saved)}
                      >
                        {saved ? 'Saved' : 'Save'}
                      </Button>
                    </div>
                    <h2>{example.title}</h2>
                    <p className="answer-summary">{example.summary}</p>
                    {example.sections.map((section) => (
                      <section key={section.heading} className="answer-section">
                        <h3>{section.heading}</h3>
                        <p>
                          {section.text}{' '}
                          <button
                            className={`research-citation ${paperId === section.paper ? 'active' : ''}`}
                            onClick={(event) => openCitation(section.paper, event.currentTarget)}
                            aria-label={`Open reference ${citationNumbers[section.paper]}`}
                          >
                            [{citationNumbers[section.paper]}]
                          </button>
                        </p>
                      </section>
                    ))}
                    <div className="answer-sources">
                      <BookOutlined />
                      <span>{sourceCount} supporting papers</span>
                      <button
                        onClick={(event) =>
                          openCitation(example.sections[0].paper, event.currentTarget)
                        }
                      >
                        Inspect sources ↗
                      </button>
                    </div>
                    {saved && (
                      <p className="local-save-note" role="status">
                        Marked for this view. This preview does not store saved research.
                      </p>
                    )}
                    <div className="related-questions">
                      <span className="eyebrow">FOLLOW THE NEXT CONNECTION</span>
                      {researchExamples
                        .filter((item) => item.id !== example.id)
                        .map((item) => (
                          <button key={item.id} onClick={() => chooseExample(item.id)}>
                            {item.question}
                            <span aria-hidden="true">↗</span>
                          </button>
                        ))}
                    </div>
                  </article>
                )}
                {state === 'loading' && (
                  <div className="research-state" role="status" aria-label="Loading answer">
                    <span className="muted">Looking through the selected evidence…</span>
                    <Skeleton active title={{ width: '70%' }} paragraph={{ rows: 7 }} />
                  </div>
                )}
                {state === 'error' && (
                  <div className="research-state">
                    <Alert
                      type="error"
                      showIcon
                      title="The answer could not be loaded"
                      description="Your question is still here. This previews a recoverable error."
                      action={
                        <Button
                          onClick={() => setState(customQuestion ? 'insufficient' : 'populated')}
                        >
                          Try again
                        </Button>
                      }
                    />
                  </div>
                )}
                {state === 'insufficient' && (
                  <div className="research-state">
                    <Alert
                      type="info"
                      showIcon
                      title="More evidence is needed"
                      description={
                        customQuestion
                          ? 'New questions are a frontend preview. No AI request has been sent, and no answer has been generated.'
                          : 'The selected evidence is not sufficient for a supported answer. Try a narrower question or review a prepared example.'
                      }
                    />
                    <div className="research-suggestions compact">
                      {researchExamples.map((item) => (
                        <button key={item.id} onClick={() => chooseExample(item.id)}>
                          <span>{item.question}</span>
                          <span aria-hidden="true">↗</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="research-composer-wrap">
            <Form
              disabled={readOnly}
              form={form}
              onFinish={submitQuestion}
              className="research-composer"
            >
              <Form.Item
                name="question"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Enter a research question.',
                  },
                ]}
                noStyle
              >
                <Input.TextArea
                  ref={composer}
                  aria-label="Research question"
                  placeholder="Ask a question about your papers…"
                  rows={2}
                  disabled={readOnly || state === 'loading'}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      if (draft?.trim()) form.submit();
                    }
                  }}
                />
              </Form.Item>
              <div className="research-composer-actions">
                <span className="muted">
                  Across 3 ready papers <span aria-hidden="true">·</span> Enter to send
                </span>
                <Button
                  type="primary"
                  htmlType="submit"
                  aria-label="Send question"
                  icon={<ArrowUpOutlined />}
                  disabled={readOnly || !draft?.trim() || state === 'loading'}
                />
              </div>
            </Form>
            <p className="research-composer-note">
              Inspect the source context before relying on an answer.
            </p>
          </div>
        </section>
        {wide && paperId && state === 'populated' && (
          <aside className="surface research-evidence-desktop">{evidence}</aside>
        )}
      </div>
      <Drawer
        title="Source inspection"
        open={!wide && !!paperId && state === 'populated'}
        onClose={() => setPaperId(null)}
        size="min(420px, 100vw)"
      >
        {!wide && evidence}
      </Drawer>
      <Drawer
        title="Conversation history"
        open={historyOpen}
        focusable={{
          focusTriggerAfterClose: !pendingHistoryQuestionFocus.current,
        }}
        onClose={() => setHistoryOpen(false)}
        afterOpenChange={(open) => {
          if (!open && pendingHistoryQuestionFocus.current) {
            pendingHistoryQuestionFocus.current = false;
            revealQuestion();
          }
        }}
        size="min(400px, 100vw)"
      >
        <p className="muted">Prepared examples in this collection.</p>
        <div className="research-history">
          {researchExamples.map((item) => (
            <button key={item.id} onClick={() => chooseExample(item.id)}>
              <span className="eyebrow">
                {item.date} · {item.kind}
              </span>
              <strong>{item.question}</strong>
              <span className="muted">Scientific question answering</span>
            </button>
          ))}
        </div>
      </Drawer>
    </div>
  );
}

function revealQuestionHeading(heading: HTMLHeadingElement | null) {
  if (!heading || document.activeElement?.getAttribute('aria-expanded') === 'true') return;
  heading.focus({ preventScroll: true });
  window.scrollTo({
    top: Math.max(0, heading.getBoundingClientRect().top + window.scrollY - 24),
  });
}
