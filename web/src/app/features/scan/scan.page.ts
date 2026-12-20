import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CODE_TYPE_LABELS, type ResolveCodeInput } from '@vorratswart/shared';
import { errorMessage } from '../../core/api/api-error';
import { ContainersApi } from '../../core/api/containers.api';
import { NfcService } from '../../core/nfc/nfc.service';
import { BarcodeScannerService, type ScanSession } from '../../core/scan/barcode-scanner.service';
import { ToastService } from '../../core/ui/toast.service';

type CameraState = 'starting' | 'running' | 'denied' | 'unavailable';

/** Reads a container by camera (QR) or NFC at the same time and opens it. */
@Component({
  selector: 'vw-scan-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './scan.page.html',
  styleUrl: './scan.page.scss',
})
export class ScanPage {
  private readonly scanner = inject(BarcodeScannerService);
  private readonly nfc = inject(NfcService);
  private readonly containersApi = inject(ContainersApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private session: ScanSession | undefined;
  private readonly nfcAbort = new AbortController();
  private busy = false;
  private lastText = '';

  protected readonly cameraState = signal<CameraState>('starting');
  protected readonly nfcState = signal<'off' | 'listening' | 'unsupported'>(
    this.nfc.isSupported ? 'off' : 'unsupported',
  );
  protected readonly status = signal<string | null>(null);
  protected manualText = '';

  constructor() {
    afterNextRender(() => {
      void this.startCamera();
      void this.startNfc();
    });
    inject(DestroyRef).onDestroy(() => {
      this.session?.stop();
      this.nfcAbort.abort();
    });
  }

  protected async startNfc(): Promise<void> {
    if (!this.nfc.isSupported) return;
    try {
      await this.nfc.watch(
        (read) => void this.handle({ text: read.text ?? undefined, nfcSerial: read.serialNumber ?? undefined }),
        this.nfcAbort.signal,
      );
      this.nfcState.set('listening');
    } catch {
      // Permission prompt needs a user gesture the first time; the button retries.
      this.nfcState.set('off');
    }
  }

  protected submitManual(): void {
    const text = this.manualText.trim();
    if (text) void this.handle({ text });
  }

  private async startCamera(): Promise<void> {
    if (!this.scanner.isCameraAvailable) {
      this.cameraState.set('unavailable');
      return;
    }
    try {
      this.session = await this.scanner.start(this.video().nativeElement, (text) => {
        // The same code is reported on every frame; handle it once.
        if (text === this.lastText) return;
        this.lastText = text;
        void this.handle({ text });
      });
      this.cameraState.set('running');
    } catch (error) {
      const denied = error instanceof DOMException && error.name === 'NotAllowedError';
      this.cameraState.set(denied ? 'denied' : 'unavailable');
    }
  }

  private async handle(input: ResolveCodeInput): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    navigator.vibrate?.(40);
    try {
      const result = await firstValueFrom(this.containersApi.resolve(input));
      switch (result.status) {
        case 'found':
          await this.router.navigate(['/containers', result.container.id]);
          return;
        case 'unknown':
          this.status.set(`${CODE_TYPE_LABELS[result.codes[0]!.type]} erkannt, noch keinem Behälter zugeordnet`);
          await this.router.navigate(['/containers/new'], {
            queryParams: { codes: JSON.stringify(result.codes) },
          });
          return;
        case 'unrecognized':
          this.status.set('Dieser Code gehört nicht zu Vorratswart oder Zwilling.');
          break;
      }
    } catch (error) {
      this.toasts.error(errorMessage(error));
    } finally {
      this.busy = false;
      // Allow scanning the same code again after a short pause.
      setTimeout(() => (this.lastText = ''), 2000);
    }
  }
}
