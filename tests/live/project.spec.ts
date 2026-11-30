import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

test('real browser creates, edits, inspects members, recycles and restores its own Draft', async ({
  page,
}) => {
  const origin = new URL(process.env.FE_LIVE_GATEWAY_URL!).origin;
  const name = `FE live verification ${randomUUID()}`;
  let projectId: string | undefined;
  let accessToken: string | undefined;
  const responseFor = (method: string, path: string) =>
    page.waitForResponse(
      (response) =>
        response.request().method() === method &&
        new URL(response.url()).pathname === `/api/v1/${path}`,
    );

  try {
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(process.env.FE_LIVE_EMAIL!);
    await page.getByLabel('Password', { exact: true }).fill(process.env.FE_LIVE_PASSWORD!);
    const [login] = await Promise.all([
      responseFor('POST', 'auth/login'),
      page.getByRole('button', { name: 'Sign in', exact: true }).click(),
    ]);
    expect(login.status()).toBe(200);
    accessToken = (await login.json()).data.accessToken;
    await expect(
      page.getByRole('heading', { name: 'Research projects', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Mock data', { exact: true })).toHaveCount(0);

    // A Node HTTP success cannot prove that the browser can send command headers.
    const preflight = await page.request.fetch(`${origin}/api/v1/projects`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers':
          'authorization,content-type,idempotency-key,x-correlation-id',
      },
    });
    const allowed = preflight.headers()['access-control-allow-headers']?.toLowerCase() ?? '';
    await page.getByRole('button', { name: 'New project', exact: true }).click();
    await page.getByLabel('Project name', { exact: true }).fill(name);
    if (!allowed.split(/\s*,\s*/).includes('idempotency-key')) {
      await page.getByRole('button', { name: 'Create draft', exact: true }).click();
      await expect(
        page.getByRole('dialog').getByRole('alert').filter({ hasText: 'NETWORK_ERROR' }),
      ).toBeVisible();
      await expect(page.getByLabel('Project name', { exact: true })).toHaveValue(name);
    }
    expect(
      allowed,
      'Backend CORS must allow Idempotency-Key for browser Project creation',
    ).toContain('idempotency-key');

    const [created, refreshedList] = await Promise.all([
      responseFor('POST', 'projects'),
      responseFor('GET', 'projects'),
      page.getByRole('button', { name: 'Create draft', exact: true }).click(),
    ]);
    expect(created.status()).toBe(201);
    const draft = (await created.json()).data;
    projectId = draft.id;
    expect(draft.status).toBe('DRAFT');
    expect(draft.currentMembership.role).toBe('OWNER');
    expect(refreshedList.status()).toBe(200);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const totalPages = (await refreshedList.json()).data.page.totalPages as number;
    const projectLink = page.getByRole('main').getByRole('link', { name, exact: true });
    // The public list does not promise that a newly created Project is on page one.
    for (let index = 0; index < totalPages; index++) {
      if ((await projectLink.count()) || index === totalPages - 1) break;
      const [nextPage] = await Promise.all([
        responseFor('GET', 'projects'),
        page.locator('.ant-pagination-next button').click(),
      ]);
      expect(nextPage.status()).toBe(200);
      await expect(page.locator('.ant-pagination-item-active')).toHaveAttribute(
        'title',
        String(index + 2),
      );
    }
    await projectLink.click();
    await page.getByRole('button', { name: 'Edit project', exact: true }).click();
    await page.getByLabel('Description', { exact: true }).fill('Disposable frontend verification');
    const [updated] = await Promise.all([
      responseFor('PATCH', `projects/${projectId}`),
      page.getByRole('button', { name: 'Save changes', exact: true }).click(),
    ]);
    expect(updated.status()).toBe(200);

    const [members, permissions, invitations] = await Promise.all([
      responseFor('GET', `projects/${projectId}/members`),
      responseFor('GET', `projects/${projectId}/permissions`),
      responseFor('GET', `projects/${projectId}/invitations`),
      page.goto(`/projects/${projectId}/members`),
    ]);
    expect(members.status()).toBe(200);
    expect(permissions.status()).toBe(200);
    expect(invitations.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Members & permissions' })).toBeVisible();
    const membersTable = page.getByRole('table').filter({
      has: page.getByRole('columnheader', { name: 'Member', exact: true }),
    });
    await expect(membersTable).toBeVisible();
    await expect(membersTable.getByText('Owner', { exact: true })).toBeVisible();
    // A Draft has its lifecycle notice; any additional alert is unexpected.
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(page.getByRole('alert')).toContainText('Draft project');
    await page.goto(`/projects/${projectId}`);
    await page.getByText('Project settings', { exact: true }).click();
    await page.getByRole('button', { name: 'Move to Recycle Bin', exact: true }).click();
    const [recycled] = await Promise.all([
      responseFor('DELETE', `projects/${projectId}`),
      page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click(),
    ]);
    expect(recycled.status()).toBe(200);
    await expect(page).toHaveURL('/trash');
    const [restored] = await Promise.all([
      responseFor('POST', `projects/${projectId}/restore`),
      page.getByRole('button', { name: 'Restore', exact: true }).click(),
      page
        .getByRole('dialog')
        .getByRole('button', { name: 'Restore project', exact: true })
        .click(),
    ]);
    expect(restored.status()).toBe(200);
    expect((await restored.json()).data.status).toBe('DRAFT');
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  } finally {
    // Cleanup is restricted to the unique Project created by this test.
    try {
      if (projectId && accessToken) {
        const headers = { Authorization: `Bearer ${accessToken}`, Origin: 'http://localhost:5173' };
        const root = `${origin}/api/v1/projects/${projectId}`;
        const current = await page.request.get(root, { headers });
        expect(current.status()).toBe(200);
        const project = (await current.json()).data;
        expect(project.name, 'Cleanup must target only the Project created by this test').toBe(
          name,
        );
        if (project.status !== 'RECYCLE_BIN') {
          const recycled = await page.request.delete(root, { headers });
          expect(recycled.status(), 'Disposable Project cleanup must reach the Recycle Bin').toBe(
            200,
          );
        }
        const removed = await page.request.delete(`${root}/permanent-delete`, { headers });
        expect(removed.status(), 'Disposable Project cleanup must be accepted').toBe(204);
      }
    } finally {
      await page.request.post(`${origin}/api/v1/auth/logout`, {
        headers: { Origin: 'http://localhost:5173' },
      });
    }
  }
});
