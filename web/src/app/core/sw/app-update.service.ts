import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { ToastService } from '../ui/toast.service';

/** Offers a reload as soon as a new app version has been downloaded. */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  watch(): void {
    if (!this.swUpdate.isEnabled) return;
    this.swUpdate.versionUpdates
      .pipe(
        filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() =>
        this.toasts.show(
          'Eine neue Version ist da.',
          'info',
          { label: 'Neu laden', run: () => document.location.reload() },
          0,
        ),
      );
  }
}
