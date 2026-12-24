import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogComponent } from '../../../core/components/dialog.component';
import { WEBHOOK_EVENTS, WebhookEndpoint } from '../../../core/models';
import { TranslationService } from '../../../core/services/translation.service';

export interface WebhookForm {
  targetUrl: string;
  events: string;
}

const EVERY = '*';

/** Address and events of an endpoint, for a new one or for one that exists. */
@Component({
  selector: 'app-webhook-form',
  standalone: true,
  imports: [DialogComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog
      [heading]="t(endpoint() ? 'wh.edit_title' : 'wh.register_btn')"
      (closed)="closed.emit()"
      [busy]="busy()"
    >
      <form ngNativeValidate (ngSubmit)="save()" class="space-y-4">
        <label class="field-label">
          {{ t('wh.field_url') }}
          <input
            type="url"
            name="targetUrl"
            required
            maxlength="255"
            pattern="https?://.+"
            autocomplete="off"
            [(ngModel)]="targetUrl"
            placeholder="https://my-app.com/api/webhook"
            class="field font-mono"
          />
        </label>
        <fieldset class="space-y-2">
          <legend class="text-xs font-medium text-slate-300 mb-1.5">
            {{ t('wh.field_events') }}
          </legend>
          <label class="flex items-start gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              name="every"
              [checked]="chosen().has('*')"
              (change)="toggle('*')"
            />
            {{ t('wh.every_event') }}
          </label>
          @for (event of events; track event) {
            <label class="flex items-start gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                [name]="event"
                [disabled]="chosen().has('*')"
                [checked]="chosen().has('*') || chosen().has(event)"
                (change)="toggle(event)"
              />
              <span>
                {{ t('webhook_event.' + event) }}
                <code class="block text-[11px] text-slate-400">{{ event }}</code>
              </span>
            </label>
          }
        </fieldset>
        @if (missing()) {
          <p role="alert" class="text-xs text-rose-300">{{ t('wh.events_required') }}</p>
        }
        <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
          <button type="button" (click)="closed.emit()" [disabled]="busy()" class="btn-plain">
            {{ t('btn.cancel') }}
          </button>
          <button type="submit" [disabled]="busy()" class="btn-main">{{ t('btn.save') }}</button>
        </div>
      </form>
    </app-dialog>
  `,
})
export class WebhookFormComponent implements OnInit {
  protected readonly t = inject(TranslationService).t;
  protected readonly events = WEBHOOK_EVENTS;

  /** Empty for a new endpoint. */
  readonly endpoint = input<WebhookEndpoint | null>(null);
  readonly busy = input(false);
  readonly saved = output<WebhookForm>();
  readonly closed = output<void>();

  protected targetUrl = '';
  protected readonly chosen = signal<ReadonlySet<string>>(
    new Set(['invoice.paid', 'subscription.created']),
  );
  protected readonly missing = signal(false);

  ngOnInit(): void {
    const endpoint = this.endpoint();
    if (!endpoint) return;
    this.targetUrl = endpoint.targetUrl;
    this.chosen.set(new Set(endpoint.events.split(',')));
  }

  protected toggle(event: string): void {
    this.missing.set(false);
    this.chosen.update((before) => {
      const next = new Set(before);
      if (!next.delete(event)) next.add(event);
      return next;
    });
  }

  protected save(): void {
    const chosen = this.chosen();
    const events = chosen.has(EVERY) ? EVERY : this.events.filter((e) => chosen.has(e)).join(',');
    this.missing.set(!events);
    if (events) this.saved.emit({ targetUrl: this.targetUrl.trim(), events });
  }
}
