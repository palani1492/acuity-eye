import { test, expect } from '@playwright/test';
import { silence } from './silence';

// Two saved people, seeded once (later reloads keep what the test changed).
test.beforeEach(async ({ page }) => {
  await silence(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
    const eye = { line: '6/9', logmar: 0.18, trials: 9 };
    localStorage.setItem(
      'eyecheck.people',
      JSON.stringify([
        { id: 'aa', name: 'Name 1', age: 60, at: '2026-11-29T05:00:00Z', distanceMm: 3000, right: eye, left: eye },
        { id: 'bb', name: 'Name 2', age: null, at: '2026-11-30T05:00:00Z', distanceMm: 3000, right: eye, left: eye },
      ]),
    );
  });
});

test('people: rename and set age from a result page, Back returns there; delete asks once in the page', async ({ page }) => {
  await page.goto('/#/result/aa');
  await page.getByTestId('person-edit').click();
  await expect(page).toHaveURL(/#\/people\/aa$/);
  const card = page.getByTestId('person-card').first();
  await expect(card).toHaveAttribute('data-id', 'aa');
  await card.getByTestId('edit-name').fill('Amma');
  await card.getByTestId('edit-age').fill('62');
  await card.getByTestId('edit-save').click();
  await expect(page.getByTestId('people-status')).toHaveText('Saved.');
  await page.getByTestId('back').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Result for Amma' })).toBeVisible();

  await page.goto('/#/');
  await expect(page.getByTestId('person')).toHaveText(['Name 2', 'Amma']);
  await page.getByTestId('people-manage').click();
  const second = page.locator('[data-testid="person-card"][data-id="bb"]');
  await second.getByTestId('edit-delete').click();
  await expect(second.getByTestId('delete-confirm')).toContainText('Delete Name 2 and all their checks');
  await second.getByTestId('delete-no').click();
  await expect(second.getByTestId('delete-confirm')).toBeHidden();
  await second.getByTestId('edit-delete').click();
  await second.getByTestId('delete-yes').click();
  await expect(page.getByTestId('people-status')).toHaveText('Name 2 deleted.');
  await expect(page.getByTestId('person-card')).toHaveCount(1);
  await page.reload();
  await page.goto('/#/');
  await expect(page.getByTestId('person')).toHaveText(['Amma']);
});

test('people: shared results have no edit link', async ({ page }) => {
  await page.goto('/#/result/aa');
  await expect(page.getByTestId('person-edit')).toBeVisible();
  const href = (await page.getByTestId('share-wa').getAttribute('href'))!;
  const link = decodeURIComponent(href).match(/(http\S+#\/r\/[A-Za-z0-9_-]+)/)![1];
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await expect(page.getByTestId('shared-note')).toBeVisible();
  await expect(page.getByTestId('person-edit')).toHaveCount(0);
});
