import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test.describe('School Hub – zentrale Abläufe', () => {
  test('Onboarding, erste Note, automatische Aktualisierung und Speicherung nach Neustart', async ({ page }) => {
    await onboard(page);
    await expect(page.getByText('Noch keine Noten', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Note', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Note eintragen' });
    await dialog.getByLabel('Fach').selectOption({ label: 'Mathematik' });
    await dialog.getByLabel('Art der Leistung').selectOption({ label: 'Klassenarbeit' });
    await dialog.getByRole('radio', { name: /^2/ }).click();
    await expect(dialog.getByText('Gesamt:')).toBeVisible();
    await dialog.getByRole('button', { name: 'Note speichern' }).click();
    await expect(dialog).toBeHidden();

    const avg = page.getByRole('region', { name: /Gesamtdurchschnitt/ });
    await expect(avg).toContainText('2,00');
    await expect(page.getByRole('region', { name: 'Zuletzt eingetragen' })).toContainText('Mathematik');

    await page.reload();
    await expect(page.getByRole('region', { name: /Gesamtdurchschnitt/ })).toContainText('2,00');
  });

  test('Ungültige Noteneingabe wird abgelehnt', async ({ page }) => {
    await onboard(page);
    await page.getByRole('button', { name: 'Note', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Note eintragen' });
    await dialog.getByRole('button', { name: /Andere Note/ }).click();
    await dialog.getByLabel('Note frei eingeben').fill('7');
    await dialog.getByRole('button', { name: 'Note speichern' }).click();
    await expect(dialog.getByRole('alert').first()).toContainText('zwischen 1 und 6');
    await expect(dialog).toBeVisible();
  });

  test('Gelbe Karten: Maßnahmenstufe einmalig, Ferien-Rücksetzung, kein negativer Stand', async ({ page }) => {
    await onboard(page);
    await page.goto('./#/karten');
    for (const [date, reason] of [
      ['2026-09-01', 'Störung'],
      ['2026-09-15', 'Handy'],
      ['2026-10-01', 'Zu laut'],
    ]) {
      await page.getByRole('button', { name: 'Gelbe Karte eintragen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Gelbe Karte eintragen' });
      await dialog.getByLabel('Datum').fill(date);
      await dialog.getByLabel('Grund des Regelverstoßes').fill(reason);
      await dialog.getByRole('button', { name: 'Karte speichern' }).click();
      await expect(dialog).toBeHidden();
    }
    const activeCount = page.getByRole('region', { name: 'Aktive gelbe Karten' }).locator('span').first();
    await expect(activeCount).toHaveText('3');
    await expect(page.getByText('Stufe 3: Dienst für eine Woche')).toHaveCount(1);

    // Ferienentscheidung nach den Herbstferien 2026
    await page.getByRole('button', { name: 'Entscheidung eintragen' }).first().click();
    const removal = page.getByRole('dialog', { name: /Nach den Herbstferien 2026/ });
    await removal.getByRole('radio', { name: 'Zwei Karten' }).click();
    await removal.getByRole('button', { name: 'Entscheidung speichern' }).click();
    await expect(removal).toBeHidden();
    await expect(activeCount).toHaveText('1');

    // Mehrfaches Laden erzeugt keine doppelten Maßnahmen, Historie bleibt erhalten
    await page.reload();
    await page.reload();
    await expect(page.getByText('Stufe 3: Dienst für eine Woche')).toHaveCount(1);
    await expect(page.getByText('Insgesamt erhalten', { exact: true }).locator('..')).toContainText('3');
    await expect(page.getByText('Durch Ferien entfernt', { exact: true }).locator('..')).toContainText('2');
    await expect(activeCount).toHaveText('1');
  });

  test('Joker einsetzen, doppelte Nutzung verhindern und korrigieren', async ({ page }) => {
    await onboard(page);
    await page.goto('./#/joker');
    await page.getByRole('button', { name: 'Joker einsetzen' }).first().click();
    const dialog = page.getByRole('dialog', { name: /Klassenarbeits-Joker einsetzen/ });
    await dialog.getByLabel('Fach').selectOption({ label: 'Physik' });
    await dialog.getByLabel('Titel der Klassenarbeit').fill('Optik');
    await dialog.getByRole('button', { name: 'Joker einsetzen' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('img', { name: 'Klassenarbeits-Joker: benutzt' })).toBeVisible();
    await expect(page.getByText('1 von 2')).toBeVisible();

    await page.getByRole('button', { name: 'Versehentlich markiert' }).click();
    await page.getByRole('dialog', { name: 'Joker-Nutzung zurücknehmen?' }).getByRole('button', { name: 'Nutzung zurücknehmen' }).click();
    await expect(page.getByRole('img', { name: 'Klassenarbeits-Joker: verfügbar' })).toBeVisible();
    await expect(page.getByText('zurückgenommen', { exact: true })).toBeVisible();
  });

  test('Notenrechner meldet unerreichbare Ziele', async ({ page }) => {
    await onboard(page);
    for (const v of ['5', '5']) {
      await page.getByRole('button', { name: 'Note', exact: true }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Note eintragen' });
      await dialog.getByLabel('Fach').selectOption({ label: 'Deutsch' });
      await dialog.getByRole('radio', { name: new RegExp(`^${v}`) }).click();
      await dialog.getByRole('button', { name: 'Note speichern' }).click();
      await expect(dialog).toBeHidden();
    }
    await page.goto('./#/noten/simulator');
    await page.locator('#sim-subject').selectOption({ label: 'Deutsch' });
    await page.getByLabel('Gewünschter Durchschnitt').fill('2,0');
    await expect(page.getByText('mathematisch nicht erreichbar')).toBeVisible();
    await page.getByLabel('Gewünschter Durchschnitt').fill('4,0');
    await expect(page.getByText('oder besser', { exact: true })).toBeVisible();
    await expect(page.getByText('Als ganze Note reicht eine')).toBeVisible();
    // Simulation speichert nichts
    await page.goto('./#/noten/alle');
    await expect(page.getByRole('row')).toHaveCount(3);
  });

  test('Command Palette und Tastaturbedienung', async ({ page }) => {
    await onboard(page);
    await page.keyboard.press('Control+k');
    await page.getByRole('textbox', { name: 'Suchen' }).fill('kalender');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/kalender/);
    await page.keyboard.press('g');
    await page.keyboard.press('j');
    await expect(page).toHaveURL(/#\/joker/);
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Tastenkürzel' })).toBeVisible();
  });

  test('Fehlerhafte Importdatei verändert keine Daten', async ({ page }) => {
    await onboard(page);
    await page.goto('./#/einstellungen');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Datei auswählen' }).click();
    await (await chooser).setFiles({ name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"school-hub","version":1,"data":{"grades":[{"id":"x"}]}}') });
    const dialog = page.getByRole('dialog', { name: 'Import nicht möglich' });
    await expect(dialog).toContainText('Deine Daten sind unverändert');
  });

  test('Dark Mode und Akzentfarbe', async ({ page }) => {
    await onboard(page);
    await page.goto('./#/einstellungen');
    await page.getByRole('radio', { name: /Dunkel/ }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('radio', { name: 'Petrol' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'teal');
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('Live-Stundenplan: aktueller Unterricht am Schultag, keiner in den Ferien', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-30T08:30:00+01:00'));
    await onboard(page);
    await expect(page.getByRole('region', { name: /Deutsch/ }).first()).toContainText('Jetzt im 1. Block');
    await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+01:00'));
    await page.reload();
    await expect(page.getByText('Weihnachtsferien 2026/27').first()).toBeVisible();
    await expect(page.getByText(/Jetzt im/)).toHaveCount(0);
  });

  test('Demo-Modus ist getrennt von echten Daten', async ({ page }) => {
    await onboard(page);
    await page.goto('./#/einstellungen');
    await page.getByRole('button', { name: 'Demo ansehen' }).click();
    await page.getByRole('dialog', { name: 'Demo-Modus starten?' }).getByRole('button', { name: 'Demo starten' }).click();
    await expect(page.getByText('Demo-Modus:')).toBeVisible();
    await page.goto('./#/noten/alle');
    await expect(page.getByRole('row').nth(10)).toBeVisible();
    await page.getByRole('button', { name: 'Demo beenden' }).click();
    await expect(page.getByText('Demo-Modus:')).toHaveCount(0);
    await page.goto('./#/noten/alle');
    await expect(page.getByText('Noch keine Noten', { exact: true })).toBeVisible();
  });

  test('Prüfung planen, Checkliste abhaken und Note ohne Duplikat übernehmen', async ({ page }) => {
    await onboard(page);
    await page.goto('./#/pruefungen');
    await page.getByRole('button', { name: 'Klassenarbeit', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Klassenarbeit eintragen' });
    await form.getByLabel('Fach', { exact: true }).selectOption({ label: 'Mathematik' });
    await form.locator('#ex-title').fill('Brüche');
    await form.getByLabel('Datum', { exact: true }).fill('2026-11-20');
    await form.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(form).toBeHidden();

    await page.getByRole('button', { name: /Brüche/ }).first().click();
    const detail = page.getByRole('dialog', { name: 'Brüche' });
    for (const step of ['Aufgaben 1 bis 5', 'Formeln wiederholen']) {
      await detail.getByLabel('Neuer Lernschritt').fill(step);
      await detail.getByLabel('Neuer Lernschritt').press('Enter');
    }
    await detail.getByText('Aufgaben 1 bis 5').click();
    await expect(detail.getByText('1 von 2 erledigt')).toBeVisible();

    await detail.getByRole('radio', { name: /^2/ }).click();
    await detail.getByRole('button', { name: 'In Noten übernehmen' }).click();
    await expect(detail.getByText('Eingetragen:')).toBeVisible();
    await detail.getByRole('radio', { name: /^3/ }).click();
    await detail.getByRole('button', { name: 'Note aktualisieren' }).click();
    await page.keyboard.press('Escape');

    await page.goto('./#/noten/alle');
    await expect(page.getByRole('row')).toHaveCount(2);
    await expect(page.getByRole('row').nth(1)).toContainText('Brüche');
    await expect(page.getByRole('row').nth(1)).toContainText('3');
  });

  test('Löschen lässt sich rückgängig machen', async ({ page }) => {
    await onboard(page);
    await page.getByRole('button', { name: 'Note', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Note eintragen' });
    await dialog.getByLabel('Fach').selectOption({ label: 'Englisch' });
    await dialog.getByRole('radio', { name: /^1/ }).click();
    await dialog.getByRole('button', { name: 'Note speichern' }).click();
    await page.goto('./#/noten/alle');
    await page.getByRole('row').nth(1).click();
    await page.getByRole('dialog', { name: 'Note bearbeiten' }).getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Noch keine Noten', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    await expect(page.getByRole('row')).toHaveCount(2);
    await page.reload();
    await expect(page.getByRole('row')).toHaveCount(2);
  });

  test('Unterrichtsfreier Tag im Kalender stoppt die Live-Anzeige', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-30T08:30:00+01:00'));
    await onboard(page);
    await expect(page.getByText('Jetzt im 1. Block')).toBeVisible();
    await page.goto('./#/kalender');
    await page.getByRole('button', { name: 'Termin eintragen' }).click();
    const form = page.getByRole('dialog', { name: 'Termin eintragen' });
    await form.getByLabel('Titel', { exact: true }).fill('Pädagogischer Tag');
    await form.getByLabel('Art', { exact: true }).selectOption({ label: 'Unterrichtsfreier Tag' });
    await form.getByLabel('Datum', { exact: true }).fill('2026-11-30');
    await form.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(form).toBeHidden();
    await expect(page.getByText('Pädagogischer Tag').first()).toBeVisible();
    await page.goto('./#/');
    await expect(page.getByText(/Jetzt im/)).toHaveCount(0);
    await expect(page.getByRole('region', { name: /Nächste Stunde/ })).toContainText('Pädagogischer Tag');
  });

  test('Offline: App lädt nach dem ersten Besuch ohne Netz', async ({ page, context }) => {
    await page.goto('./');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Einrichten' })).toBeVisible();
    await context.setOffline(false);
  });
});
