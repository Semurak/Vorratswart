import { ChangeDetectionStrategy, Component, inject, input, signal, type OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { ContainersApi } from '../../core/api/containers.api';

/** Entry point for NFC tags and own QR labels: /c/<code> opens the container. */
@Component({
  selector: 'vw-own-code-redirect-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="page">
      @if (error(); as message) {
        <div class="card empty">
          <p>{{ message }}</p>
          <a class="btn" routerLink="/scan">Zum Scanner</a>
        </div>
      } @else {
        <p class="muted">Öffne Behälter {{ code() }} …</p>
      }
    </div>
  `,
})
export class OwnCodeRedirectPage implements OnInit {
  private readonly api = inject(ContainersApi);
  private readonly router = inject(Router);

  readonly code = input.required<string>();
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const container = await firstValueFrom(this.api.getByOwnCode(this.code()));
      await this.router.navigate(['/containers', container.id], { replaceUrl: true });
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
