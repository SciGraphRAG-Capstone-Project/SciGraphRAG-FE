import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '@/app/providers/AppProviders';
import { AppRouter } from '@/app/router/AppRouter';

function openApp(path: string) {
  render(
    // Browser tests cover actual styles; avoid repeatedly parsing component CSS in JSDOM.
    <StyleProvider mock="server">
      <AppProviders>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <MemoryRouter initialEntries={[path]}>
            <AppRouter />
          </MemoryRouter>
        </ConfigProvider>
      </AppProviders>
    </StyleProvider>,
  );
}

async function choose(label: string, option: string) {
  const control = controlScope().getByRole('combobox', { name: new RegExp(label) });
  await act(async () => {
    fireEvent.mouseDown(control);
  });
  const list = document.getElementById(control.getAttribute('aria-controls') ?? '');
  const selectedOption = await within(list!).findByRole('option', { name: option });
  await act(async () => {
    fireEvent.click(selectedOption);
  });
}

function fill(label: string, value: string) {
  fireEvent.change(controlScope().getByLabelText(new RegExp(`^(?:\\*\\s*)?${label}$`)), {
    target: { value },
  });
}

function controlScope() {
  const dialog = screen
    .queryAllByRole('dialog')
    .filter((node) => {
      const drawer = node.closest('.ant-drawer');
      return !drawer || drawer.classList.contains('ant-drawer-open');
    })
    .at(-1);
  return within(dialog ?? screen.getByRole('main'));
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(controlScope().getByRole('button', { name: new RegExp(name) }));
  });
}

const routes = [
  ['/login', 'Welcome back'],
  ['/register', 'Create your account'],
  ['/verify-email', 'Check your email'],
  ['/profile', 'Your profile'],
  ['/projects', 'Research projects'],
  ['/projects/literature', 'Connected literature'],
  ['/projects/literature/members', 'Members & permissions'],
  ['/invitations', 'Your invitations'],
  ['/corpora', 'Paper collections'],
  ['/papers/retrieval', 'Grounded Retrieval for Scientific Question Answering'],
  ['/builds', 'Graph builds'],
  ['/builds/build-03', 'Build 03'],
  ['/jobs', 'Project jobs'],
  ['/billing/plans', 'Plans for your research'],
  ['/billing/checkout', 'Checkout preview'],
  ['/billing/subscription', 'Your subscription'],
  ['/billing/credits', 'AI credits & usage'],
  ['/billing/payments', 'Payment history'],
  ['/communities', 'Communities & trends'],
  ['/discovery', 'Discover hidden connections'],
  ['/exports', 'Graph exports'],
  ['/reviews/new', 'Flag research for review'],
  ['/admin/plans', 'Plan administration'],
  ['/admin/subscriptions', 'Subscription administration'],
  ['/admin/payments', 'Payment administration'],
  ['/admin/credits', 'Credit adjustments'],
  ['/admin/reconciliation', 'Reconciliation workspace'],
] as const;

test.each(routes)(
  '%s opens a labeled preview and updates the document title',
  async (path, heading) => {
    openApp(path);
    expect(await screen.findByRole('heading', { name: heading })).toBeVisible();
    expect(screen.getByText('Design preview', { exact: true })).toBeInTheDocument();
    expect(document.title).not.toContain('Page not found');
  },
);

test('sign-in and profile edits only present preview feedback', async () => {
  openApp('/login');
  await screen.findByText('Welcome back');
  await click('Continue with Google');
  expect(await screen.findByText(/No account was contacted/)).toBeInTheDocument();
  fill('Email', 'mira@example.com');
  fill('Password', 'sample-password');
  await click('Preview sign in');
  expect(await screen.findByText(/Sign-in form preview complete/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: /Explore the demo workspace/ }));
  await screen.findByRole('heading', { name: 'Research projects' });
  fireEvent.click(screen.getAllByRole('link', { name: 'Your profile' })[0]);
  await screen.findByRole('heading', { name: 'Your profile' });
  fill('Display name', 'Sample Reader');
  await click('Preview profile changes');
  expect(await screen.findByText(/Profile updated in this preview/)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Sample Reader' })).toBeInTheDocument();
  await click('Sign out preview');
  await click('Stay here');
  await click('Sign out preview');
  await click('Go to sign in');
  expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
});

test('registration rejects mismatched passwords and never creates an account', async () => {
  openApp('/register');
  await screen.findByText('Create your account');
  fill('Display name', 'Sample Reader');
  fill('Email', 'mira@example.com');
  fill('Password', 'sample-password');
  fill('Confirm password', 'different-password');
  await click('Preview registration');
  expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument();
  fill('Confirm password', 'sample-password');
  await click('Preview registration');
  expect(await screen.findByText(/No account was created or email sent/)).toBeInTheDocument();
});

test.each([
  ['Valid code', 'Verified state preview'],
  ['Invalid code', 'The code could not be verified'],
  ['Expired code', 'This code has expired'],
  ['Too many attempts', 'Try again later'],
])('verification presents %s without verifying an account', async (option, result) => {
  openApp('/verify-email');
  await screen.findByText('Check your email');
  await choose('Verification preview state', option);
  fill('Verification code', '123456');
  await click('Preview verification');
  expect(await screen.findByText(result)).toBeInTheDocument();
  await click('Preview resend code');
  expect(screen.getByRole('button', { name: 'Resend preview shown' })).toBeDisabled();
});

test('project scope changes create a version and archive retains history', async () => {
  openApp('/projects/literature');
  await screen.findByRole('heading', { name: 'Connected literature' });
  await click('Edit project');
  fill('Project name', 'Connected evidence');
  await click('Apply preview');
  expect(await screen.findByRole('heading', { name: 'Connected evidence' })).toBeInTheDocument();
  await click('New topic version');
  fill('Topic scope', 'A revised fictional evidence scope.');
  await click('Apply preview');
  expect(await screen.findByText('v4', { exact: true })).toBeInTheDocument();
  await click('Archive project');
  await click('Preview archive');
  expect(await screen.findByText('Archived project', { exact: true })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Edit project' })).toBeDisabled();
});

test('project search can recover from an empty result and a reader sees read-only settings', async () => {
  openApp('/projects');
  await screen.findByRole('heading', { name: 'Research projects' });
  fill('Search projects', 'not a project');
  expect(screen.getByText('No projects match your filters')).toBeInTheDocument();
  await click('Clear filters');
  await choose('Project status', 'Archived');
  expect(screen.getByRole('heading', { name: 'Early reading notes' })).toBeInTheDocument();
  await choose('Project status', 'Active');
  const card = screen
    .getByRole('heading', { name: 'Research evaluation methods' })
    .closest('article')!;
  fireEvent.click(within(card).getByRole('link', { name: /Open project/ }));
  expect(await screen.findByText('Researcher view')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Edit project' })).toBeDisabled();
  fireEvent.click(screen.getByRole('link', { name: 'Graph explorer' }));
  expect(
    await screen.findByText('No prepared research examples in this project'),
  ).toBeInTheDocument();
});

test('invites prevent duplicates and owner cannot be removed', async () => {
  openApp('/projects/literature/members');
  await screen.findByText('Project members');
  const owner = screen.getByRole('row', { name: /Mira Chen/ });
  expect(within(owner).getByRole('button', { name: 'Remove' })).toBeDisabled();
  await click('Invite member');
  fill('Gmail address', 'alex.patel@gmail.com');
  await click('Preview invitation');
  expect(
    await screen.findByText(/already a member or has a pending invitation/),
  ).toBeInTheDocument();
  fill('Gmail address', 'new.reader@gmail.com');
  await click('Preview invitation');
  expect(await screen.findByText(/no invitation was sent/i)).toBeInTheDocument();
  const invitation = screen
    .getByText('new.reader@gmail.com')
    .closest<HTMLElement>('.permission-row')!;
  fireEvent.click(within(invitation).getByRole('button', { name: 'Withdraw' }));
  expect(await screen.findByText(/withdrawal previewed/)).toBeInTheDocument();
});

test('permission previews retain explicit overrides and removal preserves research', async () => {
  openApp('/projects/literature/members');
  await screen.findByText('Project members');
  const member = screen.getByRole('row', { name: /Alex Patel/ });
  fireEvent.click(within(member).getByRole('button', { name: 'Permissions' }));
  await choose('Project role', 'Curator');
  await choose('Export graph', 'Deny');
  await click('Apply permission preview');
  expect(await screen.findByText('Explain this permission override.')).toBeInTheDocument();
  fill('Reason for Export graph', 'Keep exports under owner review.');
  await click('Apply permission preview');
  expect(await screen.findByText(/Project access has not changed/)).toBeInTheDocument();
  expect(
    within(screen.getByRole('row', { name: /Alex Patel/ })).getByText('Curator'),
  ).toBeInTheDocument();
  fireEvent.click(
    within(screen.getByRole('row', { name: /Alex Patel/ })).getByRole('button', { name: 'Remove' }),
  );
  await click('Preview removal');
  expect(await screen.findByText(/Past research and activity are retained/)).toBeInTheDocument();
});

test.each(['Pending', 'Expired', 'Withdrawn', 'Wrong account'])(
  'invitation %s state keeps membership explicit',
  async (state) => {
    openApp('/invitations');
    await screen.findByRole('heading', { name: 'Your invitations' });
    await choose('Invitation preview state', state);
    if (state === 'Pending') {
      await click('Preview accept invitation');
      expect(await screen.findByText(/No project membership was created/)).toBeInTheDocument();
      await choose('Invitation preview state', 'Expired');
      await choose('Invitation preview state', 'Pending');
      await click('Preview decline');
      expect(
        await screen.findByText(/Declined preview. No project membership/),
      ).toBeInTheDocument();
    } else
      expect(
        screen.queryByRole('button', { name: 'Preview accept invitation' }),
      ).not.toBeInTheDocument();
  },
);

test('a corpus can be created, edited, inspected, and removed without deleting a source', async () => {
  openApp('/corpora');
  await screen.findByRole('heading', { name: 'Paper collections' });
  await click('New corpus');
  fill('Corpus name', 'Reading queue');
  fill('Description', 'A sample review collection.');
  await click('Apply preview');
  expect(await screen.findByRole('heading', { name: 'Reading queue' })).toBeInTheDocument();
  const card = screen.getByRole('heading', { name: 'Reading queue' }).closest('article')!;
  fireEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  fill('Corpus name', 'New reading queue');
  await click('Apply preview');
  const changed = await screen.findByRole('heading', { name: 'New reading queue' });
  fireEvent.click(within(changed.closest('article')!).getByRole('button', { name: 'Delete' }));
  await click('Preview deletion');
  expect(
    await screen.findByText(/No source papers or research history were deleted/),
  ).toBeInTheDocument();
  const source = screen
    .getByRole('heading', { name: 'Scientific question answering' })
    .closest('article')!;
  fireEvent.click(within(source).getByRole('button', { name: 'View collection' }));
  const drawer = screen.getByRole('dialog');
  fireEvent.click(within(drawer).getAllByRole('button', { name: 'Remove' })[0]);
  expect(within(drawer).getAllByRole('link', { name: /Cross-Paper|Scientific/ })).toHaveLength(2);
  fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
  fill('Search corpora', 'unmatched');
  expect(screen.getByText('No collections match your search')).toBeInTheDocument();
});

test.each([
  'Preview inclusion',
  'Preview exclusion',
  'Request validation preview',
  'Preview reprocessing',
])('%s requires a reason and leaves paper state unchanged', async (action) => {
  openApp('/papers/retrieval');
  await screen.findByRole('heading', {
    name: 'Grounded Retrieval for Scientific Question Answering',
  });
  await click(action);
  fill('Reason', 'Inspect the source before applying this request.');
  await click('Preview request');
  expect(
    await screen.findByText(/No paper state, processing job, or graph was changed/),
  ).toBeInTheDocument();
});

test('inclusion can precede processing but failed or insufficient validation blocks it', async () => {
  openApp('/papers/evaluation');
  await screen.findByRole('heading', {
    name: 'Evaluating Multi-hop Evidence in Research Collections',
  });
  expect(screen.getByRole('button', { name: 'Preview inclusion' })).toBeDisabled();
  for (const outcome of ['Warning', 'Validation failed', 'Relevant']) {
    await choose('Validation preview outcome', outcome);
    if (outcome === 'Validation failed')
      expect(screen.getByRole('button', { name: 'Preview inclusion' })).toBeDisabled();
    else expect(screen.getByRole('button', { name: 'Preview inclusion' })).toBeEnabled();
  }
});

test('build requests never start work and only ready historical builds offer activation', async () => {
  openApp('/builds');
  await screen.findByRole('heading', { name: 'Graph builds' });
  await click('New build preview');
  fill('Build note', 'Inspect snapshot lineage.');
  expect(screen.getByRole('button', { name: 'Preview build request' })).toBeDisabled();
  expect(screen.getByText('A build is already in progress')).toBeInTheDocument();
  await click('Cancel');
  fireEvent.click(screen.getByRole('link', { name: 'Build 01' }));
  await screen.findByRole('heading', { name: 'Build 01' });
  await click('Preview activation');
  await click('Preview activation');
  expect(await screen.findByText(/active sample graph remains Build 03/)).toBeInTheDocument();
});

test('job inspection offers a reasoned retry while keeping failed state', async () => {
  openApp('/jobs');
  await screen.findByRole('heading', { name: 'Project jobs' });
  await choose('Project job status', 'Failed');
  await click('Details');
  await click('Preview retry');
  fill('Recovery reason', 'Readable replacement is ready for inspection.');
  await click('Preview retry request');
  expect(
    await screen.findByText(/No job was restarted and no credits were used/),
  ).toBeInTheDocument();
  expect(screen.getByText('Failed', { selector: '.ant-tag' })).toBeInTheDocument();
});

test('checkout outcomes never activate a subscription in a preview', async () => {
  openApp('/billing/checkout?plan=team');
  await screen.findByRole('heading', { name: 'Checkout preview' });
  await click('Preview checkout');
  for (const [button, text] of [
    ['Show failed state', 'Payment could not be completed'],
    ['Show cancelled state', 'Checkout cancelled'],
    ['Show confirmed state', 'Confirmed payment state preview'],
  ]) {
    await click(button);
    expect(await screen.findByText(text, { exact: true })).toBeInTheDocument();
  }
  expect(screen.getByText(/No subscription or credits have changed/)).toBeInTheDocument();
  await click('Back to review');
  expect(screen.getByRole('button', { name: 'Preview checkout' })).toBeInTheDocument();
});

test('subscription changes show timing and cancellation supports an optional reason', async () => {
  openApp('/billing/subscription');
  await screen.findByRole('heading', { name: 'Your subscription' });
  await click('Preview plan change');
  await choose('Change takes effect', 'Next billing period');
  await click('Preview request');
  expect(await screen.findByText(/No payment or entitlement was changed/)).toBeInTheDocument();
  await click('Preview cancellation');
  fireEvent.change(screen.getByLabelText('Reason (optional)'), {
    target: { value: 'Inspect end of period.' },
  });
  await click('Preview request');
  expect(await screen.findByText(/No subscription was cancelled/)).toBeInTheDocument();
  await choose('Subscription preview state', 'Expired');
  expect(screen.getByRole('button', { name: 'Preview plan change' })).toBeDisabled();
});

test('credit filters preserve settlement and reservation details', async () => {
  openApp('/billing/credits');
  await screen.findByRole('heading', { name: 'AI credits & usage' });
  await choose('Credit entry type', 'Settlement');
  await click('Grounded question answering');
  expect(await screen.findByText('Usage details')).toBeInTheDocument();
  expect(screen.getByText('C-014')).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  await choose('Credit entry type', 'Release');
  expect(screen.getByRole('button', { name: 'Failed paper validation' })).toBeInTheDocument();
});

test('payment inspection retains pending state and never implies activation', async () => {
  openApp('/billing/payments');
  await screen.findByRole('heading', { name: 'Payment history' });
  await choose('Payment status', 'Pending');
  await click('PAY-1023');
  expect(await screen.findByText('Plan activation is not confirmed')).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  await choose('Payment status', 'Confirmed');
  await click('PAY-1024');
  expect(await screen.findByText('Confirmed sample record')).toBeInTheDocument();
});

test('communities recover from an error and expose source limitations', async () => {
  openApp('/communities');
  await screen.findByRole('heading', { name: 'Communities & trends' });
  for (const state of ['Loading', 'Empty', 'Error']) {
    await choose('Community preview state', state);
  }
  await click('Try again');
  await choose('Community topic', 'Terminology across papers');
  await click('Inspect summary & evidence');
  expect(await screen.findByText('Evidence limits')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Representative evidence' }));
  expect(await screen.findByRole('link', { name: 'Inspect source · page 4' })).toBeInTheDocument();
});

test('discovery shows source-backed hops, clears stale results, and reports no path', async () => {
  openApp('/discovery');
  await screen.findByRole('heading', { name: 'Discover hidden connections' });
  await click('Explore sample paths');
  fireEvent.click(screen.getByRole('button', { name: /^Hop 1:/ }));
  expect(await screen.findByText('Fictional supporting passage.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Hop 1:/ }));
  await choose('Target concept', 'Unlinked concept · no-path example');
  await click('Explore sample paths');
  expect(await screen.findByText('No grounded path in this sample graph')).toBeInTheDocument();
  await click('Swap concepts');
  expect(
    screen.getByText('Choose two concepts to inspect their possible connection'),
  ).toBeInTheDocument();
});

test('export scope forms validate selections while unavailable artifacts stay disabled', async () => {
  openApp('/exports');
  await screen.findByRole('heading', { name: 'Graph exports' });
  expect(
    screen
      .getAllByRole('button', { name: /Download sample JSON/ })
      .filter((button) => button.hasAttribute('disabled')),
  ).toHaveLength(2);
  await choose('Export scope', 'Selected or filtered subgraph');
  await click('Preview export request');
  expect(await screen.findByText('Select at least one concept.')).toBeInTheDocument();
  await choose('Selected concepts', 'Entity resolution');
  await click('Preview export request');
  expect(await screen.findByText(/No export job or artifact was created/)).toBeInTheDocument();
  await choose('Export scope', 'Community');
  await click('Preview export request');
  await choose('Export scope', 'Entity neighborhood');
  await choose('Center concept', 'Evidence graph');
  await choose('Output format', 'GraphML');
  await click('Preview export request');
  expect(await screen.findByText(/GRAPHML export request/)).toBeInTheDocument();
});

test('review creation requires traceable evidence and keeps queue unchanged', async () => {
  openApp('/reviews/new');
  await screen.findByRole('heading', { name: 'Flag research for review' });
  fill('Review reason', 'The relation needs a narrower interpretation.');
  fill('Supporting evidence reference', 'graphs · page 8');
  await click('Preview review task');
  expect(
    await screen.findByText(/No task was submitted, assigned, or added to the review queue/),
  ).toBeInTheDocument();
});

test('plan editing retains version history and retiring an offer preserves existing records', async () => {
  openApp('/admin/plans');
  await screen.findByRole('heading', { name: 'Plan administration' });
  const row = screen.getByRole('row', { name: /Research Version 1 199/ });
  fireEvent.click(within(row).getByRole('button', { name: 'New version' }));
  fill('Administrative reason', 'Review an updated sample offer.');
  await click('Apply plan preview');
  expect(
    await screen.findByText(/No published offer or existing subscription was changed/),
  ).toBeInTheDocument();
  const changed = screen.getByRole('row', { name: /Research Version 2 199/ });
  fireEvent.click(within(changed).getByRole('button', { name: 'Retire' }));
  fill('Administrative reason', 'Stop new sample selections.');
  await click('Preview retirement');
  expect(await screen.findByText(/Existing records were retained/)).toBeInTheDocument();
});

test('subscription adjustments require a reason and leave immutable payment data alone', async () => {
  openApp('/admin/subscriptions');
  await screen.findByRole('heading', { name: 'Subscription administration' });
  await choose('Admin subscription status', 'Past due');
  await click('Inspect & adjust');
  await choose('Adjustment type', 'Set status');
  await choose('Target status', 'Active');
  fill('Administrative reason', 'Review the documented account state.');
  await click('Preview adjustment');
  expect(
    await screen.findByText(/No subscription or payment record was changed/),
  ).toBeInTheDocument();
});

test('admin payment inspection links to recovery without allowing a direct edit', async () => {
  openApp('/admin/payments');
  await screen.findByRole('heading', { name: 'Payment administration' });
  fill('Search admin payments', '1023');
  await click('PAY-1023');
  expect(await screen.findByText('Immutable transaction record')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Open reconciliation preview/ })).toHaveAttribute(
    'href',
    '/admin/reconciliation?target=PAY-1023',
  );
});

test('wallet adjustments reject zero and require review before the preview confirmation', async () => {
  openApp('/admin/credits');
  await screen.findByRole('heading', { name: 'Credit adjustments' });
  fill('Credit change', '0');
  fill('Administrative reason', 'Inspect a sample correction.');
  await click('Review adjustment preview');
  expect(await screen.findByText('Use a non-zero whole number.')).toBeInTheDocument();
  fill('Credit change', '25');
  await click('Review adjustment preview');
  await click('Preview adjustment');
  expect(await screen.findByText(/No wallet or ledger entry was changed/)).toBeInTheDocument();
});

test('reconciliation retains uncertain state and records the proposed recovery reason', async () => {
  openApp('/admin/reconciliation');
  await screen.findByRole('heading', { name: 'Reconciliation workspace' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Inspect case' })[0]);
  fill('Evidence reference', 'sample-provider-event');
  fill('Administrative reason', 'Inspect authoritative state before applying an effect.');
  await click('Preview recovery action');
  expect(await screen.findByText(/The case remains uncertain/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Preview activity' }));
  expect(await screen.findByText(/PAY-1023 · Recheck authoritative state/)).toBeInTheDocument();
});

test.each([
  '/projects/missing',
  '/projects/missing/members',
  '/papers/missing',
  '/builds/missing',
  '/billing/checkout?plan=missing',
  '/access-denied',
])('%s presents a recoverable unavailable state', async (path) => {
  openApp(path);
  expect(await screen.findByRole('main')).toBeInTheDocument();
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(
    screen
      .getAllByRole('link')
      .some((link) =>
        ['/projects', '/papers', '/builds', '/billing/plans', '/invitations'].includes(
          link.getAttribute('href') ?? '',
        ),
      ),
  ).toBe(true);
});
