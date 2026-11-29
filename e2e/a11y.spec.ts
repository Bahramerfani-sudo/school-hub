import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGES = ['#/', '#/noten', '#/noten/alle', '#/noten/diagramme', '#/noten/simulator', '#/stundenplan', '#/karten', '#/joker', '#/hausaufgaben', '#/pruefungen', '#/kalender', '#/regeln', '#/statistiken', '#/ziele', '#/einstellungen'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function audit(page: Page, where: string, report: string[]) {
  const res = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  for (const v of res.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) {
    report.push(`${where} [${v.impact}] ${v.id}: ${v.help} – ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  }
}

test('Barrierefreiheit (axe): Onboarding und Dialoge', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const report: string[] = [];
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Einrichten' })).toBeVisible();
  await audit(page, 'Onboarding Start', report);
  await page.getByRole('button', { name: 'Einrichten' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await audit(page, 'Onboarding Kurse', report);
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('button', { name: 'Erst die Demo ansehen' }).click();
  await expect(page.getByText('Demo-Modus:')).toBeVisible();

  const dialogs: [string, string][] = [
    ['Note', 'Note eintragen'],
    ['Gelbe Karte', 'Gelbe Karte eintragen'],
    ['Hausaufgabe', 'Hausaufgabe eintragen'],
    ['Test', 'Test eintragen'],
  ];
  for (const [button, title] of dialogs) {
    await page.getByRole('button', { name: button, exact: true }).first().click();
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    await page.waitForTimeout(300);
    await audit(page, `Dialog „${title}“`, report);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: title })).toBeHidden();
  }
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Suche und Befehle' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Suchen' }).fill('ma');
  await audit(page, 'Suche', report);
  expect(report, report.join('\n')).toEqual([]);
});

for (const theme of ['light', 'dark'] as const) {
  test(`Barrierefreiheit (axe, ${theme === 'light' ? 'hell' : 'dunkel'}): alle Bereiche ohne schwere Verstöße`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await page.getByRole('button', { name: 'Erst die Demo ansehen' }).click();
    await expect(page.getByText('Demo-Modus:')).toBeVisible();
    await page.goto('./#/einstellungen');
    await page.getByRole('radio', { name: theme === 'dark' ? /Dunkel/ : /Hell/ }).click();
    const report: string[] = [];
    for (const path of PAGES) {
      await page.goto(`./${path}`);
      await page.waitForTimeout(500);
      await audit(page, path, report);
    }
    expect(report, report.join('\n')).toEqual([]);
  });
}
