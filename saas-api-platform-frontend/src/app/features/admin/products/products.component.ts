import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductService } from '../../../core/services/product.service';
import { ToastService } from '../../../core/services/toast.service';
import { Product, UpsertProductDto } from '../../../core/models';
import { TranslationService } from '../../../core/services/translation.service';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [CardTableDirective, CommonModule, DialogComponent, FormsModule, LoadStateComponent],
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

        <button
          (click)="showModal.set(true)"
          class="shrink-0 whitespace-nowrap px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all"
        >
          {{ i18n.t('products.create_btn') }}
        </button>
      </div>

      <!-- Add Product Modal -->
      @if (showModal()) {
        <app-dialog
          [heading]="i18n.t('products.modal_title')"
          (closed)="showModal.set(false)"
          [busy]="saving.busy()"
        >
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label
                for="product-newCode"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('products.field_code') }}</label
              >
              <input
                id="product-newCode"
                [(ngModel)]="newCode"
                placeholder="ULTRA_SCALE"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono uppercase outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label
                for="product-newName"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('products.field_name') }}</label
              >
              <input
                id="product-newName"
                [(ngModel)]="newName"
                placeholder="Ultra Scale Pro"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>
          </div>
          <div>
            <label
              for="product-newDesc"
              class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
              >{{ i18n.t('products.field_desc') }}</label
            >
            <input
              id="product-newDesc"
              [(ngModel)]="newDesc"
              [placeholder]="i18n.t('products.desc_placeholder')"
              class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
            />
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label
                for="product-newPrice"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('products.field_price') }}</label
              >
              <input
                id="product-newPrice"
                type="number"
                [(ngModel)]="newPrice"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label
                for="product-newType"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('products.field_type') }}</label
              >
              <select
                id="product-newType"
                [(ngModel)]="newType"
                class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              >
                <option value="FIXED">{{ i18n.t('plan.FIXED') }}</option>
                <option value="METERED">{{ i18n.t('plan.METERED') }}</option>
                <option value="TIERED">{{ i18n.t('plan.TIERED') }}</option>
              </select>
            </div>
            <div>
              <label
                for="product-newRate"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('products.field_rate') }}</label
              >
              <input
                id="product-newRate"
                type="number"
                [(ngModel)]="newRate"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>
          </div>
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              (click)="showModal.set(false)"
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all"
            >
              {{ i18n.t('btn.cancel') }}
            </button>
            <button
              (click)="createProduct()"
              [disabled]="saving.busy()"
              class="disabled:opacity-50 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
            >
              {{ i18n.t('products.save_btn') }}
            </button>
          </div>
        </app-dialog>
      }

      <!-- Products Table -->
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
                    <td class="py-4 px-6 font-bold text-white">
                      {{ p.basePrice | currency: 'USD' }}
                    </td>
                    <td class="py-4 px-6">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20"
                      >
                        {{ i18n.t('plan.' + p.planType) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-slate-300">
                      {{ i18n.t('products.req_per_min', { n: p.rateLimitPerMinute }) }}
                    </td>
                    <td class="py-4 px-6 text-right">
                      <button
                        (click)="deleteProduct(p.id)"
                        [disabled]="changing.busy()"
                        [attr.aria-label]="i18n.t('btn.delete')"
                        class="disabled:opacity-50 p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-all"
                        [title]="i18n.t('btn.delete')"
                      >
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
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
  private productService = inject(ProductService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  public products = signal<Product[]>([]);
  public showModal = signal(false);
  protected readonly productsLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  public newCode = '';
  public newName = '';
  public newDesc = '';
  public newPrice = 29;
  public newType: UpsertProductDto['planType'] = 'FIXED';
  public newRate = 120;

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.productsLoad.run(this.productService.getAllProducts(), (res) =>
      this.products.set(res.data),
    );
  }

  createProduct(): void {
    if (!this.newCode || !this.newName) {
      this.toast.warning(this.i18n.t('products.required'));
      return;
    }
    const product = {
      code: this.newCode.toUpperCase(),
      name: this.newName,
      description: this.newDesc,
      basePrice: this.newPrice,
      planType: this.newType,
      rateLimitPerMinute: this.newRate,
    };
    this.saving.run(this.productService.createProduct(product), {
      next: () => {
        this.toast.success(this.i18n.t('products.created'));
        this.showModal.set(false);
        this.newCode = '';
        this.newName = '';
        this.newDesc = '';
        this.loadProducts();
      },
      error: (err) => this.toast.error(err.error?.detail || this.i18n.t('products.create_failed')),
    });
  }

  async deleteProduct(id: string): Promise<void> {
    const question = this.i18n.t('products.confirm_delete');
    if (!(await this.confirm.ask(question, this.i18n.t('btn.delete')))) return;
    this.changing.run(this.productService.deleteProduct(id), {
      next: () => {
        this.toast.success(this.i18n.t('products.deleted'));
        this.loadProducts();
      },
      error: (err) => this.toast.error(err.error?.detail || this.i18n.t('products.delete_failed')),
    });
  }
}
