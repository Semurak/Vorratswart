import { Injectable } from '@angular/core';
import type { BarcodeDetector as BarcodeDetectorPonyfill } from 'barcode-detector/ponyfill';

type Detector = Pick<BarcodeDetectorPonyfill, 'detect'>;

export interface ScanSession {
  stop(): void;
}

const SCAN_INTERVAL_MS = 200;

/**
 * Reads QR codes from the camera. Uses the native BarcodeDetector (Chrome on Android)
 * and falls back to a WebAssembly implementation elsewhere, e.g. desktop browsers.
 */
@Injectable({ providedIn: 'root' })
export class BarcodeScannerService {
  private detector: Promise<Detector> | undefined;

  get isCameraAvailable(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  async start(video: HTMLVideoElement, onText: (text: string) => void): Promise<ScanSession> {
    const detector = await this.getDetector();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    video.srcObject = stream;
    video.setAttribute('playsinline', 'true');
    await video.play();

    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (!active) return;
      try {
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const [code] = await detector.detect(video);
          if (code?.rawValue && active) onText(code.rawValue);
        }
      } catch {
        // A single failed frame is not an error; keep scanning.
      }
      if (active) timer = setTimeout(tick, SCAN_INTERVAL_MS);
    };
    void tick();

    return {
      stop: () => {
        active = false;
        if (timer) clearTimeout(timer);
        stream.getTracks().forEach((track) => track.stop());
        video.srcObject = null;
      },
    };
  }

  private getDetector(): Promise<Detector> {
    this.detector ??= this.createDetector();
    return this.detector;
  }

  private async createDetector(): Promise<Detector> {
    const Native = (globalThis as { BarcodeDetector?: typeof BarcodeDetectorPonyfill })
      .BarcodeDetector;
    if (Native) {
      const formats: readonly string[] = await Native.getSupportedFormats().catch(() => []);
      if (formats.includes('qr_code')) return new Native({ formats: ['qr_code'] });
    }
    const { BarcodeDetector } = await import('barcode-detector/ponyfill');
    return new BarcodeDetector({ formats: ['qr_code'] });
  }
}
