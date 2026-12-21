import { TestBed } from '@angular/core/testing';
import { WeeklyChartComponent, isoWeek } from './weekly-chart.component';

describe('isoWeek', () => {
  it('follows ISO 8601 around the turn of the year', () => {
    expect(isoWeek('2026-12-21')).toBe(52);
    expect(isoWeek('2026-12-28')).toBe(53);
    expect(isoWeek('2027-01-04')).toBe(1);
    expect(isoWeek('2025-12-29')).toBe(1);
  });
});

describe('WeeklyChartComponent', () => {
  it('scales bars to the busiest week and reads out the latest week', () => {
    const fixture = TestBed.createComponent(WeeklyChartComponent);
    fixture.componentRef.setInput('weeks', [
      { weekStart: '2026-12-14', consumed: 3, discarded: 1 },
      { weekStart: '2026-12-21', consumed: 2, discarded: 0 },
    ]);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const segments = [...element.querySelectorAll<HTMLElement>('.seg')].map((s) => s.style.height);
    expect(segments).toEqual(['25%', '75%', '50%']);
    expect(element.querySelector('.readout')?.textContent).toContain('KW 52');
    expect(element.querySelector('.max')?.textContent?.trim()).toBe('4');
  });
});
