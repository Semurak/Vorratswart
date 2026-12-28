import { TestBed } from '@angular/core/testing';
import { DeleteButtonComponent } from './delete-button.component';

describe('DeleteButtonComponent', () => {
  it('emits only after the confirmation', () => {
    const fixture = TestBed.createComponent(DeleteButtonComponent);
    fixture.componentRef.setInput('label', 'Behälter löschen');
    fixture.componentRef.setInput('question', 'Wirklich?');
    let confirmed = 0;
    fixture.componentInstance.confirmed.subscribe(() => confirmed++);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector('button')!.click();
    fixture.detectChanges();
    expect(confirmed).toBe(0);
    expect(element.textContent).toContain('Wirklich?');

    element.querySelector<HTMLButtonElement>('.danger')!.click();
    expect(confirmed).toBe(1);
  });
});
