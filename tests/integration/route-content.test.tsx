import { lazy, type ComponentType } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { RouteContent } from '@/app/router/RouteContent';
import { routeTitle } from '@/app/router/route-metadata';

function Shell() {
  const navigate = useNavigate();
  return (
    <>
      <label>
        Header control
        <input />
      </label>
      <Link to="/papers">Open library</Link>
      <button onClick={() => navigate(-1)}>Go back</button>
      <main id="main-content" tabIndex={-1}>
        <RouteContent />
      </main>
    </>
  );
}

function QueryScreen() {
  const [params, setParams] = useSearchParams();
  return (
    <>
      <h1>Research findings preview</h1>
      <label>
        Search research
        <input />
      </label>
      <button onClick={() => setParams({ question: 'connections' })}>Change question</button>
      <p>Question: {params.get('question')}</p>
    </>
  );
}

test('route titles match current Project routes and unavailable pages', () => {
  for (const [path, title] of Object.entries({
    '/projects': 'Research projects',
    '/trash': 'Trash',
    '/projects/id': 'Project overview',
    '/projects/id/papers/id': 'Paper details',
    '/projects/id/builds/id': 'Build details',
    '/projects/id/findings/id': 'Research finding',
    '/projects/id/curation': 'Scientific review',
    '/admin/users': 'Account administration',
    '/admin/domains': 'Domain catalog',
    '/admin/domains/domain-id/ontology': 'Domain ontology',
    '/admin/audit': 'Audit log',
    '/communities': 'Page not found',
    '/projects/id/communities': 'Page not found',
    '/exports': 'Feature unavailable',
    '/missing': 'Page not found',
  }))
    expect(routeTitle(path)).toBe(title);
});

test('new routes focus content after lazy loading, while back navigation preserves scroll', async () => {
  let finishLoading!: (module: { default: ComponentType }) => void;
  const Library = lazy(
    () =>
      new Promise<{ default: ComponentType }>((resolve) => {
        finishLoading = resolve;
      }),
  );
  render(
    <MemoryRouter initialEntries={['/findings']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="findings" element={<QueryScreen />} />
          <Route path="papers" element={<Library />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(document.title).toBe('SciGraph — Research findings');
  vi.mocked(window.scrollTo).mockClear();
  const libraryLink = screen.getByRole('link', { name: 'Open library' });
  libraryLink.focus();
  fireEvent.click(libraryLink);
  expect(await screen.findByRole('status', { name: 'Loading screen' })).toBeVisible();
  expect(libraryLink).toHaveFocus();
  expect(window.scrollTo).not.toHaveBeenCalled();
  await act(async () => {
    finishLoading({ default: () => <h1>Library content ready</h1> });
  });
  expect(await screen.findByRole('heading', { name: 'Library content ready' })).toBeVisible();
  expect(screen.getByRole('main')).toHaveFocus();
  expect(document.title).toBe('SciGraph — Paper library');
  expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
  vi.mocked(window.scrollTo).mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
  expect(await screen.findByRole('heading', { name: 'Research findings preview' })).toBeVisible();
  expect(document.title).toBe('SciGraph — Research findings');
  expect(screen.getByRole('main')).toHaveFocus();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('query changes and typing leave focus and scroll under the screen control', async () => {
  render(
    <MemoryRouter initialEntries={['/findings']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="findings" element={<QueryScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  const search = screen.getByRole('textbox', { name: 'Search research' });
  search.focus();
  fireEvent.change(search, { target: { value: 'evidence' } });
  vi.mocked(window.scrollTo).mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Change question' }));
  expect(await screen.findByText('Question: connections')).toBeVisible();
  expect(search).toHaveFocus();
  expect(search).toHaveValue('evidence');
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('an initial lazy page preserves an already focused header control', async () => {
  let finishLoading!: (module: { default: ComponentType }) => void;
  const Library = lazy(
    () =>
      new Promise<{ default: ComponentType }>((resolve) => {
        finishLoading = resolve;
      }),
  );
  render(
    <MemoryRouter initialEntries={['/papers']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="papers" element={<Library />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByRole('status', { name: 'Loading screen' })).toBeVisible();
  const headerControl = screen.getByRole('textbox', { name: 'Header control' });
  headerControl.focus();
  await act(async () => {
    finishLoading({ default: () => <h1>Deferred library</h1> });
  });
  expect(await screen.findByRole('heading', { name: 'Deferred library' })).toBeVisible();
  expect(document.title).toBe('SciGraph — Paper library');
  expect(headerControl).toHaveFocus();
});

test('a pushed lazy page preserves an expanded control opened while it was loading', async () => {
  let finishLoading!: (module: { default: ComponentType }) => void;
  const Library = lazy(
    () =>
      new Promise<{ default: ComponentType }>((resolve) => {
        finishLoading = resolve;
      }),
  );
  render(
    <MemoryRouter initialEntries={['/findings']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="findings" element={<QueryScreen />} />
          <Route path="papers" element={<Library />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('link', { name: 'Open library' }));
  expect(await screen.findByRole('status', { name: 'Loading screen' })).toBeVisible();
  const headerControl = screen.getByRole('textbox', { name: 'Header control' });
  headerControl.setAttribute('aria-expanded', 'true');
  headerControl.focus();
  vi.mocked(window.scrollTo).mockClear();
  await act(async () => {
    finishLoading({ default: () => <h1>Deferred library</h1> });
  });
  expect(await screen.findByRole('heading', { name: 'Deferred library' })).toBeVisible();
  expect(document.title).toBe('SciGraph — Paper library');
  expect(headerControl).toHaveFocus();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('a rejected lazy import has safe recovery and navigation resets the error boundary', async () => {
  const loadError = new Error('Private provider payload and internal stack');
  const Broken = lazy(() => Promise.reject(loadError));
  const caught = vi.fn();
  render(
    <MemoryRouter initialEntries={['/papers']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="papers" element={<Broken />} />
          <Route path="workspace" element={<h1>Research workspace ready</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
    { onCaughtError: caught },
  );
  const error = await screen.findByRole('alert');
  expect(error).toHaveTextContent('This page could not be opened');
  expect(error).not.toHaveTextContent(loadError.message);
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
  expect(document.title).toBe('SciGraph — Unable to open page');
  expect(screen.getByRole('main')).toHaveFocus();
  expect(caught).toHaveBeenCalledWith(loadError, expect.anything());
  fireEvent.click(screen.getByRole('link', { name: 'Back to workspace' }));
  expect(await screen.findByRole('heading', { name: 'Research workspace ready' })).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(document.title).toBe('SciGraph — Research workspace');
});

test('a workspace render failure offers reload without a link to the same broken screen', async () => {
  function BrokenWorkspace(): never {
    throw new Error('Private render failure');
  }
  render(
    <MemoryRouter initialEntries={['/workspace']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="workspace" element={<BrokenWorkspace />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    { onCaughtError: vi.fn() },
  );
  await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Back to workspace' })).not.toBeInTheDocument();
});
