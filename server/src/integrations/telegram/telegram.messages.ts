import { formatQuantity, type IsoDate, type StockEntry } from '@vorratswart/shared/contracts';
import type { IntegrationAlert } from '../../core/notifier.js';

/**
 * Texts sent to Telegram. They reach the user directly, so they are German,
 * formatted with Telegram's HTML subset (b, i, a; everything else escaped).
 */

const MAX_LINES_PER_SECTION = 15;

export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function formatDate(date: IsoDate): string {
  const [year, month, day] = date.split('-');
  return `${day}.${month}.${year}`;
}

function expiredText(daysLeft: number): string {
  if (daysLeft === -1) return 'seit gestern abgelaufen';
  return `seit ${-daysLeft} Tagen abgelaufen`;
}

function dueText(daysLeft: number): string {
  if (daysLeft === 0) return 'läuft heute ab';
  if (daysLeft === 1) return 'läuft morgen ab';
  return `läuft in ${daysLeft} Tagen ab`;
}

function entryLine(entry: StockEntry, when: string): string {
  const place = [entry.containerName, entry.locationName].filter(Boolean).join(', ');
  const quantity = formatQuantity(entry.quantity, entry.unit);
  return `• <b>${escapeHtml(entry.product.name)}</b> (${escapeHtml(quantity)}) – ${when}\n   <i>${escapeHtml(place)}</i>`;
}

function section(title: string, lines: string[]): string {
  const shown = lines.slice(0, MAX_LINES_PER_SECTION);
  const more = lines.length - shown.length;
  return [title, ...shown, ...(more > 0 ? [`… und ${more} weitere`] : [])].join('\n');
}

/** Daily message; null when nothing is expired or due soon. */
export function digestMessage(
  entries: StockEntry[],
  options: { today: IsoDate; appUrl: string },
): string | null {
  const expired = entries
    .filter((e) => e.expiry.state === 'expired')
    .sort((a, b) => (a.expiry.daysLeft ?? 0) - (b.expiry.daysLeft ?? 0));
  const dueSoon = entries
    .filter((e) => e.expiry.state === 'due_soon')
    .sort((a, b) => (a.expiry.daysLeft ?? 0) - (b.expiry.daysLeft ?? 0));
  if (expired.length === 0 && dueSoon.length === 0) return null;

  const parts = [`<b>Vorratswart</b> · ${formatDate(options.today)}`];
  if (expired.length > 0) {
    parts.push(
      section(
        `🔴 <b>Abgelaufen (${expired.length})</b>`,
        expired.map((e) => entryLine(e, expiredText(e.expiry.daysLeft ?? -1))),
      ),
    );
  }
  if (dueSoon.length > 0) {
    parts.push(
      section(
        `🟡 <b>Bald fällig (${dueSoon.length})</b>`,
        dueSoon.map((e) => entryLine(e, dueText(e.expiry.daysLeft ?? 0))),
      ),
    );
  }
  parts.push(`<a href="${escapeHtml(options.appUrl)}">Vorrat öffnen</a>`);
  return parts.join('\n\n');
}

export function allFreshMessage(dueSoonDays: number): string {
  return `<b>Vorratswart</b>\n\n✅ Alles frisch. In den nächsten ${dueSoonDays} Tagen läuft nichts ab.`;
}

export function welcomeMessage(isGroup: boolean): string {
  const audience = isGroup ? 'Ihr bekommt' : 'Du bekommst';
  return (
    '<b>Vorratswart ist verbunden</b> ✅\n\n' +
    `${audience} hier jeden Tag eine Nachricht, wenn etwas abgelaufen ist oder bald abläuft. ` +
    'Uhrzeit und Benachrichtigungen lassen sich in der App unter „Mehr“ einstellen.'
  );
}

export function alertMessage(alert: IntegrationAlert): string {
  switch (alert.source) {
    case 'alexa':
      return (
        '⚠️ <b>Alexa-Einkaufsliste getrennt</b>\n\n' +
        'Neue Artikel werden gerade nicht an Alexa gesendet. ' +
        'Melde dich in der App unter „Mehr → Mit Alexa verbinden“ neu an.\n\n' +
        `<i>${escapeHtml(alert.reason)}</i>`
      );
  }
}
