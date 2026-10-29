/* global process, fetch, URL, document, HTMLElement, window, requestAnimationFrame, innerWidth, console, Event */
import { chromium, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { screens, darkScreenIds, flowGroups } from './report-screens.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) =>
  process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const origin = arg('origin') ?? 'http://127.0.0.1:4173';
const reportDate =
  arg('date') ??
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate) || Number.isNaN(Date.parse(reportDate)))
  throw new Error('Use --date=YYYY-MM-DD.');
const reportDateLabel = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}).format(new Date(`${reportDate}T00:00:00Z`));
const output = path.resolve(root, arg('output') ?? `artifacts/report-screenshots/${reportDate}`);
const only = arg('only')?.split(',');
const wanted = (id, variant) =>
  !only || only.some((value) => value === id || value === variant || value === `${id}:${variant}`);
const manifestPath = path.join(output, 'manifest.json');
const marker = 'scigraphrag-report-screenshots-v1';
const profiles = {
  desktop: { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 },
  mobile: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
};

await mkdir(output, { recursive: true });
let previous;
try {
  previous = JSON.parse(await readFile(manifestPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (previous && previous.generator !== marker)
  throw new Error('Output contains an unrelated manifest. Choose another --output directory.');
const captured = new Map(
  (previous?.images ?? []).map((item) => [`${item.id}:${item.variant}`, item]),
);
const audit = {
  pageErrors: only ? (previous?.audit.pageErrors ?? []) : [],
  blockedRequests: only ? (previous?.audit.blockedRequests ?? []) : [],
  failedCaptures: only
    ? (previous?.audit.failedCaptures ?? []).filter((item) => !wanted(item.id, item.variant))
    : [],
};
const manifest = () => ({
  generator: marker,
  reportDate,
  timezone: 'Asia/Bangkok',
  origin,
  capturedAtUtc: new Date().toISOString(),
  profiles,
  sourceScreenCount: screens.length,
  flowGroups,
  images: [...captured.values()].sort(
    (a, b) => a.id.localeCompare(b.id) || a.variant.localeCompare(b.variant),
  ),
  audit,
});
let pendingManifestWrite = Promise.resolve();
const persist = () => {
  const contents = `${JSON.stringify(manifest(), null, 2)}\n`;
  pendingManifestWrite = pendingManifestWrite.then(() => writeFile(manifestPath, contents));
  return pendingManifestWrite;
};
await persist();

const response = await fetch(origin);
if (!response.ok) throw new Error(`Preview is unavailable at ${origin}`);
const browser = await chromium.launch({ headless: true });

async function contextFor(profile) {
  const context = await browser.newContext({
    ...profiles[profile],
    colorScheme: 'light',
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: 'Asia/Bangkok',
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      (url.origin !== new URL(origin).origin || url.pathname.startsWith('/api/'))
    ) {
      audit.blockedRequests.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  context.on('page', (page) =>
    page.on('pageerror', (error) =>
      audit.pageErrors.push({ url: page.url(), message: error.message }),
    ),
  );
  return context;
}

async function open(page, screen) {
  await page.goto(new URL(screen.route, origin).href, { waitUntil: 'networkidle' });
  if (screen.heading)
    await expect(page.getByRole('heading', { name: screen.heading, exact: true })).toBeVisible();
  else
    await expect(
      page
        .getByRole('main')
        .getByText(screen.id === 'SC-37' ? 'This project needs an invitation' : 'Page not found', {
          exact: true,
        }),
    ).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading screen' })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  if (screen.id === 'SC-16') {
    await expect(page.locator('canvas').first()).toBeVisible();
    await page.getByRole('button', { name: 'Fit graph', exact: true }).click();
  }
}

async function choose(page, label, option) {
  await settleAnimations(page);
  const control = page.getByRole('combobox', { name: new RegExp(`^(?:\\*\\s*)?${label}$`) });
  await control.click();
  const target = page.getByRole('option', { name: option, exact: true });
  await expect(target).toBeAttached();
  const targetId = await target.getAttribute('id');
  const optionCount = await page.getByRole('option').count();
  for (let index = 0; index <= optionCount; index += 1) {
    if ((await control.getAttribute('aria-activedescendant')) === targetId) break;
    await control.press('ArrowDown');
  }
  await expect(control).toHaveAttribute('aria-activedescendant', targetId);
  await control.press('Enter');
  await expect(control).toHaveAttribute('aria-expanded', 'false');
}

const click = (page, name) => page.getByRole('button', { name }).click();
const byId = (id) => screens.find((screen) => screen.id === id);

async function settleAnimations(page) {
  // Wait for overlay motion before measuring dropdowns and capturing fixed dialogs.
  await page.evaluate(async () => {
    const animations = document
      .getAnimations()
      .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime));
    await Promise.all(animations.map((animation) => animation.finished.catch(() => {})));
  });
}

async function shoot(page, item, variant, fullPage = true) {
  await settleAnimations(page);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.mouse.move(0, 0);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
      message: 'Page fits the viewport after its overlay animation settles',
      timeout: 3000,
    })
    .toBeLessThanOrEqual(1);
  const file = `${variant}/${item.id.toLowerCase()}-${item.slug}.png`;
  await mkdir(path.dirname(path.join(output, file)), { recursive: true });
  const png = await page.screenshot({
    path: path.join(output, file),
    fullPage,
    animations: 'disabled',
    caret: 'hide',
    scale: 'device',
  });
  const image = {
    id: item.id,
    parentId: item.parentId,
    capturedAtUtc: new Date().toISOString(),
    title: item.title,
    caption: item.caption,
    features: item.features,
    route: new URL(page.url()).pathname + new URL(page.url()).search,
    url: page.url(),
    variant,
    file,
    viewport: page.viewportSize(),
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    bytes: png.length,
    sha256: createHash('sha256').update(png).digest('hex'),
  };
  captured.set(`${item.id}:${variant}`, image);
  await persist();
  console.log(`${item.id} ${variant}: ${image.width}x${image.height} ${item.title}`);
}

async function attempt(id, variant, work) {
  if (!wanted(id, variant)) return;
  try {
    await work();
  } catch (error) {
    audit.failedCaptures.push({ id, variant, message: error.message });
    console.error(`FAILED ${id} ${variant}: ${error.message}`);
  }
}

const state = (id, parentId, slug, title, caption, setup, options = {}) => ({
  ...byId(parentId),
  id,
  parentId,
  slug,
  title,
  caption,
  setup,
  ...options,
});

async function relationProposal(page) {
  await page.getByLabel('Relation type', { exact: true }).fill('preserves');
  await page
    .getByLabel('Decision reason', { exact: true })
    .fill('The source passage supports preserving traceability through explicit evidence links.');
}

const states = [
  state(
    'ST-01',
    'SC-05',
    'create-project',
    'Create a research project',
    'Project creation dialog with research domain, scope, inclusion and exclusion criteria, and keywords.',
    async (page) => {
      await click(page, 'New project');
      await page.getByLabel('Project name').fill('Evidence synthesis lab');
      await choose(page, 'Research domain', 'Computer science / Artificial intelligence');
      await page.getByLabel('Research topic').fill('Source-grounded scientific reasoning');
    },
  ),
  state(
    'ST-02',
    'SC-06',
    'new-topic-version',
    'Create a topic-profile version',
    'Topic-profile version form for updating the project research scope while retaining previous versions.',
    (page) => click(page, 'New topic version'),
  ),
  state(
    'ST-03',
    'SC-07',
    'invite-member',
    'Invite a project member',
    'Invitation form with Gmail address, project role, sample role defaults, and initial permission overrides; sending remains a UI preview.',
    async (page) => {
      await click(page, 'Invite member');
      await page.getByLabel('Gmail address').fill('research.colleague@gmail.com');
    },
  ),
  state(
    'ST-04',
    'SC-07',
    'permission-overrides',
    'Project permission overrides',
    'Member-specific role defaults and explicit permission overrides with a required reason for each allow or deny.',
    async (page) => {
      await page
        .getByRole('row')
        .filter({ hasText: 'Alex Patel' })
        .getByRole('button', { name: 'Permissions', exact: true })
        .click();
      await choose(page, 'Export graph', 'Deny');
      await page
        .getByLabel('Reason for Export graph', { exact: true })
        .fill('Keep exports under owner review.');
    },
  ),
  state(
    'ST-05',
    'SC-09',
    'create-corpus',
    'Create a paper collection',
    'Corpus creation dialog for naming and describing a focused paper collection.',
    async (page) => {
      await click(page, 'New corpus');
      await page.getByLabel('Corpus name').fill('Evidence review reading queue');
      await page
        .getByLabel('Description', { exact: true })
        .fill('Sources selected for the next evidence review.');
    },
  ),
  state(
    'ST-06',
    'SC-09',
    'corpus-membership',
    'Inspect collection membership',
    'Collection drawer showing member papers, preparation statuses, intake entry point, and removal controls.',
    (page) => page.getByRole('button', { name: 'View collection', exact: true }).first().click(),
  ),
  state(
    'ST-07',
    'SC-10',
    'paper-metadata',
    'Inspect paper metadata and passage',
    'Paper metadata drawer with bibliographic information, abstract, and illustrative source passage.',
    (page) =>
      page
        .getByRole('button', {
          name: 'Grounded Retrieval for Scientific Question Answering',
          exact: true,
        })
        .click(),
  ),
  state(
    'ST-08',
    'SC-10',
    'paper-import',
    'Import a paper from arXiv',
    'Source intake dialog with target corpus, scholarly import method, and arXiv identifier.',
    async (page) => {
      await click(page, 'Add papers');
      await choose(page, 'Import method', 'Import from arXiv');
      await page.getByLabel('arXiv identifier').fill('2601.01234');
    },
  ),
  state(
    'ST-09',
    'SC-11',
    'paper-inclusion',
    'Preview a paper inclusion decision',
    'Paper inclusion confirmation requiring a reason and preserving the existing sample record.',
    (page) => click(page, 'Preview inclusion'),
  ),
  state(
    'ST-10',
    'SC-12',
    'prepare-build',
    'Prepare a graph build',
    'Build proposal showing eligible sources, captured scope, and the existing in-progress build that blocks a second request.',
    (page) => click(page, 'New build preview'),
  ),
  state(
    'ST-11',
    'SC-14',
    'failed-project-job',
    'Inspect a failed project job',
    'Project job inspection with a safe document-preparation failure explanation and recovery entry point.',
    async (page) => {
      await page
        .getByRole('row')
        .filter({ hasText: 'JOB-1040' })
        .getByRole('button', { name: 'Details', exact: true })
        .click();
    },
  ),
  state(
    'ST-12',
    'SC-15',
    'citation-passage',
    'Inspect answer citation evidence',
    'The cited paper passage remains visible beside the prepared research answer on desktop.',
    (page) => page.getByRole('button', { name: 'Open reference 2', exact: true }).first().click(),
  ),
  state(
    'ST-13',
    'SC-15',
    'supporting-path',
    'Inspect a supporting evidence path',
    'Citation evidence panel displaying a source-backed connection path associated with the prepared answer.',
    async (page) => {
      await page.getByRole('button', { name: 'Open reference 2', exact: true }).first().click();
      await page
        .getByRole('region', { name: 'Supporting evidence' })
        .getByRole('tab', { name: 'Supporting path', exact: true })
        .click();
    },
  ),
  state(
    'ST-14',
    'SC-15',
    'conversation-history',
    'Research conversation history',
    'History drawer with prepared question entries and navigation back to their research context.',
    (page) => click(page, 'Conversation history'),
  ),
  state(
    'ST-15',
    'SC-19',
    'discovery-result',
    'Inspect a hidden-connection result',
    'Illustrative multi-hop path with its first source-backed hop expanded for inspection.',
    async (page) => {
      await click(page, 'Explore sample paths');
      await page.getByRole('button', { name: /^Hop 1:/ }).click();
    },
  ),
  state(
    'ST-16',
    'SC-18',
    'community-detail',
    'Inspect a concept community',
    'Community details with prepared summary, representative concepts, source papers, and evidence limitations.',
    (page) =>
      page.getByRole('button', { name: 'Inspect summary & evidence', exact: true }).first().click(),
  ),
  state(
    'ST-17',
    'SC-20',
    'export-detail',
    'Inspect an export artifact',
    'Export detail drawer showing graph identity, export scope, format, readiness, and sample artifact notice.',
    (page) => click(page, 'EXP-003'),
  ),
  state(
    'ST-18',
    'SC-23',
    'confirm-curation-merge',
    'Confirm a curation merge proposal',
    'Merge confirmation presents the proposed canonical concept and supporting reason without applying a graph update.',
    async (page) => {
      await page
        .getByRole('textbox', { name: 'Decision reason', exact: true })
        .fill('Both source passages describe the same retrieval method in context.');
      await click(page, 'Merge entities');
    },
  ),
  state(
    'ST-19',
    'SC-25',
    'checkout-pending',
    'Checkout awaiting confirmation',
    'Pending payment state that keeps plan activation unconfirmed and offers sample outcome controls.',
    (page) => click(page, 'Preview checkout'),
  ),
  state(
    'ST-20',
    'SC-25',
    'checkout-confirmed',
    'Confirmed checkout state preview',
    'Confirmed payment-state presentation explicitly identifying that the sample subscription and credits remain unchanged.',
    async (page) => {
      await click(page, 'Preview checkout');
      await click(page, 'Show confirmed state');
    },
  ),
  state(
    'ST-21',
    'SC-26',
    'subscription-change',
    'Preview a subscription plan change',
    'Plan-change form with an available offer, next-period scheduling, and immediate checkout timing.',
    (page) => click(page, 'Preview plan change'),
  ),
  state(
    'ST-22',
    'SC-27',
    'credit-entry-detail',
    'Inspect credit usage details',
    'Credit ledger inspection showing an operation, project, state, reservation, release, and credit change.',
    (page) => click(page, 'Grounded question answering'),
  ),
  state(
    'ST-23',
    'SC-28',
    'payment-detail',
    'Inspect an account payment',
    'Payment detail drawer showing plan, amount, status, reference, and the fictional-transaction notice.',
    (page) => click(page, 'PAY-1024'),
  ),
  state(
    'ST-24',
    'SC-29',
    'edit-user',
    'Preview an account update',
    'Account edit dialog with system role, account state, and administrative reason.',
    (page) => click(page, 'Edit Mira Chen'),
  ),
  state(
    'ST-25',
    'SC-30',
    'failed-system-job',
    'Inspect a system job failure',
    'Monitor drawer with processing progress and a safe readable-document failure diagnostic.',
    (page) => click(page, 'Details for JOB-1040'),
  ),
  state(
    'ST-26',
    'SC-32',
    'plan-version',
    'Propose a new plan version',
    'Plan version form with price, period, credit allocation, resource limits, and administrative reason.',
    (page) =>
      page
        .getByRole('row')
        .filter({ has: page.getByText('Research', { exact: true }) })
        .getByRole('button', { name: 'New version', exact: true })
        .click(),
  ),
  state(
    'ST-27',
    'SC-33',
    'subscription-adjustment',
    'Propose a subscription adjustment',
    'Subscription inspection with a reasoned status adjustment, retaining the original plan version and effective period.',
    async (page) => {
      await page.getByRole('button', { name: 'Inspect & adjust', exact: true }).first().click();
      await choose(page, 'Adjustment type', 'Set status');
      await choose(page, 'Target status', 'Past due');
      await page
        .getByLabel('Administrative reason', { exact: true })
        .fill('Review the documented billing state before applying any account adjustment.');
    },
  ),
  state(
    'ST-28',
    'SC-34',
    'admin-payment-inspection',
    'Inspect an immutable payment record',
    'Administrative payment inspection with reconciliation access and an immutable transaction explanation.',
    (page) => click(page, 'PAY-1023'),
  ),
  state(
    'ST-29',
    'SC-36',
    'reconciliation-case',
    'Inspect an uncertain reconciliation case',
    'Recovery proposal with target identity, uncertain state, authoritative evidence reference, action, and reason.',
    (page) => page.getByRole('button', { name: 'Inspect case', exact: true }).first().click(),
  ),
  state(
    'ST-30',
    'SC-15',
    'workspace-empty',
    'Empty research workspace',
    'Empty workspace presentation with prepared question suggestions and an available question composer.',
    (page) => choose(page, 'Workspace preview state', 'Empty'),
    { dialog: false },
  ),
  state(
    'ST-31',
    'SC-15',
    'workspace-error',
    'Recoverable research error',
    'Research error presentation with a retry control while preserving workspace navigation.',
    (page) => choose(page, 'Workspace preview state', 'Error'),
    { dialog: false },
  ),
  state(
    'ST-32',
    'SC-15',
    'workspace-insufficient',
    'Insufficient research evidence',
    'Insufficient-evidence presentation without a fabricated answer, with narrower question suggestions.',
    (page) => choose(page, 'Workspace preview state', 'Insufficient evidence'),
    { dialog: false },
  ),
  state(
    'ST-33',
    'SC-11',
    'paper-needs-attention',
    'Paper preparation needs attention',
    'Paper detail example for an unreadable source requiring review before it can provide evidence.',
    async () => {},
    {
      route: '/papers/survey',
      heading: 'A Survey of Scientific Document Understanding',
      dialog: false,
    },
  ),
  state(
    'ST-34',
    'SC-13',
    'failed-graph-build',
    'Failed graph build snapshot',
    'Failed candidate build with retained source snapshot and unavailable activation.',
    async () => {},
    { route: '/builds/build-02', heading: 'Build 02', dialog: false },
  ),
  state(
    'ST-35',
    'SC-19',
    'discovery-no-path',
    'No supported connection path',
    'An explicit no-path result when the selected concept is disconnected from the fictional sample graph.',
    async (page) => {
      await choose(page, 'Target concept', 'Unlinked concept · no-path example');
      await click(page, 'Explore sample paths');
    },
    { dialog: false },
  ),
  state(
    'ST-36',
    'SC-23',
    'relation-correction',
    'Propose a relation correction',
    'Relation review exposes source and target concepts, relation type, direction, evidence, and a decision reason.',
    relationProposal,
    { route: '/curation/review/evidence-relation', heading: 'Review detail', dialog: false },
  ),
  state(
    'ST-37',
    'SC-23',
    'confirm-relation-correction',
    'Confirm a relation correction',
    'Relation confirmation retains the proposed endpoints, relation type, and supporting reason without changing the graph.',
    async (page) => {
      await relationProposal(page);
      await click(page, 'Correct relation');
    },
    { route: '/curation/review/evidence-relation', heading: 'Review detail' },
  ),
  state(
    'ST-38',
    'SC-26',
    'subscription-cancellation',
    'Preview subscription cancellation',
    'Cancellation dialog offers immediate or period-end timing with an optional reason; no subscription changes occur.',
    async (page) => {
      await click(page, 'Preview cancellation');
      await page
        .getByLabel('Reason (optional)', { exact: true })
        .fill('Review period-end access before making a cancellation decision.');
    },
  ),
  state(
    'ST-39',
    'SC-15',
    'archived-workspace',
    'Archived project research workspace',
    'Archived-project notice and disabled question controls preserve access to prepared answers, evidence, and history.',
    async (page) => {
      await click(page, 'Archive project');
      await click(page, 'Preview archive');
      await page.getByRole('link', { name: 'Ask a research question' }).click();
      await expect(
        page.getByRole('heading', { name: 'Research workspace', exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'New question', exact: true })).toBeDisabled();
    },
    { route: '/projects/literature', heading: 'Connected literature', dialog: false },
  ),
  state(
    'ST-40',
    'SC-16',
    'bounded-neighborhood',
    'Explore a bounded graph neighborhood',
    'Neighborhood expansion, depth and concept limits bound the canvas, accessible concept list, connections, and source details together.',
    async (page) => {
      await click(page, 'Expand neighborhood');
      await click(page, 'Expand neighborhood');
      await page.getByRole('spinbutton', { name: 'Concept limit', exact: true }).fill('3');
      await page.getByRole('spinbutton', { name: 'Concept limit', exact: true }).press('Tab');
      await expect(page.locator('.concept-list button')).toHaveCount(3);
      await click(page, 'Fit graph');
    },
    { dialog: false },
  ),
  state(
    'ST-41',
    'SC-11',
    'include-before-processing',
    'Review inclusion before document preparation',
    'Warning-state inclusion can be proposed before readable evidence is prepared; graph eligibility and existing processing remain unchanged.',
    async (page) => {
      await click(page, 'Preview inclusion');
      await page
        .getByLabel('Reason', { exact: true })
        .fill(
          'Include for scope review before preparation; inspect readable evidence before graph use.',
        );
    },
    { route: '/papers/survey', heading: 'A Survey of Scientific Document Understanding' },
  ),
];

// These states use inline panels rather than modal dialogs.
const inlineStateIds = new Set(['ST-12', 'ST-13', 'ST-15', 'ST-19', 'ST-20']);
const mobileStateIds = new Set([
  'ST-01',
  'ST-03',
  'ST-04',
  'ST-08',
  'ST-12',
  'ST-21',
  'ST-29',
  'ST-36',
  'ST-38',
  'ST-39',
  'ST-40',
  'ST-41',
]);

try {
  await Promise.all(
    Object.keys(profiles).map(async (variant) => {
      const context = await contextFor(variant);
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      for (const screen of screens)
        await attempt(screen.id, variant, async () => {
          await open(page, screen);
          await shoot(page, screen, variant);
        });
      await context.close();
    }),
  );

  for (const [variant, profile, selection] of [
    ['interaction', 'desktop', states],
    ['mobile-interaction', 'mobile', states.filter((item) => mobileStateIds.has(item.id))],
  ]) {
    const context = await contextFor(profile);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    for (const item of selection)
      await attempt(item.id, variant, async () => {
        await open(page, item);
        await item.setup(page);
        const dialog =
          (item.dialog !== false && !inlineStateIds.has(item.id)) ||
          (profile === 'mobile' && item.id === 'ST-12');
        if (dialog) await expect(page.getByRole('dialog').last()).toBeVisible();
        // Modal screenshots use the viewport so fixed overlays remain correctly framed.
        await shoot(page, item, variant, !dialog);
      });
    await context.close();
  }

  const darkContext = await contextFor('desktop');
  const darkPage = await darkContext.newPage();
  for (const id of darkScreenIds)
    await attempt(id, 'dark', async () => {
      const screen = byId(id);
      await open(darkPage, screen);
      await click(darkPage, 'Toggle theme');
      await expect(darkPage.locator('html')).toHaveAttribute('data-theme', 'dark');
      if (id === 'SC-16') await click(darkPage, 'Fit graph');
      await shoot(darkPage, screen, 'dark');
    });
  await darkContext.close();

  const all = manifest();
  const escape = (value) =>
    String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const csv = (value) => `"${String(value).replaceAll('"', '""')}"`;
  await writeFile(
    path.join(output, 'captions.csv'),
    '\uFEFF' +
      [
        [
          'Figure ID',
          'Variant',
          'Screen title',
          'Report caption',
          'Route',
          'Feature IDs',
          'PNG file',
          'Pixel width',
          'Pixel height',
        ]
          .map(csv)
          .join(','),
        ...all.images.map((item) =>
          [
            item.id,
            item.variant,
            item.title,
            `Figure ${item.id}. ${item.caption}`,
            item.route,
            item.features,
            item.file,
            item.width,
            item.height,
          ]
            .map(csv)
            .join(','),
        ),
      ].join('\r\n') +
      '\r\n',
  );
  const figures = all.images
    .map(
      (item) =>
        `<figure data-variant="${item.variant}" data-search="${escape(`${item.id} ${item.title} ${item.features}`.toLowerCase())}"><a href="${item.file}"><img loading="lazy" src="${item.file}" alt="${escape(item.title)}"></a><figcaption><b>${item.id} · ${escape(item.title)}</b><span>${escape(item.variant)} · ${item.width} × ${item.height}px · ${escape(item.features)}</span><p>${escape(item.caption)}</p><code>${escape(item.route)}</code><a class="download" href="${item.file}" download>Open / save PNG ↗</a></figcaption></figure>`,
    )
    .join('\n');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SciGraph · Report screenshots</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f4f7f5;color:#26342f;font:15px/1.55 Arial,sans-serif}header,main{max-width:1500px;margin:auto;padding:28px}header{border-bottom:1px solid #ccd9d1}h1{margin:0 0 8px;font-size:30px}h2{font-size:21px}p{margin:8px 0}a{color:#27665a}nav{display:flex;gap:14px;flex-wrap:wrap;margin:18px 0}.note{padding:14px 18px;border:1px solid #b8d4c5;border-radius:9px;background:#e9f3ed}label{display:flex;gap:10px;align-items:center;margin-top:20px}input,select{padding:9px;border:1px solid #b9c9bf;border-radius:6px;background:white;font:inherit}.filters{display:flex;gap:20px;flex-wrap:wrap}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:22px}figure{margin:0;border:1px solid #d7e1db;background:white;border-radius:9px;overflow:hidden;break-inside:avoid}figure img{display:block;width:100%;height:290px;object-fit:contain;object-position:top;background:#edf1ee}figcaption{padding:16px}figcaption span,code{display:block;font-size:12px;color:#5b6e62}figcaption p{font-size:14px}.download{display:inline-block;margin-top:12px}.flows{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}.flow{background:white;border:1px solid #d7e1db;border-radius:8px;padding:16px}.flow h3{margin:0 0 8px;font-size:16px}.flow p{font-size:13px}small{color:#53685b}@media print{@page{size:A4 landscape;margin:10mm}header,main{padding:0}header{margin-bottom:14px}nav,.filters,.download,#flows{display:none}.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:5mm}figure{border-radius:0}figure img{height:53mm}figcaption{padding:3mm;font-size:9px}figcaption b{font-size:10px}figcaption p{font-size:9px;margin:3px 0}figcaption span,code{font-size:8px}h1{font-size:22px}.note{font-size:10px;padding:6px}figure[hidden]{display:none}}
  </style></head><body><header><h1>SciGraph · Report screenshot catalogue</h1><p>${reportDateLabel} · ${screens.length} screens · ${all.images.length} PNG captures · Desktop 1440 × 1000 and mobile 390 × 844, at 2× pixel density.</p><div class="note">Actual browser captures of the current frontend. Sample identities, prices, papers, answers, and graph data are fictional. Preview labels are preserved. These figures demonstrate UI design; authentication, API processing, real payments, and durable persistence are deferred.</div><nav><a href="captions.csv">Captions for the report (CSV)</a><a href="manifest.json">Capture manifest</a><a href="screen-overview.pdf">PDF overview</a><a href="#flows">Workflow grouping</a></nav><div class="filters"><label>View <select id="variant"><option value="all">All captures</option><option value="desktop">Desktop screens</option><option value="mobile">Mobile screens</option><option value="interaction">Dialogs and alternative states</option><option value="mobile-interaction">Mobile interactions</option><option value="dark">Dark appearance</option></select></label><label>Find <input id="search" type="search" placeholder="Screen, figure ID, or feature ID"></label></div><p><small>Click an image to open its original PNG. Long pages are captured in full; modal dialogs use the viewport to preserve overlay framing.</small></p></header><main><section id="flows"><h2>Screenshot grouping for the screen-flow section</h2><div class="flows">${flowGroups.map((group) => `<article class="flow"><h3>${escape(group.title)}</h3><p>${group.ids.join(' → ')}</p></article>`).join('')}</div><p><small>Figure groups organize the report illustrations. They are not proof of implemented backend transitions.</small></p></section><h2>Screen captures</h2><div class="grid">${figures}</div></main><script>function filter(){const v=document.getElementById('variant').value;const q=document.getElementById('search').value.toLowerCase();for(const f of document.querySelectorAll('figure'))f.hidden=(v!=='all'&&f.dataset.variant!==v)||!f.dataset.search.includes(q)}document.getElementById('variant').addEventListener('change',filter);document.getElementById('search').addEventListener('input',filter);</script></body></html>`;
  await writeFile(path.join(output, 'index.html'), html);
  const pdfPage = await browser.newPage();
  await pdfPage.goto(pathToFileURL(path.join(output, 'index.html')).href);
  await pdfPage.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager';
    await Promise.all([...document.images].map((image) => image.decode()));
    document.getElementById('variant').value = 'desktop';
    document.getElementById('variant').dispatchEvent(new Event('change'));
  });
  await pdfPage.pdf({
    path: path.join(output, 'screen-overview.pdf'),
    format: 'A4',
    landscape: true,
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate:
      '<div style="font:9px Arial;color:#52665a;width:100%;padding:0 12mm;display:flex;justify-content:space-between"><span>SciGraph · UI design preview · ' +
      reportDateLabel +
      '</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  });
  await pdfPage.close();
  await writeFile(
    path.join(output, 'README.md'),
    `# SciGraph report screenshots\n\nCaptured on ${reportDateLabel} for the screen-description and screen-flow sections.\n\n- Open **index.html** for a searchable gallery and workflow grouping.\n- Use the original PNG files for report figures; they are captured at 2× pixel density.\n- **desktop/** contains all ${screens.length} screen and fallback designs at a 1440 × 1000 CSS-pixel viewport.\n- **mobile/** contains the same screens at a 390 × 844 CSS-pixel viewport.\n- **interaction/** contains important dialogs and alternative states.\n- **mobile-interaction/** demonstrates selected dialogs and evidence inspection on mobile.\n- **dark/** contains representative dark-appearance screens.\n- **captions.csv** supplies figure IDs, English captions, routes, feature IDs, and image paths.\n- **screen-overview.pdf** is a printable thumbnail index of the desktop screens; use the full-resolution PNGs when inserting figures into the report.\n- **manifest.json** records image dimensions, hashes, routes, viewports, and capture checks.\n\nAll images are actual browser captures. Preview labels remain visible. Account, paper, research, payment, and credit examples are fictional; this package does not claim implemented API or authentication flows. Refreshing resets preview state.\n\nTo regenerate, start the local frontend and run the script documented in docs/report-screenshots.md.\n`,
  );
  await persist();
  console.log(`\n${all.images.length} images written to ${output}`);
  console.log(
    `Audit: ${audit.pageErrors.length} page errors, ${audit.blockedRequests.length} blocked external/API requests, ${audit.failedCaptures.length} failed captures`,
  );
  if (audit.failedCaptures.length || audit.pageErrors.length || audit.blockedRequests.length)
    process.exitCode = 1;
} finally {
  await browser.close();
}
