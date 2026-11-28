import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Form, Input, Space, Tag } from 'antd';
import { canResearch, can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { SaveFindingButton } from '@/features/findings';
import { PageHeading } from '@/shared/components/PageHeading';
import { Unavailable } from '@/shared/components/RemoteState';
import { useCommand } from '@/shared/hooks/useCommand';
import { graphApi } from '../api';
import { ResearchState } from './ResearchState';
import { ExperimentOutlined, FileTextOutlined } from '@ant-design/icons';
export function ResearchWorkspace() {
  const project = useProject();
  return <ProjectResearchWorkspace key={project.id} />;
}
function ProjectResearchWorkspace() {
  const project = useProject();
  const [submitted, setSubmitted] = useState('');
  const qa = useCommand((question: string, key) => graphApi.qa(project.id, question, key));
  return (
    <div className="page-stack research-reading-page">
      <PageHeading
        title="Research workspace"
        description="Ask scientific questions grounded in the active Project graph and its source evidence."
      />
      {canResearch(project, 'GRAPH_QA') ? (
        <>
          <section className="surface panel question-panel">
            <div className="panel-header">
              <div>
                <span className="eyebrow">EVIDENCE-GROUNDED Q&A</span>
                <h2>What would you like to understand?</h2>
                <p>Ask about a method, a result, or a connection in your active graph.</p>
              </div>
              <ExperimentOutlined className="section-icon" />
            </div>
            <Form
              layout="vertical"
              disabled={qa.isPending}
              onFinish={(values: { question: string }) => {
                const question = values.question.trim();
                setSubmitted(question);
                qa.mutate(question);
              }}
            >
              <Form.Item
                label="Research question"
                name="question"
                rules={[{ required: true, whitespace: true, min: 3, max: 5000 }]}
              >
                <Input.TextArea
                  rows={3}
                  placeholder="What connections does the evidence support?"
                  maxLength={5000}
                />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={qa.isPending}>
                Ask the graph
              </Button>
            </Form>
          </section>
          <ResearchState error={qa.error} />
          {qa.isSuccess && (
            <section className="surface panel answer-panel" aria-label="Research answer">
              <span className="eyebrow">RESEARCH ANSWER</span>
              <h2>{submitted}</h2>
              {qa.data.outcome === 'INSUFFICIENT_EVIDENCE' ? (
                <Alert
                  type="info"
                  title="Insufficient evidence"
                  description="The active graph does not provide enough eligible evidence to answer this question. This is not evidence that a connection cannot exist."
                />
              ) : (
                <>
                  <p className="answer-text">{qa.data.answer}</p>
                  {qa.data.uncertainty && (
                    <Alert type="warning" title="Uncertainty" description={qa.data.uncertainty} />
                  )}
                  <Space wrap>
                    {qa.data.metrics?.map((value) => (
                      <Tag key={value}>{value}</Tag>
                    ))}
                    {qa.data.datasets?.map((value) => (
                      <Tag key={value}>{value}</Tag>
                    ))}
                  </Space>
                  {qa.data.experimentalConditions?.length ? (
                    <p>Conditions: {qa.data.experimentalConditions.join('; ')}</p>
                  ) : null}
                  {qa.data.qualifiers?.length ? (
                    <p>Qualifiers: {qa.data.qualifiers.join('; ')}</p>
                  ) : null}
                  <h3>Source citations</h3>
                  <ol className="citation-list">
                    {qa.data.citations.map((citation, index) => (
                      <li key={`${citation.claimId}-${citation.evidenceUnitId}`}>
                        <Link
                          className="citation-link"
                          to={`/projects/${project.id}/papers/${citation.paperId}`}
                        >
                          <FileTextOutlined /> Source {index + 1} · Open source paper
                          {citation.sourceLocation.page
                            ? ` · Page ${citation.sourceLocation.page}`
                            : ''}
                        </Link>
                        {citation.sourceLocation.section
                          ? ` · ${citation.sourceLocation.section}`
                          : ''}
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {can(project, 'FINDING_MANAGE') && (
                <SaveFindingButton
                  resultType="SCIENTIFIC_QA"
                  resultReferenceId={qa.data.resultId}
                />
              )}
            </section>
          )}
        </>
      ) : (
        <Unavailable
          title="Question answering unavailable"
          detail="An Active Project, ready active graph and question-answering permission are required."
        />
      )}
    </div>
  );
}
