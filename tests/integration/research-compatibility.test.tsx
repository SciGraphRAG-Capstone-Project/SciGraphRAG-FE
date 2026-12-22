import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { ProjectContext, type Project } from '@/entities/project';
import { authApi } from '@/features/auth/api';
import { CurationWorkspace } from '@/features/curation';
import { curationApi } from '@/features/curation/api';
import { FindingDetail, SaveFindingButton } from '@/features/findings';
import { ChatMessageView } from '@/features/graph/components/ResearchWorkspace';
import { QaCitations } from '@/features/graph/components/QaCitations';
import {
  assertionFixtures,
  demoUsers,
  evidence,
  findingFixtures,
  fixtureId,
  fixtureProject,
  pageOf,
} from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { resetMockState } from '@/mocks/state';
import { session } from '@/shared/api/client';

const projectId = fixtureId(10);
const root = `http://localhost:8080/api/v1/projects/${projectId}`;
const ok = (data: unknown) => HttpResponse.json({ code: 200, message: 'Success', data });
const serializerMetadata = { nodeType: 'OBJECT', object: true, containerNode: true, array: false };
const claim = assertionFixtures[2];

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
});
afterEach(() => {
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());

function mount(content: ReactNode, project: Project = fixtureProject()) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={project}>
            <MemoryRouter initialEntries={[`/findings/${findingFixtures[0].findingId}`]}>
              <Routes>
                <Route path="/findings/:findingId" element={content} />
              </Routes>
            </MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}

describe('scientific review response compatibility', () => {
  it('renders current runtime fields and submits the actual claim UUID through the public API', async () => {
    server.use(http.get(`${root}/graph/assertions`, () => ok(pageOf([claim]))));
    let command: unknown;
    server.use(
      http.post(`${root}/graph/curation-actions`, async ({ request }) => {
        command = await request.json();
        return ok({ actionId: fixtureId(900), status: 'APPLIED' });
      }),
    );
    mount(<CurationWorkspace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Requires review' }));
    expect(
      within(screen.getByRole('region', { name: 'Assertion evidence' })).getByText(evidence.text),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Accept assertion' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Reason'), {
      target: { value: 'Reviewed the source evidence' },
    });
    fireEvent.submit(dialog.getByRole('button', { name: 'Apply action' }).closest('form')!);
    await waitFor(() =>
      expect(command).toEqual({
        actionType: 'ACCEPT_EXISTING_ASSERTION',
        targetId: claim.id,
        reason: 'Reviewed the source evidence',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows a retryable error for conflicting IDs and recovers when the server returns the canonical fields', async () => {
    let recover = false;
    server.use(
      http.get(`${root}/graph/assertions`, () =>
        ok(
          pageOf([
            recover
              ? { ...claim, assertionId: claim.id, predicate: claim.relationType }
              : { ...claim, assertionId: fixtureId(999) },
          ]),
        ),
      ),
    );
    mount(<CurationWorkspace />);
    await screen.findByText('Scientific review data is unavailable');
    expect(screen.queryByRole('button', { name: 'Requires review' })).not.toBeInTheDocument();
    recover = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Requires review' })).toBeVisible();
  });

  it('keeps invalid or inactive assertions inspectable without offering acceptance', async () => {
    server.use(
      http.get(`${root}/graph/assertions`, () =>
        ok(pageOf([{ ...claim, active: false, valid: false }])),
      ),
    );
    mount(<CurationWorkspace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Requires review' }));
    expect(screen.queryByRole('button', { name: 'Accept assertion' })).not.toBeInTheDocument();
  });

  it('allows a valid inactive Needs Review assertion to enter restricted acceptance', async () => {
    server.use(
      http.get(`${root}/graph/assertions`, () => ok(pageOf([{ ...claim, active: false }]))),
    );
    mount(<CurationWorkspace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Requires review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept assertion' }));
    expect(screen.getByRole('dialog', { name: 'Apply restricted curation' })).toBeInTheDocument();
    expect(screen.getByLabelText('Existing target')).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps review-only membership read-only after adapting the worklist', async () => {
    server.use(http.get(`${root}/graph/assertions`, () => ok(pageOf([claim]))));
    const project = fixtureProject();
    project.currentMembership.effectivePermissions = ['GRAPH_REVIEW'];
    mount(<CurationWorkspace />, project);
    fireEvent.click(await screen.findByRole('button', { name: 'Requires review' }));
    expect(screen.queryByRole('button', { name: 'Apply curation action' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept assertion' })).not.toBeInTheDocument();
  });

  it.each([
    null,
    {},
    { items: [], page: {} },
    pageOf([{ ...claim, id: undefined }]),
    pageOf([{ ...claim, id: 'invalid-claim' }]),
    pageOf([{ ...claim, assertionId: null }]),
    pageOf([{ ...claim, subjectEntityId: null }]),
    pageOf([{ ...claim, objectEntityId: null }]),
    pageOf([{ ...claim, relationType: undefined }]),
    pageOf([{ ...claim, relationType: '' }]),
    pageOf([{ ...claim, relationType: 'supports', predicate: 'contradicts' }]),
    pageOf([{ ...claim, status: 'UNKNOWN' }]),
    pageOf([{ ...claim, valid: 'true' }]),
    pageOf([{ ...claim, active: undefined }]),
    pageOf([{ ...claim, qualifiers: [] }]),
    pageOf([{ ...claim, evidence: [] }]),
    pageOf([{ ...claim, evidence: [null] }]),
    pageOf([{ ...claim, evidence: [{ ...evidence, sourceLocation: null }] }]),
    pageOf([{ ...claim, evidence: [{ ...evidence, sourceLocation: { page: 'two' } }] }]),
    pageOf([{ ...claim, evidence: [{ ...evidence, paperId: '../invalid' }] }]),
    pageOf([claim, claim]),
  ])('rejects an unusable worklist without exposing a mutation target: %#', async (response) => {
    server.use(http.get(`${root}/graph/assertions`, () => ok(response)));
    await expect(curationApi.list(projectId, 'NEEDS_REVIEW', '', 0)).rejects.toMatchObject({
      code: 'INVALID_ASSERTION_RESPONSE',
    });
  });
});

describe('incomplete Q&A citations', () => {
  it('keeps the actual answer and paper link while explaining missing citation details', async () => {
    const sessionId = fixtureId(990);
    const baseSession = {
      sessionId,
      projectId,
      buildId: fixtureId(70),
      buildNumber: 1,
      title: 'New research chat',
      status: 'ACTIVE',
      busy: false,
      readOnly: false,
      messageCount: 0,
      messages: [],
      createdAt: '2026-11-30T00:00:00Z',
      updatedAt: '2026-11-30T00:00:00Z',
    } as const;
    server.use(
      http.get(`${root}/chat-sessions`, () => ok([])),
      http.post(`${root}/chat-sessions`, () =>
        HttpResponse.json(
          { code: 201, message: 'Chat session created', data: baseSession },
          { status: 201 },
        ),
      ),
      http.get(`${root}/chat-sessions/${sessionId}`, () => ok(baseSession)),
      http.post(`${root}/chat-sessions/:sessionId/messages`, () => {
        const result = {
          resultId: fixtureId(901),
          buildId: fixtureId(70),
          outcome: 'ANSWERED',
          answer: 'An answer returned by the service.',
          citations: [
            {
              claimId: claim.id,
              paperId: evidence.paperId,
              evidenceUnitId: '',
              sourceLocation: {},
            },
          ],
        };
        return ok({
          ...baseSession,
          title: 'What does the evidence support?',
          messageCount: 2,
          messages: [
            {
              messageId: fixtureId(991),
              sequence: 1,
              role: 'USER',
              content: 'What does the evidence support?',
              createdAt: baseSession.createdAt,
            },
            {
              messageId: fixtureId(992),
              sequence: 2,
              role: 'ASSISTANT',
              content: result.answer,
              resultId: result.resultId,
              result,
              createdAt: baseSession.createdAt,
            },
          ],
        });
      }),
    );
    mount(
      <ChatMessageView
        message={{
          messageId: fixtureId(992),
          sequence: 2,
          role: 'ASSISTANT',
          content: 'An answer returned by the service.',
          resultId: fixtureId(901),
          createdAt: baseSession.createdAt,
          result: {
            resultId: fixtureId(901),
            buildId: fixtureId(70),
            outcome: 'ANSWERED',
            answer: 'An answer returned by the service.',
            citations: [
              {
                claimId: claim.id,
                paperId: evidence.paperId,
                evidenceUnitId: '',
                sourceLocation: {},
              },
            ],
          },
        }}
      />,
    );
    expect(screen.getByText('An answer returned by the service.')).toBeVisible();
    expect(screen.getByText('Some source excerpts are unavailable')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Source 1/ }));
    expect(screen.getByText('An exact excerpt is not available for this source.')).toBeVisible();
    expect(screen.getByRole('link', { name: /Open full paper/ })).toHaveAttribute(
      'href',
      `/projects/${projectId}/papers/${evidence.paperId}`,
    );
  });

  it('opens the exact source excerpt in chat without using character offsets', async () => {
    mount(
      <QaCitations
        projectId={projectId}
        buildId={fixtureId(70)}
        citations={[
          {
            claimId: claim.id,
            paperId: evidence.paperId,
            evidenceUnitId: evidence.id,
            sourceLocation: evidence.sourceLocation,
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Source 1/ }));
    expect(await screen.findByText(evidence.text)).toBeVisible();
    expect(screen.queryByText(/Characters 120–234/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([undefined, [], [null], [{ paperId: '../invalid', sourceLocation: null }]])(
    'does not create a broken paper link or crash for unusable citations: %#',
    (citations) => {
      mount(<QaCitations projectId={projectId} buildId={fixtureId(70)} citations={citations} />);
      expect(screen.getByText('Some source excerpts are unavailable')).toBeVisible();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    },
  );
});

describe('missing Finding snapshots', () => {
  it.each([null, {}, [], 'unavailable'])(
    'shows an unavailable state for an absent or unusable saved snapshot: %#',
    async (snapshot) => {
      server.use(http.get(`${root}/findings/:id`, () => ok({ ...findingFixtures[0], snapshot })));
      mount(<FindingDetail />);
      expect(await screen.findByText('Saved snapshot unavailable')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Reload finding' })).toBeEnabled();
    },
  );

  it('reloads the same Finding without rerunning research or replacing a historical snapshot', async () => {
    let gets = 0;
    server.use(
      http.get(`${root}/findings/:id`, () => {
        gets++;
        return ok({
          ...findingFixtures[0],
          snapshot:
            gets === 1
              ? serializerMetadata
              : { answer: 'Original historical answer', qualifiers: ['Original qualifier'] },
        });
      }),
    );
    mount(<FindingDetail />);
    expect(await screen.findByText('Saved snapshot unavailable')).toBeVisible();
    expect(screen.queryByText('Still supported by current evidence')).not.toBeInTheDocument();
    expect(screen.queryByText('Container node')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload finding' }));
    expect(await screen.findByText('Original historical answer')).toBeVisible();
    expect(screen.getByText('Original qualifier')).toBeVisible();
    expect(screen.queryByText('Saved snapshot unavailable')).not.toBeInTheDocument();
    expect(gets).toBe(2);
  });

  it('keeps a successful save identity and warns instead of offering a duplicate POST', async () => {
    let posts = 0;
    server.use(
      http.post(`${root}/findings`, () => {
        posts++;
        return HttpResponse.json(
          {
            code: 201,
            message: 'Research Finding saved',
            data: { ...findingFixtures[0], snapshot: serializerMetadata },
          },
          { status: 201 },
        );
      }),
    );
    mount(<SaveFindingButton resultType="SCIENTIFIC_QA" resultReferenceId={fixtureId(901)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save research finding' }));
    fireEvent.submit(
      within(screen.getByRole('dialog'))
        .getByRole('button', { name: 'Save finding' })
        .closest('form')!,
    );
    expect(await screen.findByText('Finding saved, but its snapshot is unavailable')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open saved finding' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/findings/${findingFixtures[0].findingId}`,
    );
    expect(screen.queryByRole('button', { name: 'Save research finding' })).not.toBeInTheDocument();
    expect(posts).toBe(1);
  });
});
