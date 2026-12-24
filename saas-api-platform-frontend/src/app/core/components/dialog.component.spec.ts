import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ConfirmService } from '../services/confirm.service';
import { TranslationService } from '../services/translation.service';
import { ConfirmDialogComponent } from './confirm-dialog.component';
import { DialogComponent } from './dialog.component';

@Component({
  standalone: true,
  imports: [DialogComponent, ConfirmDialogComponent],
  template: `
    <button id="opener" (click)="open.set(true)">New rule</button>
    @if (open()) {
      <app-dialog heading="New rule" [busy]="busy()" (closed)="open.set(false)">
        <input id="first" /><button id="save">Save</button>
      </app-dialog>
    }
    <app-confirm-dialog />
  `,
})
class HostComponent {
  readonly open = signal(false);
  readonly busy = signal(false);
}

describe('DialogComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const find = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const focused = () => (document.activeElement as HTMLElement).id;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([{ path: 'next', children: [] }]),
        { provide: TranslationService, useValue: { t: (k: string) => k } },
      ],
    });
    fixture = TestBed.createComponent(HostComponent);
    document.body.append(fixture.nativeElement);
    fixture.autoDetectChanges();
  });
  afterEach(() => fixture.nativeElement.remove());

  function press(key: string, shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }
  function openDialog(): void {
    find('#opener').focus();
    find('#opener').click();
    fixture.detectChanges();
  }

  it('is announced by its heading, starts in its first field and gives the focus back', () => {
    openDialog();
    const dialog = find('[role=dialog]');
    expect(find('#' + dialog.getAttribute('aria-labelledby')).textContent).toBe('New rule');
    expect(focused()).toBe('first');
    press('Escape');
    expect(find('[role=dialog]')).toBeNull();
    expect(focused()).toBe('opener');
  });

  it('keeps Tab inside', () => {
    openDialog();
    find('#save').focus();
    expect(press('Tab').defaultPrevented).toBe(true);
    // The first stop is the × in the corner.
    expect(document.activeElement!.getAttribute('aria-label')).toBe('btn.close');
    press('Tab', true);
    expect(focused()).toBe('save');
  });

  it('stays open while its form is being saved', () => {
    openDialog();
    fixture.componentInstance.busy.set(true);
    fixture.detectChanges();
    press('Escape');
    expect(find('[role=dialog]')).not.toBeNull();
  });

  describe('questions', () => {
    async function ask(): Promise<{ answer?: boolean }> {
      const result: { answer?: boolean } = {};
      void TestBed.inject(ConfirmService)
        .ask('Delete it?', 'Delete')
        .then((yes) => (result.answer = yes));
      fixture.detectChanges();
      return result;
    }

    it('answers yes only to the button that says what happens', async () => {
      const result = await ask();
      expect(find('[data-testid=confirm-message]').textContent).toContain('Delete it?');
      expect(find('[data-testid=confirm-yes]').textContent).toContain('Delete');
      // Enter right after opening must not delete anything.
      expect(document.activeElement).toBe(find('[data-testid=confirm-no]'));
      find('[data-testid=confirm-yes]').click();
      await fixture.whenStable();
      expect(result.answer).toBe(true);
      expect(find('[role=dialog]')).toBeNull();
    });

    it('takes Escape as no, and leaves the dialog below it open', async () => {
      openDialog();
      const result = await ask();
      press('Escape');
      await fixture.whenStable();
      expect(result.answer).toBe(false);
      expect(find('#first')).not.toBeNull();
    });

    it('takes leaving the page as no', async () => {
      const result = await ask();
      await TestBed.inject(Router).navigateByUrl('/next');
      expect(result.answer).toBe(false);
    });
  });
});
