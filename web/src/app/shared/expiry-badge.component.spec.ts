import { TestBed } from '@angular/core/testing';
import { ExpiryBadgeComponent } from './expiry-badge.component';

describe('ExpiryBadgeComponent', () => {
  function render(state: 'expired' | 'due_soon' | 'ok' | 'none', daysLeft: number | null) {
    const fixture = TestBed.createComponent(ExpiryBadgeComponent);
    fixture.componentRef.setInput('expiry', { state, daysLeft });
    fixture.detectChanges();
    const pill = fixture.nativeElement.querySelector('.pill') as HTMLElement;
    return { text: pill.textContent?.trim(), classes: pill.className };
  }

  it('shows how long an item has been expired', () => {
    expect(render('expired', -2)).toEqual({ text: 'seit 2 T', classes: 'pill expired' });
  });

  it('uses words for today and tomorrow', () => {
    expect(render('due_soon', 0).text).toBe('heute');
    expect(render('due_soon', 1).text).toBe('morgen');
  });

  it('switches to months for long shelf lives', () => {
    expect(render('ok', 59).text).toBe('59 Tage');
    expect(render('ok', 240).text).toBe('8 Mon.');
  });

  it('marks entries without best-before date', () => {
    expect(render('none', null)).toEqual({ text: 'ohne MHD', classes: 'pill none' });
  });
});
