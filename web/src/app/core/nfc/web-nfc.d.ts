// Minimal typings for Web NFC (Chrome on Android). Not part of the TypeScript DOM library yet.
interface NDEFRecord {
  readonly recordType: string;
  readonly mediaType?: string;
  readonly encoding?: string;
  readonly data?: DataView;
}

interface NDEFMessage {
  readonly records: readonly NDEFRecord[];
}

interface NDEFReadingEvent extends Event {
  readonly serialNumber: string;
  readonly message: NDEFMessage;
}

interface NDEFRecordInit {
  recordType: string;
  data?: string | BufferSource;
}

declare class NDEFReader extends EventTarget {
  onreading: ((event: NDEFReadingEvent) => void) | null;
  onreadingerror: ((event: Event) => void) | null;
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(
    message: string | { records: NDEFRecordInit[] },
    options?: { overwrite?: boolean; signal?: AbortSignal },
  ): Promise<void>;
}
