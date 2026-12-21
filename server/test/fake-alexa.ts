import type {
  AlexaConnectOptions,
  AlexaConnection,
  AlexaGateway,
} from '../src/integrations/alexa/alexa.gateway.js';

/** In-memory stand-in for Amazon. Records added items and can simulate failures. */
export class FakeAlexaGateway implements AlexaGateway {
  readonly items: string[] = [];
  failNext = false;
  /** When true, every connect() is rejected as if Amazon refused the session. */
  failConnect = false;
  /** When false, connect() waits for completeLogin() like a real proxy login. */
  autoLogin = true;
  private pendingLogin: (() => void) | undefined;

  async connect(options: AlexaConnectOptions): Promise<AlexaConnection> {
    if (this.failConnect) throw new Error('Session rejected');
    if (!options.session && !this.autoLogin) {
      options.onLoginRequired('http://192.168.1.10:3456/');
      await new Promise<void>((resolve) => (this.pendingLogin = resolve));
    }
    options.onSessionChanged({ localCookie: 'fake', refreshToken: 'fake' });
    return {
      addToShoppingList: async (text) => {
        if (this.failNext) {
          this.failNext = false;
          throw new Error('Amazon unavailable');
        }
        this.items.push(text);
      },
      stop: () => undefined,
    };
  }

  completeLogin(): void {
    this.pendingLogin?.();
  }
}
