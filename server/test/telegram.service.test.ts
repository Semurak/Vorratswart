import { beforeEach, describe, expect, it } from 'vitest';
import type { StockEntry } from '@vorratswart/shared/contracts';
import { fixedClock } from '../src/core/clock.js';
import { AppError } from '../src/core/errors.js';
import { silentLogger } from '../src/core/logger.js';
import { TelegramService, isLinkCommand } from '../src/integrations/telegram/telegram.service.js';
import { digestMessage } from '../src/integrations/telegram/telegram.messages.js';
import type { SettingsService } from '../src/modules/settings/settings.service.js';
import { FAKE_TELEGRAM_TOKEN, FakeTelegramGateway } from './fake-telegram.js';
import { MemorySettings } from './memory-settings.js';

function entry(overrides: Partial<StockEntry> & Pick<StockEntry, 'expiry'>): StockEntry {
  return {
    id: 1,
    containerId: 1,
    containerName: 'Box 3',
    product: { id: 1, name: 'Gulasch' },
    quantity: 2,
    initialQuantity: 2,
    unit: 'portion',
    locationId: 1,
    locationName: 'Gefrierschrank',
    storedAt: '2026-12-01',
    bestBefore: '2026-12-20',
    status: 'active',
    closedAt: null,
    note: null,
    ...overrides,
  };
}

describe('digestMessage', () => {
  const options = { today: '2026-12-21', appUrl: 'https://vorrat.example' };

  it('is null when nothing is due', () => {
    expect(digestMessage([entry({ expiry: { state: 'ok', daysLeft: 20 } })], options)).toBeNull();
  });

  it('lists expired and due entries and escapes HTML', () => {
    const message = digestMessage(
      [
        entry({ product: { id: 2, name: 'Milch <frisch>' }, expiry: { state: 'due_soon', daysLeft: 1 } }),
        entry({ expiry: { state: 'expired', daysLeft: -3 } }),
      ],
      options,
    );
    expect(message).toContain('21.12.2026');
    expect(message).toContain('Abgelaufen (1)');
    expect(message).toContain('seit 3 Tagen abgelaufen');
    expect(message).toContain('Milch &lt;frisch&gt;');
    expect(message).toContain('läuft morgen ab');
    expect(message).toContain('href="https://vorrat.example"');
  });
});

describe('isLinkCommand', () => {
  it('accepts the private and the group form for this bot only', () => {
    expect(isLinkCommand('/start abc', 'abc', 'vorrat_bot')).toBe(true);
    expect(isLinkCommand(' /start@Vorrat_Bot abc ', 'abc', 'vorrat_bot')).toBe(true);
    expect(isLinkCommand('/start@other_bot abc', 'abc', 'vorrat_bot')).toBe(false);
    expect(isLinkCommand('/start abd', 'abc', 'vorrat_bot')).toBe(false);
    expect(isLinkCommand('/start', 'abc', 'vorrat_bot')).toBe(false);
    expect(isLinkCommand(null, 'abc', 'vorrat_bot')).toBe(false);
  });
});

describe('TelegramService', () => {
  let gateway: FakeTelegramGateway;
  let settings: MemorySettings;
  let entries: StockEntry[];

  // 09:00 in Berlin
  const create = (now = new Date('2026-12-21T08:00:00Z')) =>
    new TelegramService(
      gateway,
      settings as unknown as SettingsService,
      { activeEntries: async () => entries },
      fixedClock(now),
      silentLogger,
      { appUrl: 'https://vorrat.example', dueSoonDays: 7 },
    );

  const connectAndLink = async (service: TelegramService) => {
    const status = await service.connect(FAKE_TELEGRAM_TOKEN);
    const code = new URL(status.linkUrl!).searchParams.get('start')!;
    gateway.startChat(code);
    return service.link();
  };

  beforeEach(() => {
    gateway = new FakeTelegramGateway();
    settings = new MemorySettings();
    entries = [entry({ expiry: { state: 'expired', daysLeft: -1 } })];
  });

  it('rejects an invalid token', async () => {
    const service = create();
    await expect(service.connect('1:wrong')).rejects.toMatchObject({
      code: 'CREDENTIALS_REJECTED',
    });
    expect((await service.status()).state).toBe('disconnected');
  });

  it('stores the token encrypted and links the chat from the deep link', async () => {
    const service = create();
    const pending = await service.connect(FAKE_TELEGRAM_TOKEN);
    expect(pending.state).toBe('awaiting_chat');
    expect(pending.linkUrl).toMatch(/^https:\/\/t\.me\/vorrat_test_bot\?start=[\w-]+$/);
    expect(settings.values.get('telegram.bot')?.secret).toBe(true);

    // A stranger's /start without the code is ignored
    gateway.updates.push({ updateId: 1, chat: { id: 7, type: 'private', name: 'Fremd' }, text: '/start' });
    expect((await service.link()).state).toBe('awaiting_chat');

    const code = new URL(pending.linkUrl!).searchParams.get('start')!;
    gateway.startChat(code, 42, 'Max');
    const linked = await service.link();
    expect(linked).toMatchObject({ state: 'connected', chatName: 'Max', linkUrl: null });
    expect(gateway.sent).toHaveLength(1);
    expect(gateway.sent[0]?.chatId).toBe(42);
    expect(gateway.updates).toHaveLength(0);
  });

  it('links a group added through the startgroup link', async () => {
    const service = create();
    const pending = await service.connect(FAKE_TELEGRAM_TOKEN);
    expect(pending.groupLinkUrl).toBe(
      `https://t.me/vorrat_test_bot?startgroup=${pending.linkCode}`,
    );

    // A command for another bot in the same group is ignored
    gateway.startGroup(pending.linkCode!, -1001, 'Haushalt', 'other_bot');
    expect((await service.link()).state).toBe('awaiting_chat');

    gateway.startGroup(pending.linkCode!, -1001, 'Haushalt', 'Vorrat_Test_Bot');
    const linked = await service.link();
    expect(linked).toMatchObject({ state: 'connected', chatName: 'Haushalt', chatIsGroup: true });
    expect(gateway.sent[0]).toMatchObject({ chatId: -1001 });
    expect(gateway.sent[0]?.html).toContain('Ihr bekommt');
  });

  it('follows a group that was upgraded to a supergroup', async () => {
    const service = create();
    const pending = await service.connect(FAKE_TELEGRAM_TOKEN);
    gateway.startGroup(pending.linkCode!, -1001);
    await service.link();

    gateway.upgradedGroups.set(-1001, -1009999);
    await service.sendTest();
    expect(gateway.sent.at(-1)?.chatId).toBe(-1009999);
    expect(settings.values.get('telegram.chat')?.value).toMatchObject({ id: -1009999, isGroup: true });

    await service.sendTest();
    expect(gateway.sent.at(-1)?.chatId).toBe(-1009999);
  });

  it('sends the daily message once after the configured hour', async () => {
    const early = create(new Date('2026-12-21T05:00:00Z')); // 06:00 local
    await connectAndLink(early);
    gateway.sent.length = 0;
    expect(await early.runDigestIfDue()).toBe(false);

    const service = create(); // 09:00 local, default hour 8
    expect(await service.runDigestIfDue()).toBe(true);
    expect(gateway.sent[0]?.html).toContain('seit gestern abgelaufen');
    expect(await service.runDigestIfDue()).toBe(false);
    expect(gateway.sent).toHaveLength(1);
    expect((await service.status()).lastDigestDate).toBe('2026-12-21');
  });

  it('skips the message when nothing is due or it is switched off', async () => {
    const service = create();
    await connectAndLink(service);
    gateway.sent.length = 0;

    await service.updatePreferences({ digestEnabled: false });
    expect(await service.runDigestIfDue()).toBe(false);

    await service.updatePreferences({ digestEnabled: true });
    entries = [];
    expect(await service.runDigestIfDue()).toBe(false);
    expect(gateway.sent).toHaveLength(0);
    expect((await service.status()).lastDigestDate).toBe('2026-12-21');
  });

  it('keeps the day open when sending fails and reports the error', async () => {
    const service = create();
    await connectAndLink(service);
    gateway.failSend = true;
    expect(await service.runDigestIfDue()).toBe(false);
    const status = await service.status();
    expect(status.lastDigestDate).toBeNull();
    expect(status.error).toBe('Too Many Requests');
  });

  it('sends alerts only when connected and enabled', async () => {
    const service = create();
    await service.alert({ source: 'alexa', reason: 'Cookie expired' });
    expect(gateway.sent).toHaveLength(0);

    await connectAndLink(service);
    await service.alert({ source: 'alexa', reason: 'Cookie expired' });
    expect(gateway.sent.at(-1)?.html).toContain('Alexa-Einkaufsliste getrennt');

    await service.updatePreferences({ alertsEnabled: false });
    const count = gateway.sent.length;
    await service.alert({ source: 'alexa', reason: 'Cookie expired' });
    expect(gateway.sent).toHaveLength(count);
  });

  it('requires a linked chat for the test message', async () => {
    const service = create();
    await expect(service.sendTest()).rejects.toBeInstanceOf(AppError);
    await connectAndLink(service);
    entries = [];
    await service.sendTest();
    expect(gateway.sent.at(-1)?.html).toContain('Alles frisch');
  });

  it('forgets token and chat on disconnect', async () => {
    const service = create();
    await connectAndLink(service);
    const status = await service.disconnect();
    expect(status.state).toBe('disconnected');
    expect(settings.values.has('telegram.bot')).toBe(false);
    expect(settings.values.has('telegram.chat')).toBe(false);
  });
});
