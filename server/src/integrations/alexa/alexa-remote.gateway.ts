import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Logger } from '../../core/logger.js';
import type {
  AlexaConnectOptions,
  AlexaConnection,
  AlexaGateway,
  AlexaSession,
} from './alexa.gateway.js';

export interface AlexaRemoteGatewayOptions {
  /** Host or IP under which the browser reaches the login proxy (must match exactly). */
  proxyHost: string | undefined;
  proxyPort: number;
  amazonPage: string;
  logger: Logger;
}

const COOKIE_REFRESH_MS = 4 * 24 * 60 * 60 * 1000;
const LOGIN_TIMEOUT_MS = 15 * 60 * 1000;

/** Callback-style API of alexa-remote2 that we use, typed loosely on purpose. */
interface AlexaRemoteInstance {
  cookieData: AlexaSession | null;
  on(event: 'cookie', listener: () => void): void;
  init(
    options: Record<string, unknown>,
    callback: (error?: Error | null) => void,
    refreshCallback?: (error?: Error | null) => void,
  ): void;
  getListsV2(callback: (error: Error | null, lists?: { listId: string; listType: string }[]) => void): void;
  addListItem(listId: string, text: string, callback: (error: Error | null) => void): void;
  getAlexaCookie(): { stopProxyServer(callback?: () => void): void };
  stop(): void;
}

/**
 * Adapter for the unofficial `alexa-remote2` library. Amazon has no public API for the
 * shopping list, so this may break when Amazon changes its website API.
 */
export class AlexaRemoteGateway implements AlexaGateway {
  constructor(private readonly options: AlexaRemoteGatewayOptions) {}

  async connect(options: AlexaConnectOptions): Promise<AlexaConnection> {
    const { proxyHost, proxyPort, amazonPage, logger } = this.options;
    if (!options.session && !proxyHost) {
      throw new Error('ALEXA_PROXY_HOST is not configured');
    }

    const { AlexaRemote } = (await import('alexa-remote2')) as unknown as {
      AlexaRemote: new () => AlexaRemoteInstance;
    };
    const alexa = new AlexaRemote();
    const session = options.session;

    alexa.on('cookie', () => {
      if (alexa.cookieData) options.onSessionChanged(alexa.cookieData);
    });

    return new Promise<AlexaConnection>((resolve, reject) => {
      let settled = false;
      let loginTimer: NodeJS.Timeout | undefined;

      const fail = (error: Error) => {
        if (loginTimer) clearTimeout(loginTimer);
        if (settled) return options.onBackgroundError(error);
        settled = true;
        stopAll(alexa);
        reject(error);
      };

      alexa.init(
        {
          ...(session
            ? { cookie: session, formerRegistrationData: session, macDms: session['macDms'] }
            : {}),
          proxyOnly: true,
          ...(proxyHost ? { proxyOwnIp: proxyHost, proxyPort, proxyListenBind: '0.0.0.0' } : {}),
          proxyLogLevel: 'warn',
          amazonPage,
          acceptLanguage: 'de-DE',
          deviceAppName: 'Vorratswart',
          // The library defaults to a file inside node_modules, which is read-only in the container.
          formerDataStorePath: join(tmpdir(), 'vorratswart-alexa-device.json'),
          bluetooth: false,
          notifications: false,
          usePushConnection: false,
          cookieRefreshInterval: COOKIE_REFRESH_MS,
          logger: (...args: unknown[]) => logger.debug({ alexa: args.join(' ') }, 'alexa-remote2'),
        },
        (error) => {
          if (error) {
            // The library reports "please open the proxy" as an error and calls back again after login.
            if (/Please open http/i.test(error.message) && proxyHost) {
              options.onLoginRequired(`http://${proxyHost}:${proxyPort}/`);
              loginTimer ??= setTimeout(
                () => fail(new Error('Amazon login was not completed in time')),
                LOGIN_TIMEOUT_MS,
              );
              return;
            }
            return fail(error);
          }
          if (loginTimer) clearTimeout(loginTimer);
          if (alexa.cookieData) options.onSessionChanged(alexa.cookieData);
          if (settled) return;
          settled = true;
          resolve(createConnection(alexa));
        },
        (refreshError) => {
          if (refreshError) options.onBackgroundError(refreshError);
          else if (alexa.cookieData) options.onSessionChanged(alexa.cookieData);
        },
      );
    });
  }
}

function createConnection(alexa: AlexaRemoteInstance): AlexaConnection {
  let shoppingListId: string | undefined;

  const findShoppingList = () =>
    new Promise<string>((resolve, reject) => {
      alexa.getListsV2((error, lists) => {
        if (error) return reject(error);
        const list = lists?.find((l) => l.listType === 'SHOP');
        if (!list) return reject(new Error('Alexa shopping list not found'));
        resolve(list.listId);
      });
    });

  return {
    async addToShoppingList(text) {
      shoppingListId ??= await findShoppingList();
      await new Promise<void>((resolve, reject) => {
        alexa.addListItem(shoppingListId!, text, (error) => (error ? reject(error) : resolve()));
      });
    },
    stop: () => stopAll(alexa),
  };
}

function stopAll(alexa: AlexaRemoteInstance): void {
  try {
    alexa.getAlexaCookie().stopProxyServer();
  } catch {
    // Proxy was not running
  }
  try {
    alexa.stop();
  } catch {
    // Already stopped
  }
}
