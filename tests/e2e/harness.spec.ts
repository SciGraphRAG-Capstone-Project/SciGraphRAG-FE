import { test, expect, type Page } from '@playwright/test';
const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const project = `/projects/${id(10)}`;
function contrast(foreground: string, background: string) {
  const luminance = (color: string) => {
    const channels = color.startsWith('#')
      ? [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16))
      : color
          .match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number);
    return channels.reduce((sum, value, index) => {
      const channel = value / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][index] *
          (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  };
  const a = luminance(foreground),
    b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
async function login(page: Page, role = 'owner') {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(`${role}@demo.scigraph.test`);
  await page.getByLabel('Password', { exact: true }).fill('Research123!');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Research projects', exact: true })).toBeVisible();
}
async function route(page: Page, path: string) {
  // Preserve the same in-memory mock session while exercising a deep route.
  await page.evaluate((next) => {
    history.pushState({}, '', next);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test.describe('English graph prerequisites', () => {
  test.use({ locale: 'vi-VN' });

  test('keeps the missing-build reminder in English with a Vietnamese browser locale', async ({
    page,
  }) => {
    await login(page);
    await page.evaluate(async (modulePath) => {
      const { mockState } = await import(/* @vite-ignore */ modulePath);
      mockState.builds = [];
    }, '/src/mocks/state.ts');
    for (const path of ['graph', 'discovery']) {
      await route(page, `${project}/${path}`);
      await expect(page.getByText('No active graph yet', { exact: true })).toBeVisible();
      await expect(
        page.getByText(
          'A graph build must finish successfully before this research is available.',
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Open graph builds', exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
      await page.screenshot({ path: `test-results/no-build-${path}-english.png` });
    }
  });
});

test('collapsed navigation remains named, visible, and usable', async ({ page }) => {
  await login(page);
  await route(page, project);
  await expect(page.getByRole('heading', { name: 'Connected literature' })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  const library = page.getByRole('menuitem', { name: 'Paper library', exact: true });
  await expect(library.locator('.anticon').first()).toBeVisible();
  await library.click();
  await expect(page.getByRole('heading', { name: 'Project paper library' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(page.getByRole('link', { name: 'Members & permissions' })).toBeVisible();
});

test('a private Draft activates, locks its domain and restores its recorded Archived state', async ({
  page,
}) => {
  // Popup alignment must also work for users who request reduced motion.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Project name', { exact: true }).fill('Lifecycle research journey');
  await dialog.getByRole('button', { name: 'Create draft' }).click();
  await page.getByRole('link', { name: 'Lifecycle research journey' }).click();
  await page.getByText('Project settings', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Activate project', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Edit project', exact: true }).click();
  await dialog.getByLabel('Research domain', { exact: true }).click();
  await page.getByRole('option', { name: 'Computer Science' }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Activate project', exact: true }).click();
  await expect(dialog.getByText(/will be locked/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Activate project', exact: true }).click();
  await expect(page.getByRole('button', { name: /Archive project/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Edit project', exact: true }).click();
  await expect(dialog.getByText(/research domain is locked/)).toBeVisible();
  await expect(dialog.getByLabel('Research domain', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: /Archive project/ }).click();
  await expect(page.getByRole('button', { name: /Unarchive project/ })).toBeEnabled();
  const createdProjectPath = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Move to Recycle Bin', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL('/trash');
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await dialog.getByRole('button', { name: 'Restore project', exact: true }).click();
  await route(page, createdProjectPath);
  await page.getByText('Project settings', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unarchive project', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Archive project', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit project', exact: true })).toHaveCount(0);
});

test('keyboard users can dismiss a dialog and inspect graph evidence without the canvas', async ({
  page,
}) => {
  await login(page);
  const create = page.getByRole('button', { name: 'New project' });
  await create.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Project name', { exact: true }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Create draft' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();

  await route(page, `${project}/graph`);
  const entity = page.getByRole('button', { name: 'Method A', exact: true });
  await expect(entity).toBeVisible();
  await entity.focus();
  await page.keyboard.press('Enter');
  await expect(entity).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('heading', { name: 'Evidence and independent assertions' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /Open source paper/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close inspector' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog', { name: 'Source inspector' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(entity).toBeFocused();
  await expect(entity).toHaveAttribute('aria-pressed', 'false');
});

test('graph filters, layout and source inspection stay synchronized without extra API queries', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1720, height: 1080 });
  const errors: string[] = [];
  const queries: unknown[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (request.url().endsWith('/graph/query')) queries.push(request.postDataJSON());
  });
  await login(page);
  // Include a disconnected group to exercise full-graph selection without automatic isolation.
  await page.evaluate(async (modulePath) => {
    const { mockState } = await import(/* @vite-ignore */ modulePath);
    mockState.graph.nodes.push({
      ...mockState.graph.nodes[0],
      id: '00000000-0000-4000-8000-000000000991',
      label: 'Isolated concept',
    });
  }, '/src/mocks/state.ts');
  await route(page, `${project}/graph`);
  await expect(page.getByText('PROJECT OVERVIEW', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Find entity')).toHaveCount(0);
  await expect(page.locator('.live-graph-canvas')).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Source inspector' })).toHaveCount(0);
  const initialCanvas = await page.locator('.live-graph-canvas').boundingBox();
  expect(initialCanvas?.width).toBeGreaterThan(700);
  expect(initialCanvas?.height).toBeGreaterThan(300);
  await page.getByRole('button', { name: 'Expand graph', exact: true }).click();
  await expect(page.locator('.graph-expanded')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.graph-expanded')).toHaveCount(0);
  expect((initialCanvas?.y ?? 0) + (initialCanvas?.height ?? 0)).toBeLessThanOrEqual(1080);
  await page.getByRole('button', { name: 'Hypothesis C', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Evidence and independent assertions' }),
  ).toBeVisible();
  const graph = page.getByRole('region', { name: 'Graph visualization' });
  await expect(graph.locator('canvas').first()).toBeVisible();
  await graph.getByText('3D', { exact: true }).click();
  await expect(graph.locator('.live-graph-canvas-3d')).toBeVisible();
  const canvas3d = await graph.locator('.live-graph-canvas-3d').boundingBox();
  expect(canvas3d?.height).toBeGreaterThan(300);
  const webgl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  });
  if (!webgl) {
    await expect(graph.getByText('3D view is unavailable in this browser')).toBeVisible();
    await graph.getByRole('button', { name: 'Use 2D view' }).click();
  } else {
    await expect(graph.locator('.live-graph-canvas-3d canvas')).toBeVisible();
    await expect(page.locator('.graph-group-filter')).toContainText('All groups');
    await page.getByRole('button', { name: 'Method A', exact: true }).click();
    await expect(page.locator('.graph-group-filter')).toContainText('All groups');
    await page.getByRole('button', { name: 'Hypothesis C', exact: true }).click();
    await expect(graph.getByText('3D view is unavailable in this browser')).toHaveCount(0);
    await graph.getByRole('combobox', { name: 'Graph labels' }).click();
    await page.getByRole('option', { name: 'All labels' }).click();
    await graph.getByRole('combobox', { name: 'Graph labels' }).click();
    await page.getByRole('option', { name: 'Key labels' }).click();
    await expect(graph.getByRole('button', { name: 'Focus connected group' })).toBeVisible();
    await graph.getByRole('button', { name: 'Focus connected group' }).click();
    await graph.getByRole('button', { name: 'Fit graph', exact: true }).click();
    await page.getByRole('button', { name: 'Expand graph', exact: true }).click();
    const expandedCanvas = await graph.locator('.live-graph-canvas-3d').boundingBox();
    expect(expandedCanvas!.height).toBeGreaterThan(600);
    expect(expandedCanvas!.y + expandedCanvas!.height).toBeLessThanOrEqual(1080);
    await page.screenshot({ path: 'test-results/graph-expanded-3d.png' });
    await page.keyboard.press('Escape');
    await route(page, project);
    await expect(page.getByRole('heading', { name: 'Connected literature' })).toBeVisible();
    await route(page, `${project}/graph`);
    await expect(graph.locator('.live-graph-canvas-3d canvas')).toBeVisible();
    await expect(page.locator('.graph-group-filter')).toContainText('All groups');
    await expect(
      page.getByRole('heading', { name: 'Evidence and independent assertions' }),
    ).toBeVisible();
    await graph.getByText('2D', { exact: true }).click();
  }
  await expect(graph.locator('.live-graph-canvas-3d')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Relation status' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Observation B', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unresolved concept', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Requires review', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Evidence and independent assertions' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Focus selection', exact: true }).click();
  await page.getByRole('textbox', { name: 'Filter graph items' }).fill('Unresolved');
  await expect(page.getByRole('button', { name: 'Hypothesis C', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Unresolved concept', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Filter graph items' }).fill('');
  await page.getByRole('combobox', { name: 'Graph layout' }).click();
  await page.getByRole('option', { name: 'Circle', exact: true }).click();
  await page.getByRole('combobox', { name: 'Graph labels' }).click();
  await page.getByRole('option', { name: 'Selected only', exact: true }).click();
  await expect(
    page.locator('.graph-stage-toolbar').getByTitle('Selected only', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.getByRole('button', { name: 'Fit graph', exact: true }).click();
  await page.getByRole('button', { name: 'Hypothesis C', exact: true }).click();
  await page.getByRole('button', { name: 'Focus selection', exact: true }).click();
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.getByRole('button', { name: 'Hypothesis C', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(graph.locator('canvas').first()).toBeVisible();
  expect(queries).toEqual([{ queryType: 'SEARCH', maxDepth: 1, maxNodes: 500, offset: 0 }]);
  await route(page, project);
  await route(page, project + '/graph');
  await expect(page.getByText('PROJECT OVERVIEW', { exact: true })).toBeVisible();
  await expect(
    page.locator('.graph-stage-toolbar').getByTitle('Circle', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hypothesis C', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(queries).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('all entities keeps every relation and shares group filters across 2D and 3D', async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page.evaluate(async (modulePath) => {
    const { mockState } = await import(/* @vite-ignore */ modulePath);
    const nodeId = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
    const node = mockState.graph.nodes[0];
    const edge = mockState.graph.edges[0];
    mockState.graph.nodes = Array.from({ length: 121 }, (_, index) => ({
      ...node,
      id: nodeId(5000 + index),
      label: `Entity ${String(index).padStart(3, '0')}`,
    }));
    mockState.graph.edges = Array.from({ length: 119 }, (_, index) => ({
      ...edge,
      id: nodeId(6000 + index),
      sourceId: nodeId(5000),
      targetId: nodeId(5001 + index),
    }));
  }, '/src/mocks/state.ts');
  await route(page, `${project}/graph`);
  await expect(page.getByText('PROJECT OVERVIEW', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Entity type' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Relation status' })).toHaveCount(0);
  const entityFilter = await page
    .locator('.graph-filter-bar > .ant-space .ant-select')
    .first()
    .boundingBox();
  const groupFilter = await page.locator('.graph-group-filter').boundingBox();
  const expandGraph = await page.getByRole('button', { name: 'Expand graph' }).boundingBox();
  expect(entityFilter!.x).toBeLessThan(groupFilter!.x);
  expect(groupFilter!.x + groupFilter!.width).toBeLessThan(expandGraph!.x);
  expect(Math.abs(entityFilter!.y - expandGraph!.y)).toBeLessThan(12);
  const filterRowOffset = () =>
    page.locator('.graph-filter-bar').evaluate((bar) => {
      const control = bar.querySelector('.ant-space')!;
      return control.getBoundingClientRect().top - bar.getBoundingClientRect().top;
    });
  const initialFilterY = await filterRowOffset();
  await page.getByRole('combobox', { name: 'Number of graph entities' }).click();
  await page.getByRole('option', { name: 'All entities' }).click();
  await expect(page.getByText(/All 121 entities and 119 relations in 3D/)).toBeVisible();
  expect(await filterRowOffset()).toBe(initialFilterY);
  await expect(page.getByRole('button', { name: 'Next graph page' })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Connected group' }).click();
  await page.getByRole('option', { name: /Group 2: Entity 120 \(1\)/ }).click();
  await expect(page.getByText(/All 1 entity and 0 relations in 3D/)).toBeVisible();
  await page.getByText('2D', { exact: true }).click();
  await expect(page.getByText(/All 1 entity and 0 relations in 2D/)).toBeVisible();
  await expect(page.locator('.graph-group-filter')).toContainText('Group 2');

  await page.getByRole('combobox', { name: 'Connected group' }).click();
  await page.getByRole('option', { name: 'All groups (2)' }).click();
  await expect(page.getByText(/All 121 entities and 119 relations in 2D/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next graph page' })).toHaveCount(0);
  const layout = await page.getByRole('combobox', { name: 'Graph layout' }).boundingBox();
  const dimension = await page.locator('.graph-stage-toolbar .ant-segmented').boundingBox();
  expect(layout!.x + layout!.width).toBeLessThan(dimension!.x);
  await page.getByRole('combobox', { name: 'Graph layout' }).click();
  await expect(page.getByRole('option', { name: 'Network' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByText('3D', { exact: true }).click();
  await expect(page.getByText(/All 121 entities and 119 relations in 3D/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next graph page' })).toHaveCount(0);
});

test('mobile graph fits the viewport and its inspector returns focus to the selected item', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await route(page, `${project}/graph`);
  const entity = page.getByRole('button', { name: 'Method A', exact: true });
  await entity.click();
  const inspector = page.getByRole('dialog', { name: 'Source inspector' });
  await expect(
    inspector.getByRole('heading', { name: 'Evidence and independent assertions' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(inspector).toHaveCount(0);
  await expect(entity).toBeFocused();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);
});

test('empty graph search and insufficient evidence have recoverable states', async ({ page }) => {
  await login(page);
  await route(page, `${project}/graph`);
  await page.getByLabel('Filter graph items').fill('no-matching-synthetic-entity');
  await expect(page.getByText('No matching entities in this view.')).toBeVisible();
  await page.getByLabel('Filter graph items').fill('');
  await expect(page.getByRole('button', { name: 'Method A', exact: true })).toBeVisible();
  await route(page, `${project}/workspace`);
  await page.getByRole('button', { name: 'New chat' }).first().click();
  await page.getByLabel('Research question').fill('What supports this unknown hypothesis?');
  await page.getByRole('button', { name: 'Ask the graph' }).click();
  await expect(
    page.getByText("I couldn't verify this from the active graph", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /Open source paper/ })).toHaveCount(0);
  await page.getByLabel('Research question').fill('What supports observation B?');
  await page.getByRole('button', { name: 'Ask the graph' }).click();
  await expect(page.getByRole('button', { name: 'Hide evidence' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View evidence in paper' }).first()).toBeVisible();
});

test('theme preference persists and rendered buttons and metadata remain readable', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await login(page);
  await route(page, `${project}/papers`);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const primary = page.getByRole('button', { name: 'Add papers', exact: true });
  await expect(primary).toBeVisible();
  await expect
    .poll(async () =>
      primary
        .evaluate((element) => {
          const style = getComputedStyle(element);
          return [style.color, style.backgroundColor];
        })
        .then(([fg, bg]) => contrast(fg, bg)),
    )
    .toBeGreaterThanOrEqual(4.5);
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await route(page, `${project}/papers/${id(31)}`);
  const sidebar = page.locator('.sidebar');
  const sidebarBackground = await sidebar.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  const contentBackground = await page
    .locator('body')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(contrast(sidebarBackground, contentBackground)).toBeGreaterThanOrEqual(4.5);
  const navigationItem = sidebar.getByRole('menuitem', { name: 'Trash' });
  const navigationColors = await navigationItem.evaluate((element) => [
    getComputedStyle(element).color,
    getComputedStyle(element.closest('.sidebar')!).backgroundColor,
  ]);
  expect(contrast(navigationColors[0], navigationColors[1])).toBeGreaterThanOrEqual(4.5);
  const projectLabelColors = await sidebar
    .locator('.project-label strong')
    .evaluate((element) => [
      getComputedStyle(element).color,
      getComputedStyle(element.closest('.project-label')!).backgroundColor,
    ]);
  expect(contrast(projectLabelColors[0], projectLabelColors[1])).toBeGreaterThanOrEqual(4.5);
  await expect
    .poll(async () => {
      const colors = await sidebar
        .getByRole('menuitem', { name: 'Paper library' })
        .evaluate((element) => [
          getComputedStyle(element).color,
          getComputedStyle(element).backgroundColor,
        ]);
      return contrast(colors[0], colors[1]);
    })
    .toBeGreaterThanOrEqual(4.5);
  const label = page.locator('.ant-descriptions-item-label').first();
  await expect(label).toBeVisible();
  const color = await label.evaluate((element) => getComputedStyle(element).color);
  expect(contrast(color, 'rgb(255, 255, 255)')).toBeGreaterThanOrEqual(4.5);
  const status = page.locator('[data-status="READY"]').first();
  const statusColors = await status.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.color, style.backgroundColor];
  });
  expect(contrast(statusColors[0], statusColors[1])).toBeGreaterThanOrEqual(4.5);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
test('light mode panels and control outlines stay distinct across shared screens', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  const loginCard = page.locator('.login-card');
  await expect(loginCard).toBeVisible();
  const cardColors = await loginCard.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderTopColor, style.backgroundColor];
  });
  expect(contrast(cardColors[0], cardColors[1])).toBeGreaterThanOrEqual(2);
  await login(page);
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  const dialogInput = page.getByRole('dialog').getByLabel('Project name', { exact: true });
  await expect(dialogInput).toBeVisible();
  const dialogColors = await dialogInput.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderTopColor, style.backgroundColor];
  });
  expect(contrast(dialogColors[0], dialogColors[1])).toBeGreaterThanOrEqual(3);
  await page.keyboard.press('Escape');
  await route(page, `${project}/papers`);
  const row = page.locator('.ant-table-row td').first();
  await expect(row).toBeVisible();
  await expect(row).toHaveCSS('border-bottom-width', '1px');
  await expect
    .poll(async () => {
      const divider = await row.evaluate((element) => getComputedStyle(element).borderBottomColor);
      const surface = await page
        .locator('.surface')
        .first()
        .evaluate((element) => getComputedStyle(element).backgroundColor);
      return /rgb\(/.test(divider) && /rgb\(/.test(surface) ? contrast(divider, surface) : 0;
    })
    .toBeGreaterThanOrEqual(2);
  await route(page, `${project}/graph`);
  const search = page.locator('.graph-filter-bar');
  await expect(search).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Graph view' }).getByText('2D').click();
  await expect(search).toHaveCSS('border-bottom-width', '1px');
  const colors = await search.evaluate((element) => {
    const panel = getComputedStyle(element);
    const input = getComputedStyle(element.querySelector('.ant-btn')!);
    return {
      panel: panel.borderBottomColor,
      surface: panel.backgroundColor,
      control: input.borderTopColor,
      inputSurface: input.backgroundColor,
    };
  });
  expect(contrast(colors.panel, colors.surface)).toBeGreaterThanOrEqual(2);
  expect(contrast(colors.control, colors.inputSurface)).toBeGreaterThanOrEqual(3);
  expect(contrast(colors.control, colors.surface)).toBeGreaterThanOrEqual(4.5);
  const grid = await page.locator('.live-graph-canvas').evaluate((element) => {
    const style = getComputedStyle(element);
    return [
      style.backgroundImage,
      style.getPropertyValue('--grid-line').trim(),
      style.backgroundColor,
    ];
  });
  expect(grid[0]).toContain('radial-gradient');
  expect(contrast(grid[1], grid[2])).toBeLessThan(contrast(colors.panel, colors.surface));
  await route(page, `${project}/workspace`);
  await page.getByRole('button', { name: 'New chat' }).first().click();
  const composer = page.locator('.chat-composer-form');
  await expect(composer).toBeVisible();
  await expect(composer).toHaveCSS('border-top-width', '1px');
  const composerColors = await composer.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderTopColor, style.backgroundColor];
  });
  expect(contrast(composerColors[0], composerColors[1])).toBeGreaterThanOrEqual(3);
});

test('OWNER creates a private Draft and uses Project-scoped navigation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name', { exact: true }).fill('Browser research draft');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await page.getByRole('link', { name: 'Browser research draft' }).click();
  const draftPath = new URL(page.url()).pathname;
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(`/api/v1${draftPath}/`) || path === '/api/v1/jobs') requests.push(path);
  });
  for (const path of [
    'papers',
    'builds',
    'graph',
    'workspace',
    'discovery',
    'curation',
    'findings',
  ]) {
    await route(page, `${draftPath}/${path}`);
    await expect(page.getByRole('heading', { name: 'Project setup required' })).toBeVisible();
    const setup = page.getByRole('alert').filter({ hasText: 'This Project is still a draft' });
    await expect(setup).toBeVisible();
    await expect(setup).not.toHaveClass(/ant-alert-error/);
  }
  expect(requests).toEqual([]);
  await page.getByRole('link', { name: 'Open Project setup' }).click();
  await expect(page.getByRole('heading', { name: 'Browser research draft' })).toBeVisible();
  await page.getByText('Project settings', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Activate project' })).toBeDisabled();
  await expect(page.getByText('Visibility: Private')).toBeVisible();
  await route(page, project);
  await expect(page.getByRole('heading', { name: 'Connected literature' })).toBeVisible();
  await page.getByText('Project settings', { exact: true }).click();
  await page.getByRole('button', { name: 'Edit project' }).click();
  await expect(page.getByRole('dialog').getByText(/The research domain is locked/)).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('Research domain', { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'Graph builds', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start Full Build (0 Papers)' })).toBeDisabled();
  const selection = page.getByRole('table').last();
  await selection.getByRole('checkbox').nth(1).check();
  await page.getByRole('button', { name: 'Start Full Build (1 Papers)' }).click();
  await expect(page.getByRole('heading', { name: 'Graph build 2' })).toBeVisible();
  await expect(page.locator('[data-status="ACTIVE"]').first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Explore active graph' })).toBeVisible();
  expect(errors).toEqual([]);
});
test('single candidate import and reference batch cancellation stay separate', async ({ page }) => {
  await login(page);
  const ingestionRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && /papers\/import|paper-ingestion-batches/.test(request.url()))
      ingestionRequests.push(request.url());
  });
  await route(page, `${project}/papers`);
  await page.getByRole('button', { name: 'Add papers' }).click();
  await expect(page.getByRole('button', { name: 'Choose PDFs', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Ingestion method' }).click();
  await page.getByRole('option', { name: 'Search papers', exact: true }).click();
  await page.getByLabel('Keywords').fill('graph methods');
  await page.getByLabel('Year from', { exact: true }).fill('2020');
  await page.getByLabel('Year from', { exact: true }).fill('');
  await page.getByLabel('Year to', { exact: true }).fill('2026');
  await page.getByLabel('Year to', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Search candidates' }).click();
  await expect(page.getByText('Synthetic candidate paper', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ingest selected candidates (0)' })).toBeDisabled();
  await page.getByRole('dialog').getByRole('checkbox').last().check();
  await page.getByRole('button', { name: 'Ingest selected candidates (1)' }).click();
  await expect(page.getByText(/Paper added successfully/)).toBeVisible();
  expect(ingestionRequests).toHaveLength(1);
  expect(ingestionRequests[0]).toContain('/papers/import');
  await page.getByRole('combobox', { name: 'Ingestion method' }).click();
  await page.getByRole('option', { name: 'DOI', exact: true }).click();
  await page
    .getByLabel('DOI references — one per line')
    .fill(Array.from({ length: 12 }, (_, index) => `10.1234/example-${index}`).join('\n'));
  await page.getByRole('button', { name: 'Start reference batch' }).click();
  await expect(
    page.getByText('Batch accepted. Progress is available in the Library.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ingestion progress' })).toBeVisible();
  await page.getByRole('button', { name: 'Request cancellation' }).click();
  await expect(page.getByText('Cancel requested', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Refresh progress' }).click();
  await expect(page.getByText('Partially cancelled', { exact: true })).toBeVisible();
  await route(page, `${project}/papers/${id(32)}`);
  await expect(page.getByRole('button', { name: 'Preview full text' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download PDF' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview full text' }).click();
  await expect(page.getByRole('dialog').locator('iframe')).toHaveAttribute('src', /^blob:/);
});
test('dense 3D graph labels stay separated and selected neighbors stand out', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1720, height: 1080 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  await page.evaluate(async () => {
    const modulePath = '/src/mocks/state.ts';
    const { mockState } = (await import(modulePath)) as {
      mockState: {
        graph: {
          nodes: { id: string; label: string; nodeType: string }[];
          edges: { id: string; sourceId: string; targetId: string }[];
        };
      };
    };
    const node = mockState.graph.nodes[0];
    const edge = mockState.graph.edges[0];
    mockState.graph.nodes = Array.from({ length: 48 }, (_, index) => ({
      ...node,
      id: `visual-entity-${index}`,
      label: `Scientific concept ${index + 1}`,
      nodeType: ['METHOD', 'DATASET', 'CONCEPT'][index % 3],
    }));
    mockState.graph.edges = Array.from({ length: 72 }, (_, index) => ({
      ...edge,
      id: `visual-relation-${index}`,
      sourceId: `visual-entity-${index % 48}`,
      targetId: `visual-entity-${index < 48 ? (index + 1) % 48 : (index * 7 + 5) % 48}`,
    }));
  });
  await route(page, `${project}/graph`);
  await expect(page.getByText('PROJECT OVERVIEW', { exact: true })).toBeVisible();
  const graph = page.getByRole('region', { name: 'Graph visualization' });
  await expect(graph.locator('.live-graph-canvas-3d')).toBeVisible();
  const webgl = await page.evaluate(() =>
    Boolean(document.createElement('canvas').getContext('webgl2')),
  );
  if (!webgl) {
    await expect(graph.getByText('3D view is unavailable in this browser')).toBeVisible();
    return;
  }
  const labels = graph.locator('.graph-3d-node-label');
  const rectangles = () =>
    labels.evaluateAll((elements) =>
      elements
        .filter((element) => getComputedStyle(element).visibility === 'visible')
        .map((element) => element.getBoundingClientRect().toJSON()),
    );
  await expect.poll(async () => (await rectangles()).length).toBeGreaterThan(2);
  const placed = await rectangles();
  for (const [index, rect] of placed.entries()) {
    for (const other of placed.slice(index + 1)) {
      expect(
        rect.x < other.right &&
          rect.right > other.x &&
          rect.y < other.bottom &&
          rect.bottom > other.y,
      ).toBe(false);
    }
  }
  await page.getByRole('button', { name: 'Scientific concept 1', exact: true }).click();
  await expect(graph.locator('.graph-3d-node-label.is-highlighted')).toHaveText(
    'Scientific concept 1',
  );
  await expect
    .poll(() => graph.locator('.graph-3d-node-label.is-dimmed').count())
    .toBeGreaterThan(0);
  await expect(graph.getByRole('button', { name: 'Show spatial guide' })).toHaveCount(0);
  const canvas = graph.locator('.live-graph-canvas-3d canvas');
  const originalCanvas = await canvas.elementHandle();
  const selectedLabel = graph.locator('.graph-3d-node-label.is-highlighted');
  for (const appearance of ['light', 'dark', 'light']) {
    if (appearance !== (await page.locator('html').getAttribute('data-theme'))) {
      await page.getByRole('button', { name: 'Toggle theme' }).click();
    }
    const colors = await graph.locator('.live-graph-canvas-3d').evaluate((element) => {
      const label = element.querySelector('.graph-3d-node-label.is-highlighted')!;
      const hint = element.parentElement!.querySelector('.graph-map-hint')!;
      return {
        background: getComputedStyle(element).backgroundColor,
        label: [getComputedStyle(label).color, getComputedStyle(label).backgroundColor],
        hint: getComputedStyle(hint).color,
      };
    });
    expect(colors.background).toBe(
      appearance === 'light' ? 'rgb(244, 247, 248)' : 'rgb(16, 33, 38)',
    );
    expect(contrast(colors.label[0], colors.label[1])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.hint, colors.background)).toBeGreaterThanOrEqual(4.5);
    await expect
      .poll(async () => {
        const [foreground, background] = await graph
          .locator('.graph-viewport-tools')
          .getByRole('button', { name: 'Fit graph' })
          .evaluate((button) => {
            const style = getComputedStyle(button);
            return [style.color, style.backgroundColor];
          });
        return contrast(foreground, background);
      })
      .toBeGreaterThanOrEqual(4.5);
    await expect(selectedLabel).toHaveText('Scientific concept 1');
    expect(await canvas.evaluate((element, original) => element === original, originalCanvas)).toBe(
      true,
    );
  }
  await graph.getByText('2D', { exact: true }).click();
  await expect(graph.getByRole('combobox', { name: 'Graph layout', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('build papers open readable details and return to the same build', async ({ page }) => {
  await login(page);
  await route(page, `${project}/builds/${id(70)}`);
  await expect(page.getByRole('heading', { name: 'Graph build 1' })).toBeVisible();
  const papers = page.getByRole('region', { name: 'Papers used for this build' });
  await expect(papers.getByText('PDF SHA-256')).toHaveCount(0);
  await papers.getByRole('link', { name: 'Synthetic scientific source 1' }).click();
  await expect(page.getByRole('heading', { name: 'About this paper' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Read the paper' })).toBeVisible();
  await expect(page.getByText('SHA-256')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to build 1' }).click();
  await expect(page.getByRole('heading', { name: 'Graph build 1' })).toBeVisible();
});

test('paper preview maximizes and restores without reloading the PDF', async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 1080 });
  await login(page);
  await route(page, `${project}/papers/${id(31)}`);
  const previewButton = page.getByRole('button', { name: 'Preview full text' });
  await previewButton.click();
  const frame = page.getByTitle('Paper PDF preview');
  await expect(frame).toBeVisible();
  const originalFrame = await frame.elementHandle();
  const source = await frame.getAttribute('src');
  const normal = await page.getByRole('dialog').evaluate((element) => ({
    width: (element as HTMLElement).offsetWidth,
    height: (element as HTMLElement).offsetHeight,
  }));
  await page.getByRole('button', { name: 'Maximize preview' }).click();
  const maximized = await page.getByRole('dialog').evaluate((element) => ({
    width: (element as HTMLElement).offsetWidth,
    height: (element as HTMLElement).offsetHeight,
  }));
  expect(maximized!.width).toBeGreaterThan(normal!.width);
  expect(maximized!.height).toBeGreaterThan(normal!.height);
  expect(await frame.evaluate((element, original) => element === original, originalFrame)).toBe(
    true,
  );
  await expect(frame).toHaveAttribute('src', source!);
  await page.getByRole('button', { name: 'Restore preview size' }).click();
  expect(
    await page.getByRole('dialog').evaluate((element) => (element as HTMLElement).offsetWidth),
  ).toBe(normal.width);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Maximize preview' }).click();
  const mobile = await page.getByRole('dialog').boundingBox();
  expect(mobile!.x).toBeGreaterThanOrEqual(0);
  expect(mobile!.y + mobile!.height).toBeLessThanOrEqual(844);
  expect(mobile!.x + mobile!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expect(frame).toHaveAttribute('src', source!);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(previewButton).toBeFocused();
});

test('entity mentions and remote Discovery selection beyond the first 100 nodes', async ({
  page,
}) => {
  await login(page);
  await page.evaluate(async () => {
    const modulePath = '/src/mocks/state.ts';
    const { mockState } = (await import(modulePath)) as {
      mockState: { graph: { nodes: { id: string; label: string; paperMentions?: string[] }[] } };
    };
    const fixtureId = (value: number) =>
      `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
    const template = mockState.graph.nodes[0];
    template.paperMentions = [fixtureId(32)];
    mockState.graph.nodes.push(
      ...Array.from({ length: 96 }, (_, index) => ({
        ...template,
        id: fixtureId(1000 + index),
        label: `Additional concept ${index}`,
      })),
      { ...template, id: fixtureId(2000), label: 'Outside source' },
      { ...template, id: fixtureId(2001), label: 'Outside target' },
    );
  });
  await route(page, `${project}/graph`);
  await expect(page.getByText(/full project graph/i)).toBeVisible();
  await page.getByRole('combobox', { name: 'Number of graph entities' }).click();
  await page.getByRole('option', { name: 'Top 500 connected' }).click();
  await page.getByRole('textbox', { name: 'Filter graph items' }).fill('Method A');
  await page.getByRole('button', { name: 'Method A', exact: true }).click();
  const mentions = page.getByRole('region', { name: 'Paper mentions' });
  await expect(mentions.getByRole('link', { name: 'Open mentioning paper 1' })).toHaveAttribute(
    'href',
    `${project}/papers/${id(32)}`,
  );
  await expect(mentions.getByText(/mention alone does not establish/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog', { name: 'Source inspector' })).toBeVisible();
  await expect(mentions).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await route(page, `${project}/discovery`);
  await expect(page.getByRole('combobox', { name: 'Source entity' })).toBeVisible();
  for (const [field, name] of [
    ['Source entity', 'Outside source'],
    ['Target entity', 'Outside target'],
  ]) {
    const request = page.waitForRequest(
      (item) => item.url().endsWith('/graph/query') && item.postDataJSON()?.text === name,
    );
    await page.getByRole('combobox', { name: field }).click();
    await page.getByRole('combobox', { name: field }).fill(name);
    await page.getByRole('option', { name, exact: true }).click();
    expect((await request).postDataJSON()).toEqual({
      queryType: 'SEARCH',
      text: name,
      maxNodes: 100,
    });
  }
  const submitted = page.waitForRequest((item) => item.url().endsWith('/graph/hidden-paths'));
  await page.getByRole('button', { name: 'Discover paths' }).click();
  expect((await submitted).postDataJSON()).toEqual({
    sourceEntityId: id(2000),
    targetEntityId: id(2001),
    maxHops: 3,
  });
  await expect(
    page.getByText('No grounded path found in this scope', { exact: true }),
  ).toBeVisible();
});

test('Hidden connections offers explored graph entities before typing', async ({ page }) => {
  await login(page);
  await route(page, `${project}/graph`);
  await expect(page.getByRole('button', { name: 'Method A', exact: true })).toBeVisible();
  await route(page, `${project}/discovery`);
  await expect(page.getByText('Active build 1', { exact: true })).toBeVisible();
  const source = page.getByRole('combobox', { name: 'Source entity' });
  await source.click();
  await expect(source).toHaveValue('');
  await page.getByRole('option', { name: 'Method A', exact: true }).click();
  const target = page.getByRole('combobox', { name: 'Target entity' });
  await target.click();
  const targetList = page.locator(`#${await target.getAttribute('aria-controls')}`);
  await targetList.getByRole('option', { name: 'Observation B', exact: true }).click();
  const request = page.waitForRequest((item) => item.url().endsWith('/graph/hidden-paths'));
  await page.getByRole('button', { name: 'Discover paths' }).click();
  expect((await request).postDataJSON()).toEqual({
    sourceEntityId: id(80),
    targetEntityId: id(81),
    maxHops: 3,
  });
  await expect(
    page.getByText('No grounded path found in this scope', { exact: true }),
  ).toBeVisible();
});

test('a Draft recovers when Admin makes a shared Domain available', async ({ page }) => {
  await login(page);
  await page.evaluate(async () => {
    const modulePath = '/src/mocks/state.ts';
    const { mockState } = await import(modulePath);
    mockState.domains = [];
  });
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('No active research domains available')).toBeVisible();
  await dialog.getByLabel('Project name').fill('Domain setup recovery');
  await dialog.getByRole('button', { name: 'Create draft' }).click();
  await page.getByRole('link', { name: 'Domain setup recovery' }).click();
  const setup = page.getByRole('region', { name: 'Project activation' });
  await expect(setup.getByText('Waiting for an active research domain')).toBeVisible();
  await expect(setup.getByRole('button', { name: 'Activate project' })).toBeDisabled();
  await page.evaluate(async () => {
    const statePath = '/src/mocks/state.ts';
    const fixturePath = '/src/mocks/fixtures.ts';
    const { mockState } = await import(statePath);
    const { domain } = await import(fixturePath);
    mockState.domains.push(structuredClone(domain));
  });
  await setup.getByRole('button', { name: 'Refresh domains' }).click();
  await expect(setup.getByText('Choose an active research domain')).toBeVisible();
  await setup.getByRole('button', { name: 'Choose research domain' }).click();
  await dialog.getByLabel('Research domain', { exact: true }).click();
  await page.getByRole('option', { name: 'Computer Science', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  await setup.getByRole('button', { name: 'Activate project' }).click();
  await dialog.getByRole('button', { name: 'Activate project' }).click();
  await expect(page.getByRole('region', { name: 'Project activation' })).toHaveCount(0);
});

test('Q&A, discovery continuation and immutable Finding views', async ({ page }) => {
  await login(page);
  await route(page, `${project}/workspace`);
  await page.getByRole('button', { name: 'New chat' }).first().click();
  await page.getByLabel('Research question').fill('What supports observation B?');
  await page.getByRole('button', { name: 'Ask the graph' }).click();
  await expect(page.getByText(/The fictional sources support/)).toBeVisible();
  await page.getByRole('button', { name: 'Save research finding' }).click();
  await page.getByLabel('Finding title (optional)').fill('Saved Q&A evidence');
  const saveQuestion = page.waitForRequest(
    (item) => item.method() === 'POST' && item.url().endsWith('/findings'),
  );
  await page.getByRole('button', { name: 'Save finding', exact: true }).click();
  const questionInput = (await saveQuestion).postDataJSON();
  expect(questionInput).toEqual({
    resultType: 'SCIENTIFIC_QA',
    resultReferenceId: expect.any(String),
    title: 'Saved Q&A evidence',
  });
  await page.getByRole('link', { name: 'Open saved finding' }).click();
  await expect(page.getByRole('heading', { name: 'Saved Q&A evidence' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Original saved snapshot' })).toBeVisible();
  await page.getByRole('link', { name: 'Graph explorer', exact: true }).click();
  await page.getByRole('button', { name: 'Method A', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Evidence and independent assertions' }),
  ).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('link', { name: 'Hidden connections', exact: true }).click();
  await page.getByRole('combobox', { name: 'Source entity' }).click();
  await page.getByRole('combobox', { name: 'Source entity' }).fill('Method A');
  await page.getByRole('option', { name: 'Method A', exact: true }).click();
  await page.getByRole('combobox', { name: 'Target entity' }).click();
  await page.getByRole('combobox', { name: 'Target entity' }).fill('Hypothesis C');
  await page
    .locator('#targetEntityId_list')
    .getByRole('option', { name: 'Hypothesis C', exact: true })
    .click();
  await page.getByRole('button', { name: 'Discover paths' }).click();
  await expect(page.getByRole('heading', { name: '2 evidence-backed hops' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('heading', { name: '2 evidence-backed hops' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Page 2' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save this path' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Save this path' }).click();
  await page.getByLabel('Finding title (optional)').fill('Saved path evidence');
  await page.getByRole('button', { name: 'Save finding', exact: true }).click();
  await page.getByRole('link', { name: 'Open saved finding' }).click();
  await expect(page.getByRole('heading', { name: 'Saved path evidence' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Original saved snapshot' })).toBeVisible();
  await page.getByRole('link', { name: 'Research findings', exact: true }).click();
  await page.getByRole('link', { name: 'Historical candidate path' }).click();
  await expect(page.getByRole('heading', { name: 'Original saved snapshot' })).toBeVisible();
});
for (const [action, type, targetId] of [
  ['Merge existing entities', 'MERGE_EXISTING_ENTITIES', id(80)],
  ['Delete existing entity', 'DELETE_EXISTING_ENTITY', id(83)],
  ['Delete existing relation', 'DELETE_EXISTING_RELATION', id(90)],
]) {
  test(`curation searches existing targets for ${action}`, async ({ page }) => {
    await login(page);
    await route(page, `${project}/curation`);
    await page.getByRole('button', { name: 'Apply curation action' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Action' }).click();
    await page.getByRole('option', { name: action, exact: true }).click();
    if (type === 'DELETE_EXISTING_RELATION') {
      await dialog.getByLabel('Find relations by entity name').fill('Method A');
      await dialog.getByRole('button', { name: 'Find relations', exact: true }).click();
      await dialog.getByRole('combobox', { name: 'Existing target' }).click();
      await page
        .getByRole('option', { name: /Supports/ })
        .first()
        .click();
    } else {
      const input = dialog.getByRole('combobox', { name: 'Existing target' });
      const name = type === 'MERGE_EXISTING_ENTITIES' ? 'Method A' : 'Unresolved concept';
      await input.click();
      await input.fill(name);
      await page.locator('#targetId_list').getByRole('option', { name, exact: true }).click();
      if (type === 'MERGE_EXISTING_ENTITIES') {
        const merge = dialog.getByRole('combobox', { name: 'Merge into existing entity' });
        await merge.click();
        await merge.fill('Unresolved concept');
        await page
          .locator('#mergeTargetEntityId_list')
          .getByRole('option', { name: 'Unresolved concept', exact: true })
          .click();
      }
    }
    await dialog.getByLabel('Reason').fill('Verified correction against source evidence');
    const command = page.waitForRequest((item) => item.url().endsWith('/graph/curation-actions'));
    await dialog.getByRole('button', { name: 'Apply action', exact: true }).click();
    const request = await command;
    expect(request.postDataJSON()).toEqual({
      actionType: type,
      targetId,
      reason: 'Verified correction against source evidence',
      ...(type === 'MERGE_EXISTING_ENTITIES' ? { mergeTargetEntityId: id(83) } : {}),
    });
    expect(request.headers()['idempotency-key']).toBeTruthy();
    await expect(dialog).toHaveCount(0);
  });
}

test('uploads a PDF using only the file multipart field', async ({ page }) => {
  await login(page);
  await route(page, `${project}/papers`);
  await page.evaluate(() => {
    const fields: string[] = [];
    const append = FormData.prototype.append;
    FormData.prototype.append = function (name: string, value: string | Blob, filename?: string) {
      fields.push(name);
      Reflect.apply(append, this, filename === undefined ? [name, value] : [name, value, filename]);
    };
    Object.assign(window, { observedUploadFields: fields });
  });
  await page.getByRole('button', { name: 'Add papers' }).click();
  await page
    .getByRole('dialog')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'synthetic.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\nsynthetic frontend fixture'),
    });
  await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByLabel('Requested content access')).toHaveCount(0);
  const sent = page.waitForRequest((request) => request.url().endsWith('/papers/upload'));
  await page.getByRole('button', { name: 'Upload selected PDFs (1)' }).click();
  const request = await sent;
  expect(request.headers()['idempotency-key']).toBeTruthy();
  expect(await page.evaluate(() => Reflect.get(window, 'observedUploadFields'))).toEqual(['file']);
  await expect(page.getByRole('status')).toContainText('1 created');
});
test('Researcher and Curator get only their Project capabilities', async ({ page }) => {
  await login(page, 'researcher');
  await route(page, `${project}/builds`);
  await expect(page.getByRole('link', { name: 'Build 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Start Full Build/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Scientific review', exact: true })).toBeVisible();
  await login(page, 'curator');
  await route(page, `${project}/curation`);
  await expect(page.getByRole('link', { name: 'Research workspace', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Requires review', exact: true }).click();
  await page.getByRole('button', { name: 'Accept assertion', exact: true }).click();
  await page.getByLabel('Reason', { exact: true }).fill('Evidence checked against the source');
  await page.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Requires review', exact: true })).toBeVisible();
});
test('Admin stays outside private Projects and removed/blocked scopes stay closed', async ({
  page,
}) => {
  await login(page, 'admin');
  await expect(page.getByText('No accessible projects in this view')).toBeVisible();
  await route(page, project);
  await expect(page.getByRole('alert')).toContainText(
    'The request could not be completed. Please try again.',
  );
  await expect(page.getByRole('alert')).not.toContainText('RESOURCE_NOT_FOUND');
  await expect(page.getByRole('button', { name: 'Edit project' })).toHaveCount(0);
  await route(page, '/admin/users');
  await expect(page.getByRole('button', { name: 'Change status' }).first()).toBeVisible();
  await route(page, '/billing');
  await expect(page.getByRole('main').getByText('Page not found')).toBeVisible();
  for (const path of ['/communities', `${project}/communities`]) {
    await route(page, path);
    await expect(page.getByRole('main').getByText('Page not found')).toBeVisible();
    await expect(page.getByText('This feature is not available yet')).toHaveCount(0);
    await expect(page).toHaveTitle('SciGraph — Page not found');
  }
  await route(page, '/exports');
  await expect(page.getByText('This feature is not available yet')).toBeVisible();
});
test('Admin dashboard presents access, domains, and audit actions', async ({ page }) => {
  await login(page, 'admin');
  await route(page, '/admin');
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Account management' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: /Domain catalog/ })).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('link', { name: 'audit Audit trail' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Account management' }).click();
  await expect(page.getByRole('heading', { name: 'Account administration' })).toBeVisible();
});

test('Admin manages a Domain and its immutable ontology release', async ({ page }) => {
  await login(page, 'admin');
  await route(page, '/admin/domains');
  await page.getByRole('button', { name: 'New domain' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Domain name', { exact: true }).fill('Biomedical Research');
  await dialog.getByRole('button', { name: 'Create domain', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Biomedical Research' });
  await expect(row).toContainText('Draft');
  await row.getByRole('button', { name: 'Activate', exact: true }).click();
  await dialog.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(row).toContainText('Active');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/admin-ui/domains-desktop.png', fullPage: true });
  await row.getByRole('button', { name: 'Manage ontology' }).click();
  await expect(page.getByRole('heading', { name: 'Domain ontology', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'New draft' }).click();
  await dialog.getByLabel('Release version', { exact: true }).fill('1.0');
  await dialog.getByRole('button', { name: 'Add entity type' }).click();
  await dialog.getByLabel('Entity 1 name', { exact: true }).fill('Research method');
  await dialog.getByRole('button', { name: 'Add relation type' }).click();
  await dialog.getByLabel('Relation 1 name', { exact: true }).fill('Uses');
  await dialog.getByRole('button', { name: 'Create draft', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Import CSV' }).click();
  await dialog.getByLabel('Choose CSV file').setInputFiles({
    name: 'types.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'type,name,description\nENTITY,Dataset,Research data\nRELATION,Measures,Measurement',
    ),
  });
  await expect(dialog.getByText('types.csv: 1 entity types and 1 relation types')).toBeVisible();
  await dialog.getByRole('button', { name: 'Import 2 types' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('DATASET', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Publish release' }).click();
  await dialog.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Deactivate release' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit draft' })).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/admin-ui/ontology-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'artifacts/admin-ui/ontology-mobile-dark.png', fullPage: true });
});
test('Admin restores a deleted account through its audit event as suspended', async ({ page }) => {
  await login(page, 'admin');
  await route(page, '/admin/users');
  const researcher = page.getByRole('row').filter({ hasText: 'researcher@demo.scigraph.test' });
  await researcher.getByRole('button', { name: 'Soft delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'OK', exact: true }).click();
  await expect(researcher).toHaveCount(0);
  await page.getByRole('link', { name: 'Deletion history' }).click();
  await expect(page.getByRole('heading', { name: 'Audit log', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restore account', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Account ID')).toHaveValue(id(2));
  await dialog.getByRole('button', { name: 'Restore as suspended' }).click();
  await expect(dialog.getByText('Demo Researcher was restored.')).toBeVisible();
  await dialog.getByRole('link', { name: 'Review accounts' }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'researcher@demo.scigraph.test' }),
  ).toContainText('Suspended');
  await route(page, '/admin/audit');
  await expect(page.getByRole('cell', { name: 'User restored', exact: true })).toBeVisible();
  await page.screenshot({ path: 'artifacts/admin-ui/audit-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'artifacts/admin-ui/audit-mobile.png', fullPage: true });
});
test('mobile navigation, theme and sign-out finish cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await route(page, project);
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Paper library', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Project paper library' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.mobile-project-context strong')).toHaveText('Connected literature');
  await expect(page.getByText('Download allowed · Uploaded PDF')).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('combobox', { name: 'Switch project' }).click();
  await page.getByRole('option', { name: 'DRAFT research', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'DRAFT research' })).toBeVisible();
  await expect(page.locator('.mobile-project-context strong')).toHaveText('DRAFT research');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await route(page, '/profile');
  await page.getByRole('button', { name: 'Sign out here', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
});
