import {
  act,
  fireEvent,
  render as renderView,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { StyleProvider } from '@ant-design/cssinjs';
import type { ReactNode } from 'react';
import { ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '@/app/providers/AppProviders';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AppRouter } from '@/app/router/AppRouter';

function render(content: ReactNode) {
  // Playwright covers actual styles. Skip JSDOM's costly Ant Design CSS parsing here.
  return renderView(<StyleProvider mock="server">{content}</StyleProvider>);
}

// Router transitions and lazy route imports must finish inside the interaction.
async function clickRoute(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

test('shell navigation, sidebar controls, mobile drawer, and global theme work', async () => {
  render(
    <AppProviders>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <MemoryRouter initialEntries={['/workspace']}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="workspace" element={<h1>Reading preview</h1>} />
              <Route path="papers" element={<h1>Library preview</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ConfigProvider>
    </AppProviders>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
  expect(screen.getByRole('complementary', { name: 'Application sidebar' })).toHaveClass(
    'is-collapsed',
  );
  expect(screen.getByRole('link', { name: 'SciGraph home' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  fireEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
  const drawer = screen.getByRole('dialog', { name: 'SciGraph' });
  fireEvent.click(within(drawer).getByRole('link', { name: 'Paper library' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'SciGraph' })).not.toBeInTheDocument(),
  );
  expect(screen.getByRole('heading', { name: 'Library preview' })).toBeInTheDocument();
  expect(screen.getByRole('main')).toHaveFocus();
  expect(document.title).toBe('SciGraph — Paper library');
  expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
    'href',
    '#main-content',
  );
});

test('unknown routes provide a way back to the research workspace', async () => {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={['/not-a-page']}>
        <AppRouter />
      </MemoryRouter>
    </AppProviders>,
  );
  fireEvent.click(await screen.findByRole('link', { name: 'Back to workspace' }));
  expect(await screen.findByRole('heading', { name: 'Research workspace' })).toBeInTheDocument();
});

test('keyboard activation of the sidebar menu item navigates and focuses its content', async () => {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={['/workspace']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="workspace" element={<h1>Reading preview</h1>} />
            <Route path="papers" element={<h1>Library keyboard preview</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
  const paperItem = await screen.findByRole('menuitem', { name: /Paper library/ });
  act(() => paperItem.focus());
  fireEvent.keyDown(paperItem, { key: 'Enter', code: 'Enter', keyCode: 13 });
  expect(await screen.findByRole('heading', { name: 'Library keyboard preview' })).toBeVisible();
  expect(screen.getByRole('main')).toHaveFocus();
  expect(document.title).toBe('SciGraph — Paper library');
});

test('root route opens the workspace and the public saved screen composes correctly', async () => {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={['/']}>
        <AppRouter />
      </MemoryRouter>
    </AppProviders>,
  );
  expect(await screen.findByRole('heading', { name: 'Research workspace' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Saved research' }));
  expect(await screen.findByRole('heading', { name: 'Saved research' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Paper library' }));
  expect(await screen.findByRole('heading', { name: 'Paper library' })).toBeInTheDocument();
});

test('demo role navigation opens the curator and admin screens', async () => {
  render(
    <AppProviders>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <MemoryRouter initialEntries={['/workspace']}>
          <AppRouter />
        </MemoryRouter>
      </ConfigProvider>
    </AppProviders>,
  );
  await screen.findByRole('heading', { name: 'Research workspace' });
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Demo role' }));
  await clickRoute(screen.getByRole('option', { name: 'Project curator' }));
  expect(screen.getByRole('menu', { name: 'Curation navigation' })).toBeVisible();
  expect(await screen.findByRole('heading', { name: 'Review queue' })).toBeVisible();
  const reviewLink = screen
    .getAllByRole('link')
    .find((link) => link.getAttribute('href')?.startsWith('/curation/review/'));
  expect(reviewLink).toBeDefined();
  await clickRoute(reviewLink!);
  expect(await screen.findByRole('heading', { name: 'Review detail' })).toBeVisible();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Demo role' }));
  await clickRoute(screen.getByRole('option', { name: 'Admin' }));
  expect(await screen.findByRole('heading', { name: 'User management' })).toBeVisible();
  await clickRoute(screen.getByRole('link', { name: 'System monitor' }));
  expect(await screen.findByRole('heading', { name: 'System monitor' })).toBeVisible();
  await clickRoute(screen.getByRole('link', { name: 'Settings' }));
  expect(await screen.findByRole('heading', { name: 'Settings' })).toBeVisible();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Demo role' }));
  await clickRoute(screen.getByRole('option', { name: 'Researcher' }));
  expect(await screen.findByRole('heading', { name: 'Research workspace' })).toBeVisible();
}, 60000);
