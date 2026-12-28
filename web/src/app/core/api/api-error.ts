import { ERROR_CODES } from '@vorratswart/shared';

/** Error thrown by all API calls, with a message ready to show to the user (German). */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly userMessage: string,
    readonly details?: unknown,
  ) {
    super(userMessage);
    this.name = 'ApiFailure';
  }
}

const USER_MESSAGES: Record<string, string> = {
  [ERROR_CODES.validation]: 'Die Eingaben sind unvollständig oder ungültig.',
  [ERROR_CODES.notFound]: 'Das wurde nicht gefunden.',
  [ERROR_CODES.conflict]: 'Das gibt es schon.',
  [ERROR_CODES.containerOccupied]: 'Der Behälter ist schon befüllt. Buche den Inhalt zuerst aus.',
  [ERROR_CODES.codeTaken]: 'Dieser Code gehört schon zu einem anderen Behälter.',
  [ERROR_CODES.productInStock]: 'Das Produkt ist noch im Vorrat. Buche es zuerst aus.',
  [ERROR_CODES.nothingToUndo]: 'Es gibt nichts zum Rückgängigmachen.',
  [ERROR_CODES.entryClosed]: 'Dieser Inhalt ist bereits ausgebucht.',
  [ERROR_CODES.credentialsRejected]: 'Der Zugang wurde abgelehnt. Prüfe den Token.',
  [ERROR_CODES.integrationFailed]: 'Der Dienst ist gerade nicht erreichbar. Versuche es später noch einmal.',
  [ERROR_CODES.internal]: 'Auf dem Server ist ein Fehler aufgetreten.',
};

export function userMessageFor(code: string, fallback: string): string {
  return USER_MESSAGES[code] ?? fallback;
}

/** Extracts a user-facing message from any error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiFailure) return error.userMessage;
  return 'Etwas ist schiefgelaufen.';
}
