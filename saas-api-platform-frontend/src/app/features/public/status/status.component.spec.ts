import { provideHttpClient } from '@angular/common/http';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LanguagePickerComponent } from '../../../core/components/language-picker.component';
import { StatusService } from '../../../core/services/status.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AppHeaderComponent } from '../../../layouts/main-layout/app-header.component';
import { PublicStatusComponent } from './status.component';

const answer = (overallStatus: string) =>
  of({
    data: { overallStatus, servicesCount: 1, services: [{ name: 'DB', status: 'OPERATIONAL' }] },
  });
const down = () => throwError(() => new Error('offline'));

describe('system status', () => {
  const getPublicStatus = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    getPublicStatus.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: TranslationService, useValue: { t: (key: string) => key } },
      ],
    });
    TestBed.overrideComponent(PublicStatusComponent, {
      remove: { imports: [LanguagePickerComponent] },
      add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    TestBed.overrideTemplate(AppHeaderComponent, '<a>{{ i18n.t(badge().key) }}</a>');
    jest
      .spyOn(TestBed.inject(StatusService), 'getPublicStatus')
      .mockImplementation(getPublicStatus);
  });
  afterEach(() => jest.useRealTimers());

  function open<T>(component: new (...args: never[]) => T, selector: string) {
    const fixture = TestBed.createComponent(component);
    const after = (ms: number) => {
      jest.advanceTimersByTime(ms);
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector(selector)!.textContent!.trim();
    };
    fixture.detectChanges();
    return after;
  }

  it.each([
    ['ALL_SYSTEMS_OPERATIONAL', 'status_page.all_operational'],
    ['DEGRADED_PERFORMANCE', 'status_page.degraded'],
    ['MAJOR_OUTAGE', 'status_page.outage'],
  ])('shows %s as %s', (overall, title) => {
    getPublicStatus.mockReturnValue(answer(overall));
    expect(open(PublicStatusComponent, 'h2')(0)).toBe(title);
  });

  it('never claims the system works while the API is unreachable, and recovers by itself', () => {
    getPublicStatus.mockReturnValue(down());
    const banner = open(PublicStatusComponent, 'h2');
    expect(banner(0)).toBe('status_page.unreachable');

    getPublicStatus.mockReturnValue(answer('ALL_SYSTEMS_OPERATIONAL'));
    expect(banner(30_000)).toBe('status_page.all_operational');

    // Going down again also clears the last good result.
    getPublicStatus.mockReturnValue(down());
    expect(banner(30_000)).toBe('status_page.unreachable');
  });

  it('claims nothing before the first answer', () => {
    getPublicStatus.mockReturnValue(answer('ALL_SYSTEMS_OPERATIONAL'));
    const fixture = TestBed.createComponent(PublicStatusComponent);
    expect(fixture.componentInstance.overall()).toBe('CHECKING');
  });

  it('keeps the badge in the console header up to date after a failed check', () => {
    getPublicStatus.mockReturnValue(down());
    const badge = open(AppHeaderComponent, 'a');
    expect(badge(0)).toBe('status.unreachable');
    getPublicStatus.mockReturnValue(answer('ALL_SYSTEMS_OPERATIONAL'));
    expect(badge(60_000)).toBe('status.operational');
  });
});
