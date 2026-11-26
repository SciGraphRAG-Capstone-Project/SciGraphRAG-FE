import { expect, test } from '@playwright/test';

test('password reset and change return to sign-in and end protected access', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(
    page.getByRole('heading', { name: 'Reset your password', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('owner@demo.scigraph.test');
  await page.getByRole('button', { name: 'Send reset code' }).click();
  await expect(page.getByText('Check your email', { exact: true })).toBeVisible();
  await page.getByLabel('Reset code', { exact: true }).fill('123456');
  await page.getByLabel('New password', { exact: true }).fill('Synthetic-reset-pass1!');
  await page.getByLabel('Confirm new password', { exact: true }).fill('Synthetic-reset-pass1!');
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(page.getByText('Password reset. Sign in with your new password.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.getByLabel('Email', { exact: true }).fill('owner@demo.scigraph.test');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-reset-pass1!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole('link', { name: 'Your profile', exact: true }).last().click();
  await page.getByLabel('Current password', { exact: true }).fill('wrong');
  await page.getByLabel('New password', { exact: true }).fill('Synthetic-changed-pass1!');
  await page.getByLabel('Confirm new password', { exact: true }).fill('Synthetic-changed-pass1!');
  await page.getByRole('button', { name: 'Change password and sign out' }).click();
  await expect(page.getByText(/The password change could not be verified/)).toBeVisible();
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByLabel('Current password', { exact: true }).fill('Synthetic-reset-pass1!');
  await page.getByRole('button', { name: 'Change password and sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Password changed. Sign in with your new password.')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Change password and sign out' })).toHaveCount(0);
});
