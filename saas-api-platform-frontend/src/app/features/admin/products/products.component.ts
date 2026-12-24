import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { Product, UpsertProductDto } from '../../../core/models';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ProductService } from '../../../core/services/product.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

type PlanForm = Required<UpsertProductDto>;

const NEW_PLAN: PlanForm = {
  code: '',
  name: '',
  description: '',
  basePrice: 29,
  planType: 'FIXED',
  rateLimitPerMinute: 120,
};

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [
    CardTableDirective,
    DialogComponent,
    FormsModule,
    LoadStateComponent,
    LocalizedNumberPipe,
    MoneyPipe,
  ],
  template: `
    <div class="space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">
            {{ i18n.t('products.title') }}
          </h1>
          <p class="text-sm text-slate-400 mt-1">
            {{ i18n.t('products.subtitle') }}
          </p>
        </div>

        <button type="button" (click)="edit(null)" class="btn-main shrink-0 whitespace-nowrap">
          {{ i18n.t('products.create_btn') }}
        </button>
      </div>

      @if (form(); as plan) {
        <app-dialog
          [heading]="i18n.t(editing() ? 'products.edit_title' : 'products.modal_title')"
          (closed)="form.set(null)"
          [busy]="saving.busy()"
        >
          <form ngNativeValidate (ngSubmit)="save(plan)" class="space-y-4">
            @if (editing()) {
              <p class="text-xs text-slate-400">{{ i18n.t('products.edit_hint') }}</p>
            }
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label class="field-label">
                {{ i18n.t('products.field_code') }}
                <input
                  name="code"
                  required
                  pattern="[A-Za-z0-9_]{3,64}"
                  [title]="i18n.t('products.code_hint')"
                  [(ngModel)]="plan.code"
                  placeholder="ULTRA_SCALE"
                  class="field font-mono uppercase"
                />
              </label>
              <label class="field-label">
                {{ i18n.t('products.field_name') }}
                <input
                  name="name"
                  required
                  minlength="2"
                  maxlength="120"
                  [(ngModel)]="plan.name"
                  placeholder="Ultra Scale"
                  class="field"
                />
              </label>
            </div>
            <label class="field-label">
              {{ i18n.t('products.field_desc') }}
              <textarea
                name="description"
                rows="2"
                maxlength="2000"
                [(ngModel)]="plan.description"
                [placeholder]="i18n.t('products.desc_placeholder')"
                class="field"
              ></textarea>
            </label>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label class="field-label">
                {{ i18n.t('products.field_price') }}
                <input
                  type="number"
                  name="basePrice"
                  required
                  min="0"
                  max="1000000"
                  step="0.01"
                  [(ngModel)]="plan.basePrice"
                  class="field"
                />
              </label>
              <label class="field-label">
                {{ i18n.t('products.field_type') }}
                <select name="planType" [(ngModel)]="plan.planType" class="field">
                  <option value="FIXED">{{ i18n.t('plan.FIXED') }}</option>
                  <option value="METERED">{{ i18n.t('plan.METERED') }}</option>
                  <option value="TIERED">{{ i18n.t('plan.TIERED') }}</option>
                </select>
              </label>
              <label class="field-label">
                {{ i18n.t('products.field_rate') }}
                <input
                  type="number"
                  name="rateLimitPerMinute"
                  required
                  min="1"
                  max="100000"
                  step="1"
                  [(ngModel)]="plan.rateLimitPerMinute"
                  class="field"
                />
              </label>
            </div>
            <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                (click)="form.set(null)"
                [disabled]="saving.busy()"
                class="btn-plain"
              >
                {{ i18n.t('btn.cancel') }}
              </button>
              <button type="submit" [disabled]="saving.busy()" class="btn-main">
                {{ i18n.t('products.save_btn') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="productsLoad" (retry)="loadProducts()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ i18n.t('products.th_code') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('products.th_name') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('products.th_price') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('products.th_type') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('products.th_limit') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ i18n.t('products.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (p of products(); track p.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 font-mono font-bold text-brand-400">{{ p.code }}</td>
                    <td class="py-4 px-6 font-semibold text-white">{{ p.name }}</td>
                    <td class="py-4 px-6 font-bold text-white">{{ p.basePrice | appMoney }}</td>
                    <td class="py-4 px-6">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20"
                      >
                        {{ i18n.t('plan.' + p.planType) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-slate-300">
                      {{
                        i18n.t('products.req_per_min', {
                          n: (p.rateLimitPerMinute | appNumber) ?? '',
                        })
                      }}
                    </td>
                    <td class="py-4 px-6">
                      <div class="flex justify-end gap-2">
                        <button type="button" (click)="edit(p)" class="btn-quiet">
                          {{ i18n.t('common.edit') }}
                        </button>
                        <button
                          type="button"
                          (click)="withdraw(p)"
                          [disabled]="changing.busy()"
                          class="btn-danger"
                        >
                          {{ i18n.t('products.withdraw') }}
                        </button>
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="text-center py-10 text-slate-400">
                      {{ i18n.t('products.empty') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-load-state>
      </div>
    </div>
  `,
})
export class AdminProductsComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private readonly productService = inject(ProductService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  readonly products = signal<Product[]>([]);
  /** The plan being written; null while the dialog is closed. */
  protected readonly form = signal<PlanForm | null>(null);
  protected readonly editing = signal<Product | null>(null);
  protected readonly productsLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.productsLoad.run(this.productService.getAllProducts(), (res) =>
      this.products.set(res.data),
    );
  }

  /** Opens the form with `product`, or empty for a new plan. */
  protected edit(product: Product | null): void {
    this.editing.set(product);
    if (!product) {
      this.form.set({ ...NEW_PLAN });
      return;
    }
    const { code, name, description, basePrice, planType, rateLimitPerMinute } = product;
    this.form.set({
      code,
      name,
      description: description ?? '',
      basePrice,
      planType,
      rateLimitPerMinute,
    });
  }

  protected save(plan: PlanForm): void {
    const product = this.editing();
    const body = { ...plan, code: plan.code.toUpperCase(), name: plan.name.trim() };
    const request = product
      ? this.productService.updateProduct(product.id, body)
      : this.productService.createProduct(body);
    this.saving.run(request, {
      next: () => {
        this.toast.success(this.i18n.t(product ? 'products.updated' : 'products.created'));
        this.form.set(null);
        this.loadProducts();
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('products.save_failed')),
    });
  }

  protected async withdraw({ id, name }: Product): Promise<void> {
    const question = this.i18n.t('products.confirm_withdraw', { name });
    if (!(await this.confirm.ask(question, this.i18n.t('products.withdraw')))) return;
    this.changing.run(this.productService.deleteProduct(id), {
      next: () => {
        this.toast.success(this.i18n.t('products.withdrawn', { name }));
        this.loadProducts();
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('products.withdraw_failed')),
    });
  }
}
