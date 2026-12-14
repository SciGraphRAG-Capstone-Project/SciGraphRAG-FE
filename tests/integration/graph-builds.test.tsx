import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { ProjectContext } from '@/entities/project';
import { authApi } from '@/features/auth/api';
import { jobApi } from '@/features/job/api';
import { BuildDetail, GraphBuilds } from '@/features/job/components/Builds';
import { PaperDetail } from '@/features/paper/components/PaperDetail';
import type { BuildInput } from '@/features/job/types';
import { buildFixture, demoUsers, fixtureId, fixturePaper, fixtureProject } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { session } from '@/shared/api/client';

const root = `http://localhost:8080/api/v1/projects/${fixtureId(10)}/graph-builds`;
const ok = (data: unknown) => HttpResponse.json({ code: 200, message: 'Success', data });
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={fixtureProject()}>
            <MemoryRouter>
              <GraphBuilds />
            </MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return client;
}

it('opens a build paper and returns to the same build without exposing source IDs', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={fixtureProject()}>
            <MemoryRouter initialEntries={[`/projects/${fixtureId(10)}/builds/${buildFixture.id}`]}>
              <Routes>
                <Route path="/projects/:projectId/builds/:buildId" element={<BuildDetail />} />
                <Route path="/projects/:projectId/papers/:paperId" element={<PaperDetail />} />
              </Routes>
            </MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );

  const section = await screen.findByLabelText('Papers used for this build');
  expect(within(section).getByText('Synthetic scientific source 1')).toBeVisible();
  expect(within(section).getByText('Synthetic scientific source 2')).toBeVisible();
  expect(within(section).queryByRole('button', { name: 'Expand row' })).not.toBeInTheDocument();
  expect(within(section).queryByText('a'.repeat(64))).not.toBeInTheDocument();
  fireEvent.click(within(section).getByRole('link', { name: 'Synthetic scientific source 1' }));
  expect(await screen.findByRole('heading', { name: 'About this paper' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Back to build 1' }));
  expect(await screen.findByLabelText('Papers used for this build')).toBeVisible();
});

async function selectPaper() {
  const row = (await screen.findByText('Synthetic scientific source 1')).closest('tr')!;
  fireEvent.click(within(row).getByRole('checkbox'));
  const button = screen.getByRole('button', { name: 'Start Full Build (1 Papers)' });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

it('uses the active graph independently of the visible history page', async () => {
  const requests: BuildInput[] = [];
  server.use(
    http.get(root, ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      return ok({
        items: [{ ...buildFixture, buildNumber: page + 1, active: page === 0 }],
        page: { page, size: 20, totalElements: 21, totalPages: 2, first: !page, last: !!page },
      });
    }),
    http.post(root, async ({ request }) => {
      requests.push((await request.json()) as BuildInput);
      return HttpResponse.json({ errorCode: 'CONFLICTING_BUILD_RUNNING' }, { status: 409 });
    }),
  );
  mount();
  const firstBuild = await screen.findByRole('link', { name: 'Build 1' });
  fireEvent.click(within(firstBuild.closest('.ant-table-wrapper')!).getByTitle('2'));
  await screen.findByRole('link', { name: 'Build 2' });
  fireEvent.click(await selectPaper());
  await waitFor(() =>
    expect(requests).toEqual([{ paperIds: [fixtureId(31)], buildMode: 'REBUILD' }]),
  );
});

it('paginates the Full Build paper selector on the server', async () => {
  mockState.papers = Array.from({ length: 25 }, (_, index) => fixturePaper(index + 1));
  mount();
  expect(await screen.findByText('Synthetic scientific source 1')).toBeVisible();
  const nextPaperPage = screen
    .getAllByTitle('Next Page')
    .find((element) => element.getAttribute('aria-disabled') === 'false');
  expect(nextPaperPage).toBeDefined();
  fireEvent.click(nextPaperPage!);
  expect(await screen.findByText('Synthetic scientific source 11')).toBeVisible();
  expect(screen.queryByText('Synthetic scientific source 1')).not.toBeInTheDocument();
});

it('starts BUILD when the active endpoint explicitly reports no resource', async () => {
  mockState.builds = [];
  const requests: BuildInput[] = [];
  server.use(
    http.post(root, async ({ request }) => {
      requests.push((await request.json()) as BuildInput);
      return HttpResponse.json({ errorCode: 'PAPER_NOT_READY' }, { status: 409 });
    }),
  );
  mount();
  fireEvent.click(await selectPaper());
  await waitFor(() => expect(requests[0]?.buildMode).toBe('BUILD'));
});

it('explains that a draft ontology release must be published before building', async () => {
  mockState.builds = [];
  server.use(
    http.post(root, () => HttpResponse.json({ errorCode: 'DOMAIN_INACTIVE' }, { status: 409 })),
  );
  mount();
  fireEvent.click(await selectPaper());
  expect(
    await screen.findByText(
      'Publish the Project domain ontology release before starting a graph build.',
    ),
  ).toBeVisible();
});

it.each([
  { status: 404, errorCode: 'ROUTE_NOT_FOUND' },
  { status: 403, errorCode: 'PERMISSION_DENIED' },
  { status: 503, errorCode: 'SERVICE_UNAVAILABLE' },
])(
  'keeps builds closed for an unavailable active graph ($status)',
  async ({ status, errorCode }) => {
    server.use(http.get(`${root}/active`, () => HttpResponse.json({ errorCode }, { status })));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      status === 403
        ? 'You do not have access to this operation.'
        : 'The request could not be completed. Please try again.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(errorCode);
    expect(screen.getByRole('button', { name: 'Start Full Build (0 Papers)' })).toBeDisabled();
    expect(screen.queryByText('Synthetic scientific source 1')).not.toBeInTheDocument();
    server.resetHandlers();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await selectPaper()).toBeEnabled();
  },
);

it('keeps the retry key for the same wire payload and changes it when build mode changes', async () => {
  const requests: { input: BuildInput; key: string | null }[] = [];
  server.use(
    http.post(root, async ({ request }) => {
      requests.push({
        input: (await request.json()) as BuildInput,
        key: request.headers.get('Idempotency-Key'),
      });
      return HttpResponse.json({ errorCode: 'SERVICE_UNAVAILABLE' }, { status: 503 });
    }),
  );
  const client = mount();
  fireEvent.click(await selectPaper());
  await screen.findByText('The request could not be completed. Please try again.');
  fireEvent.click(screen.getByRole('button', { name: 'Start Full Build (1 Papers)' }));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[0].key).toBeTruthy();
  expect(requests[1]).toEqual(requests[0]);
  mockState.builds = [];
  await client.invalidateQueries({ queryKey: ['project', fixtureId(10), 'builds'] });
  const button = screen.getByRole('button', { name: 'Start Full Build (1 Papers)' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(requests[2].input.buildMode).toBe('BUILD');
  expect(requests[2].key).not.toBe(requests[0].key);
});

it('does not mistake unrelated transport failures for an empty active graph', async () => {
  const failure = vi.spyOn(console, 'error').mockImplementation(() => {});
  server.use(http.get(`${root}/active`, () => HttpResponse.error()));
  await expect(jobApi.active(fixtureId(10))).rejects.toMatchObject({ status: 0 });
  failure.mockRestore();
});
