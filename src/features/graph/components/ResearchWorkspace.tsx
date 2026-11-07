import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Form, Input, Space, Tag } from 'antd';
import { canResearch, can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { SaveFindingButton } from '@/features/findings';
import { PageHeading } from '@/shared/components/PageHeading';
import { Unavailable } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { graphApi } from '../api';
export function ResearchWorkspace() {
  const project = useProject();
  const [submitted, setSubmitted] = useState('');
  const qa = useCommand((question: string, key) => graphApi.qa(project.id, question, key));
  return (
    <div className="page-stack">
      <PageHeading
        title="Research workspace"
        description="Ask scientific questions grounded in the active Project graph and its source evidence."
      />
      {canResearch(project, 'GRAPH_QA') ? (
        <>
          <section className="surface panel">
            <Form
              layout="vertical"
              onFinish={(values: { question: string }) => {
                setSubmitted(values.question);
                qa.mutate(values.question);
              }}
            >
              <Form.Item
                label="Research question"
                name="question"
                rules={[{ required: true, whitespace: true, min: 3, max: 5000 }]}
              >
                <Input.TextArea
                  rows={4}
                  placeholder="What connections does the evidence support?"
                  maxLength={5000}
                />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={qa.isPending}>
                Ask the graph
              </Button>
            </Form>
          </section>
          <MutationFeedback error={qa.error} />
          {qa.isSuccess && (
            <section className="surface panel">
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
                  <ul>
                    {qa.data.citations.map((citation) => (
                      <li key={`${citation.claimId}-${citation.evidenceUnitId}`}>
                        <Link to={`/projects/${project.id}/papers/${citation.paperId}`}>
                          Open source paper
                          {citation.sourceLocation.page
                            ? ` · Page ${citation.sourceLocation.page}`
                            : ''}
                        </Link>
                        {citation.sourceLocation.section
                          ? ` · ${citation.sourceLocation.section}`
                          : ''}
                      </li>
                    ))}
                  </ul>
                  {can(project, 'FINDING_MANAGE') && <SaveFindingButton />}
                </>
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
