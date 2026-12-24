import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TracingComponent } from './tracing.component';

const traces = (count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => ({
    traceId: `req-${from + i}`,
    httpMethod: 'GET',
    endpoint: '/rates',
    httpStatus: 200,
    durationMs: 12,
    timestamp: new Date(Date.UTC(2026, 11, 20, 10, 0, 0) - (from + i) * 1000).toISOString(),
  }));

describe('TracingComponent', () => {
  let fixture: ComponentFixture<TracingComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TracingComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { failure: jest.fn() } },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TracingComponent);
    fixture.detectChanges();
  });

  const list = (): TestRequest => http.expectOne((r) => r.url.endsWith('/traces'));
  function answer(request: TestRequest, data: object[]): void {
    request.flush({ data });
    http
      .match((r) => r.url.endsWith('/waterfall'))
      .forEach((r) => r.flush({ data: { ...data[0], totalDurationMs: 12, spans: [] } }));
    fixture.detectChanges();
  }
  const text = () => fixture.nativeElement.textContent as string;

  it('looks for errors on a path, and says when nothing matches', () => {
    answer(list(), traces(1));
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const field = form.querySelector('input')!;
    field.value = ' /rates ';
    field.dispatchEvent(new Event('input'));
    const menu = form.querySelector('select')!;
    menu.value = 'ERROR';
    menu.dispatchEvent(new Event('change'));
    const found = list();
    expect(found.request.params.toString()).toBe('outcome=ERROR&search=/rates');
    answer(found, []);
    expect(text()).toContain('tracing.none_found');
  });

  it('goes back in time from the oldest one on screen', () => {
    const newest = traces(50);
    answer(list(), newest);
    const older = [...fixture.nativeElement.querySelectorAll('button')].find((b) =>
      b.textContent.includes('tracing.older'),
    );
    older.click();
    const next = list();
    expect(next.request.params.get('before')).toBe(newest[49].timestamp);
    answer(next, traces(3, 50));
    expect(fixture.componentInstance.traces()).toHaveLength(53);
    expect(text()).not.toContain('tracing.older');
  });
});
