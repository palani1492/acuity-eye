import { test, expect } from '@playwright/test';
import { silence } from './silence';

// Edge cases from the 30 Nov bug hunt.

test('a quick double tap on "It matches" does not also press the next screen\'s button', async ({ page, hasTouch }) => {
  await silence(page, { tapGuard: true }); // keeps the real double-tap guard on
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.setViewportSize({ width: 440, height: 750 }); // here the two buttons sit in the same spot
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').scrollIntoViewIfNeeded();
  const box = (await page.getByTestId('card-done').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const tap = () => (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await tap();
  await page.waitForTimeout(120);
  await tap();
  await expect(page.getByTestId('dist-ready')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(page.getByTestId('dist-ready')).toBeVisible(); // still here: the second tap was dropped
  await page.getByTestId('dist-ready').click(); // a normal tap later still works
  await expect(page).toHaveURL(/cover-right/);
});

test('damaged saved lists still open the home screen', async ({ page }) => {
  await silence(page);
  await page.addInitScript(() => {
    localStorage.setItem('eyecheck.people', 'null');
    localStorage.setItem('eyecheck.screens', '"abc"');
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible();
  await page.goto('/#/screen');
  await expect(page.locator('main')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a long name with no spaces wraps instead of widening the page', async ({ page }) => {
  await silence(page);
  await page.addInitScript(() => {
    localStorage.setItem('eyecheck.people', JSON.stringify([{ id: 'x1', name: 'A'.repeat(60), age: 30 }]));
  });
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(1);
});
