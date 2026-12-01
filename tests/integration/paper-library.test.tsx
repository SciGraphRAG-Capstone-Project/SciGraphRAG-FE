import type { ReactNode } from 'react';
import { beforeAll, beforeEach, afterAll, afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { ProjectContext } from '@/entities/project';
import { fixtureId, fixturePaper, fixtureProject, demoUsers, pageOf } from '@/mocks/fixtures';
import { mockState, resetMockState } from '@/mocks/state';
import { server } from '@/mocks/server';
import { session } from '@/shared/api/client';
import { authApi } from '@/features/auth/api';
import { PaperDetail } from '@/features/paper/components/PaperDetail';
import { PaperLibrary } from '@/features/paper/components/PaperLibrary';
import { PaperContent } from '@/features/paper/components/PaperContent';
import { AddPapers } from '@/features/paper/components/AddPapers';
import { paperApi } from '@/features/paper/api';

const project = fixtureProject();
const root = `http://localhost:8080/api/v1/projects/${project.id}`;
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());

function mount(node: ReactNode, paperId?: string, activeProject = project) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={activeProject}>
            <MemoryRouter initialEntries={[paperId ? `/papers/${paperId}` : '/papers']}>
              <Routes>
                <Route path="/papers/:paperId?" element={node} />
              </Routes>
            </MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}

async function choose(label: string, name: string) {
  const input = screen.getByLabelText(label, { exact: true });
  fireEvent.mouseDown(input);
  const option = await waitFor(() => {
    const list = document.getElementById(input.getAttribute('aria-controls')!);
    return within(list!).getByRole('option', { name });
  });
  fireEvent.click(option);
}

it('renders canonical metadata on a direct link and independently finds paginated provenance', async () => {
  const target = fixturePaper(500);
  target.paper.title = 'Shared title';
  target.paper.authors = undefined;
  target.paper.publicationYear = undefined;
  const first = fixturePaper(1);
  first.paper.title = target.paper.title;
  mockState.papers.push(target);
  const pages: number[] = [];
  server.use(
    http.get(`${root}/papers`, ({ request }) => {
      const url = new URL(request.url);
      expect(url.searchParams.get('query')).toBe('Shared title');
      expect(url.searchParams.get('size')).toBe('100');
      const page = Number(url.searchParams.get('page'));
      pages.push(page);
      return HttpResponse.json({
        code: 200,
        message: 'Success',
        data: {
          ...pageOf(page === 0 ? [first] : [target]),
          page: {
            page,
            size: 100,
            totalElements: 101,
            totalPages: 2,
            first: page === 0,
            last: page === 1,
          },
        },
      });
    }),
  );
  mount(<PaperDetail />, target.paper.id);
  expect(await screen.findByRole('heading', { name: 'Shared title' })).toBeVisible();
  expect(screen.getByText(/Authors not provided · Year not provided/)).toBeVisible();
  expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeVisible();
  expect(pages).toEqual([0, 1]);
});

it('keeps metadata readable and content controls hidden when provenance fails', async () => {
  server.use(
    http.get(`${root}/papers`, () =>
      HttpResponse.json(
        {
          code: 503,
          errorCode: 'SERVICE_UNAVAILABLE',
          message: 'Unavailable',
        },
        { status: 503 },
      ),
    ),
  );
  mount(<PaperDetail />, mockState.papers[0].paper.id);
  expect(
    await screen.findByRole('heading', { name: 'Synthetic scientific source 1' }),
  ).toBeVisible();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The request could not be completed. Please try again.',
  );
  expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
});

it('does not invent content access when no current Library entry exists', async () => {
  server.use(
    http.get(`${root}/papers`, () =>
      HttpResponse.json({
        code: 200,
        message: 'Success',
        data: pageOf([]),
      }),
    ),
  );
  mount(<PaperDetail />, mockState.papers[0].paper.id);
  expect(await screen.findByText('This Paper is not linked in the current Library.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Preview full text' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
});

it('uses DOI for the Library lookup and stops at the reported last page', async () => {
  const paper = { ...fixturePaper(1).paper, doi: '10.1234/example' };
  const calls: string[] = [];
  server.use(
    http.get(`${root}/papers`, ({ request }) => {
      calls.push(request.url);
      return HttpResponse.json({
        code: 200,
        message: 'Success',
        data: {
          ...pageOf([]),
          page: { page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true },
        },
      });
    }),
  );
  expect(await paperApi.libraryEntry(project.id, paper)).toBeNull();
  expect(calls).toHaveLength(1);
  expect(new URL(calls[0]).searchParams.get('query')).toBe(paper.doi);
});

it('shows Curator download while respecting separate preview permission', () => {
  const curator = fixtureProject(demoUsers[2], 'CURATOR');
  curator.currentMembership.effectivePermissions =
    curator.currentMembership.effectivePermissions.filter(
      (permission) => permission !== 'PAPER_CONTENT_VIEW',
    );
  mount(<PaperContent item={fixturePaper(1)} />, undefined, curator);
  expect(screen.getByRole('button', { name: 'Download PDF' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Preview full text' })).not.toBeInTheDocument();
});

it('combines server filters, resets pagination and clears back to the unfiltered Library', async () => {
  mockState.papers = Array.from({ length: 25 }, (_, index) => fixturePaper(index + 1));
  for (let index = 0; index < 2; index++) {
    const item = mockState.papers[index];
    item.paper.title = index === 0 ? 'target beta' : 'target alpha';
    item.paper.publicationYear = 2024;
    item.paper.sourceType = 'SEMANTIC_SCHOLAR';
    item.domainSoftWarning = 'Review relevance';
    item.status = 'PARTIAL';
  }
  const list = vi.spyOn(paperApi, 'list');
  mount(<PaperLibrary />);
  await screen.findByRole('link', { name: 'target alpha' });
  fireEvent.click(screen.getByTitle('Next Page'));
  await waitFor(() => expect(list.mock.calls.at(-1)?.[1]).toBe(1));
  fireEvent.change(screen.getByLabelText('Search library'), { target: { value: '  target  ' } });
  fireEvent.change(screen.getByLabelText('Publication year', { exact: true }), {
    target: { value: '2024' },
  });
  await choose('Source', 'Semantic Scholar');
  await choose('Paper status', 'Partial');
  await choose('Domain warning', 'With warning');
  await choose('Sort by', 'Title');
  await choose('Sort order', 'Ascending');
  fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
  await waitFor(() =>
    expect(list).toHaveBeenLastCalledWith(
      project.id,
      0,
      {
        query: 'target',
        publicationYear: 2024,
        source: 'SEMANTIC_SCHOLAR',
        status: 'PARTIAL',
        hasWarning: true,
        sortBy: 'TITLE',
        sortDirection: 'ASC',
      },
      expect.anything(),
    ),
  );
  expect(await screen.findByRole('link', { name: 'target alpha' })).toBeVisible();
  expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
    'target alpha',
    'target beta',
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(project.id, 0, {}, expect.anything()));
  expect(screen.getByLabelText('Search library')).toHaveValue('');
}, 60000);

it('shows paper metadata and an actionable reason in search batch progress', async () => {
  const firstId = fixtureId(150);
  const secondId = fixtureId(151);
  const batchId = fixtureId(160);
  const items = [
    {
      itemId: fixtureId(161),
      method: 'SEARCH_CANDIDATE',
      reference: firstId,
      status: 'READY',
      outcomeCode: 'CREATED',
    },
    {
      itemId: fixtureId(162),
      method: 'SEARCH_CANDIDATE',
      reference: secondId,
      status: 'FAILED',
      outcomeCode: 'UNSUPPORTED_SOURCE',
    },
  ];
  server.use(
    http.post(`${root}/paper-searches`, () =>
      HttpResponse.json({
        code: 200,
        message: 'Success',
        data: [
          {
            candidateId: firstId,
            title: 'Eligible graph paper',
            source: 'SEMANTIC_SCHOLAR',
            sourceReference: 'CorpusId:1',
            doi: '10.1234/eligible',
            fullTextAvailability: 'AVAILABLE',
          },
          {
            candidateId: secondId,
            title: 'Restricted graph paper',
            source: 'SEMANTIC_SCHOLAR',
            sourceReference: 'CorpusId:2',
            arxivId: '2611.16148v1',
            fullTextAvailability: 'AVAILABLE',
          },
        ],
      }),
    ),
    http.post(`${root}/paper-ingestion-batches`, () =>
      HttpResponse.json(
        {
          code: 202,
          message: 'Accepted',
          data: {
            batchId,
            projectId: project.id,
            status: 'QUEUED',
            totalItems: 2,
            completedItems: 0,
            items,
            createdAt: new Date().toISOString(),
          },
        },
        { status: 202 },
      ),
    ),
    http.get(`${root}/paper-ingestion-batches/${batchId}`, () =>
      HttpResponse.json({
        code: 200,
        message: 'Success',
        data: {
          batchId,
          projectId: project.id,
          status: 'PARTIAL',
          totalItems: 2,
          completedItems: 2,
          items,
          createdAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        },
      }),
    ),
  );

  mount(<PaperLibrary />);
  fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
  await choose('Ingestion method', 'Search papers');
  fireEvent.change(screen.getByLabelText('Keywords'), { target: { value: 'graph papers' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search candidates' }));
  await screen.findByText('Eligible graph paper');
  const checkboxes = screen.getAllByRole('checkbox');
  fireEvent.click(checkboxes[1]);
  fireEvent.click(checkboxes[2]);
  fireEvent.click(screen.getByRole('button', { name: 'Ingest selected candidates (2)' }));

  expect(await screen.findByText('Unsupported full-text source')).toBeVisible();
  expect(screen.getAllByText('Restricted graph paper').length).toBeGreaterThan(1);
  expect(screen.getByText('arXiv: 2611.16148v1')).toBeVisible();
  expect(screen.queryByText(firstId)).not.toBeInTheDocument();
  expect(screen.queryByText(secondId)).not.toBeInTheDocument();
  expect(
    screen.getByText(/No eligible arXiv PDF with verified CC BY or CC0 rights was found/),
  ).toBeVisible();
});

it('validates a missing file locally and permits upload without rights configuration', async () => {
  const upload = vi.spyOn(paperApi, 'upload');
  mount(<AddPapers onBatchAccepted={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
  expect(screen.getByRole('button', { name: 'Upload selected PDFs (0)' })).toBeDisabled();
  expect(upload).not.toHaveBeenCalled();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

it('tells the user when an existing paper is reused', async () => {
  vi.spyOn(paperApi, 'upload').mockResolvedValueOnce({
    ingestionRunId: fixtureId(401),
    paperId: fixtureId(402),
    method: 'UPLOAD_PDF',
    status: 'READY',
    outcome: 'REUSED',
  });
  mount(<AddPapers onBatchAccepted={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
  const fileInput = screen.getByRole('dialog').querySelector('input[type=file]')!;
  fireEvent.change(fileInput, {
    target: { files: [new File(['%PDF fake'], 'existing.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Upload selected PDFs (1)' }));
  expect(await screen.findByText('REUSED')).toBeInTheDocument();
  expect(await screen.findByRole('status')).toHaveTextContent('0 created · 1 reused');
});

it('uploads at most four PDFs concurrently and retries only failed files with the same key', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let active = 0;
  let maximumActive = 0;
  const calls: { name: string; key: string }[] = [];
  const attempts = new Map<string, number>();
  vi.spyOn(paperApi, 'upload').mockImplementation(async (_, file, key) => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    calls.push({ name: file.name, key });
    const attempt = (attempts.get(file.name) ?? 0) + 1;
    attempts.set(file.name, attempt);
    if (attempt === 1) await gate;
    active -= 1;
    if (file.name === 'paper-3.pdf' && attempt === 1) throw new Error('Synthetic failure');
    return {
      ingestionRunId: fixtureId(410 + calls.length),
      paperId: fixtureId(430 + calls.length),
      method: 'UPLOAD_PDF',
      status: 'READY',
      outcome: 'CREATED',
    };
  });
  mount(<AddPapers onBatchAccepted={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
  const fileInput = screen.getByRole('dialog').querySelector('input[type=file]')!;
  fireEvent.change(fileInput, {
    target: {
      files: Array.from(
        { length: 5 },
        (_, index) =>
          new File(['%PDF fake'], `paper-${index + 1}.pdf`, { type: 'application/pdf' }),
      ),
    },
  });
  expect(await screen.findByRole('button', { name: 'Upload selected PDFs (5)' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Upload selected PDFs (5)' }));
  await waitFor(() => expect(calls).toHaveLength(4));
  expect(maximumActive).toBe(4);
  release();
  expect(await screen.findByRole('button', { name: 'Retry failed PDFs (1)' })).toBeEnabled();
  expect(screen.getByRole('status')).toHaveTextContent(
    '4 created · 0 reused · 0 replayed · 1 failed',
  );
  const failedKey = calls.find((call) => call.name === 'paper-3.pdf')!.key;
  fireEvent.click(screen.getByRole('button', { name: 'Retry failed PDFs (1)' }));
  await waitFor(() => expect(attempts.get('paper-3.pdf')).toBe(2));
  expect(calls).toHaveLength(6);
  expect(calls.at(-1)).toEqual({ name: 'paper-3.pdf', key: failedKey });
  expect(await screen.findByRole('status')).toHaveTextContent(
    '5 created · 0 reused · 0 replayed · 0 failed',
  );
});

it('limits one multi-upload selection to twenty PDFs', async () => {
  mount(<AddPapers onBatchAccepted={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
  const fileInput = screen.getByRole('dialog').querySelector('input[type=file]')!;
  fireEvent.change(fileInput, {
    target: {
      files: Array.from(
        { length: 21 },
        (_, index) =>
          new File(['%PDF fake'], `limit-${index + 1}.pdf`, { type: 'application/pdf' }),
      ),
    },
  });
  expect(await screen.findByRole('button', { name: 'Upload selected PDFs (20)' })).toBeEnabled();
  expect(screen.getByRole('alert')).toHaveTextContent('Choose at most 20 PDF files at a time.');
  expect(screen.queryByText('limit-21.pdf')).not.toBeInTheDocument();
});
