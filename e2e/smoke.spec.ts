import { test, expect } from '@playwright/test';

test.describe('hydrofoil smoke', () => {
  test('the water canvas and the launch screen show up', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#view')).toBeVisible();
    await expect(page.locator('#launch')).toBeVisible();
  });

  test('dev panel visible with ?dev=1', async ({ page }) => {
    await page.goto('/?dev=1');
    await expect(page.locator('#dev-panel')).toBeVisible({ timeout: 15_000 });
  });
});
