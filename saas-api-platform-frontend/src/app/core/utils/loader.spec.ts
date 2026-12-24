import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { LoadStateComponent } from '../components/load-state.component';
import { Action } from './action';
import { loader } from './loader';

@Component({
  standalone: true,
  imports: [LoadStateComponent],
  template: `<app-load-state [of]="load" (retry)="retries = retries + 1">{{
    text
  }}</app-load-state>`,
})
class HostComponent {
  readonly load = loader();
  text = 'nothing here';
  retries = 0;
}

describe('Loader', () => {
  function create() {
    const fixture = TestBed.createComponent(HostComponent);
    const page = fixture.componentInstance;
    const shown = () => {
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    const find = (id: string) => shown().querySelector(`[data-testid="${id}"]`);
    return { fixture, page, shown, find };
  }

  it('shows "nothing here" only once the server has said so', () => {
    const { page, shown, find } = create();
    const answer = new Subject<string>();
    page.load.run(answer, (text) => (page.text = text));
    expect(find('loading')).not.toBeNull();
    expect(shown().textContent).not.toContain('nothing here');

    answer.next('nothing here');
    expect(find('loading')).toBeNull();
    expect(shown().textContent).toContain('nothing here');
  });

  it('says why loading failed and offers to try again', () => {
    const { page, shown, find } = create();
    const first = new Subject<string>();
    page.load.run(first, () => undefined);
    first.error({ error: { detail: 'Database is down' } });
    expect(shown().textContent).not.toContain('nothing here');
    expect(find('load-failed')?.textContent).toContain('Database is down');
    find('load-failed')?.querySelector('button')?.click();
    expect(page.retries).toBe(1);

    const second = new Subject<string>();
    page.load.run(second, (text) => (page.text = text));
    expect(find('loading')).not.toBeNull();
    second.next('three rows');
    expect(shown().textContent).toContain('three rows');
    expect(find('load-failed')).toBeNull();
  });

  it('keeps the page on screen while it is loaded again', () => {
    const { page, find } = create();
    const first = new Subject<string>();
    page.load.run(first, (text) => (page.text = text));
    first.next('rows');
    page.load.run(new Subject<string>(), () => undefined);
    expect(find('loading')).toBeNull();
  });

  it('lets a slow answer to an older question change nothing', () => {
    const { page } = create();
    const [slow, latest] = [new Subject<string>(), new Subject<string>()];
    page.load.run(slow, (text) => (page.text = text));
    page.load.run(latest, (text) => (page.text = text));
    latest.next('page 2');
    slow.next('page 1');
    expect(page.text).toBe('page 2');
    expect(slow.observed).toBe(false);
  });

  it('stops with the page', () => {
    const { fixture, page } = create();
    const answer = new Subject<string>();
    page.load.run(answer, () => undefined);
    fixture.destroy();
    expect(answer.observed).toBe(false);
  });
});

describe('Action', () => {
  it('sends one request for two clicks, and is ready again afterwards', () => {
    const action = new Action();
    const sent: Subject<string>[] = [];
    const next = jest.fn();
    const click = () => {
      const request = new Subject<string>();
      action.run(request, { next, error: () => undefined });
      if (request.observed) sent.push(request);
    };
    click();
    click();
    expect(sent).toHaveLength(1);
    expect(action.busy()).toBe(true);
    sent[0].next('created');
    sent[0].complete();
    expect(next).toHaveBeenCalledTimes(1);
    expect(action.busy()).toBe(false);

    click();
    sent[1].error(new Error('refused'));
    expect(action.busy()).toBe(false);
  });
});
