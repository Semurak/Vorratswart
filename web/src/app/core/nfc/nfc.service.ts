import { Injectable } from '@angular/core';

export interface NfcRead {
  serialNumber: string | null;
  /** First URL or text record on the tag, if any. */
  text: string | null;
}

/**
 * Web NFC wrapper. Works in Chrome on Android over HTTPS; everywhere else `isSupported` is false.
 * Tags store the container URL, so Android also opens the app when it is closed.
 */
@Injectable({ providedIn: 'root' })
export class NfcService {
  get isSupported(): boolean {
    return typeof window !== 'undefined' && 'NDEFReader' in window;
  }

  /** Listens for tags until the signal is aborted. */
  async watch(onRead: (read: NfcRead) => void, signal: AbortSignal): Promise<void> {
    const reader = new NDEFReader();
    reader.onreading = (event) =>
      onRead({ serialNumber: event.serialNumber || null, text: readFirstText(event.message) });
    await reader.scan({ signal });
  }

  /** Writes the container URL to the next tag held to the phone. */
  async writeUrl(url: string, signal?: AbortSignal): Promise<void> {
    const reader = new NDEFReader();
    await reader.write(
      { records: [{ recordType: 'url', data: url }] },
      { overwrite: true, ...(signal ? { signal } : {}) },
    );
  }
}

function readFirstText(message: NDEFMessage): string | null {
  for (const record of message.records) {
    if ((record.recordType === 'url' || record.recordType === 'text') && record.data) {
      return new TextDecoder(record.encoding ?? 'utf-8').decode(record.data);
    }
  }
  return null;
}
