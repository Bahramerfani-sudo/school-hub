import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test('Mobile Navigation, Schnell-Eintrag und kein horizontales Scrollen', async ({ page }) => {
  await onboard(page);
  const nav = page.getByRole('navigation', { name: 'Navigation' });
  await expect(nav).toBeVisible();
  await nav.getByRole('link', { name: 'Plan' }).click();
  await expect(page).toHaveURL(/#\/stundenplan/);
  await nav.getByRole('button', { name: 'Schnell eintragen' }).click();
  await page.getByRole('dialog', { name: 'Schnell eintragen' }).getByRole('button', { name: /Hausaufgabe/ }).click();
  const hw = page.getByRole('dialog', { name: 'Hausaufgabe eintragen' });
  await hw.getByLabel('Fach').selectOption({ label: 'Englisch' });
  await hw.getByLabel('Titel').fill('Vokabeln lernen');
  await hw.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(hw).toBeHidden();
  await nav.getByRole('button', { name: 'Mehr' }).click();
  await page.getByRole('dialog', { name: 'Alle Bereiche' }).getByRole('link', { name: 'Aufgaben' }).click();
  await expect(page.getByText('Vokabeln lernen').filter({ visible: true }).first()).toBeVisible();
  for (const path of ['#/', '#/noten', '#/karten', '#/joker', '#/kalender', '#/statistiken', '#/einstellungen']) {
    await page.goto(`./${path}`);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontaler Überlauf auf ${path}`).toBeLessThanOrEqual(1);
  }
});
