import { expect, type Page } from '@playwright/test';

/** Durchläuft das Onboarding mit Standardwerten (optional mit Name). */
export async function onboard(page: Page, name = 'Bahram') {
  await page.goto('./');
  await page.getByRole('button', { name: 'Einrichten' }).click();
  await page.getByLabel('Vorname').fill(name);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: /Spanisch 1/ }).click();
  await page.getByRole('button', { name: /WPMu5/ }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
}

export async function closeToasts(page: Page) {
  for (const b of await page.getByRole('button', { name: 'Meldung schließen' }).all()) await b.click().catch(() => undefined);
}
