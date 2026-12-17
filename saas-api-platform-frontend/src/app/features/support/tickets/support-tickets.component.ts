import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { RealtimeSocketService } from '../../../core/services/realtime-socket.service';
import { SupportTicket, SupportTicketService } from '../../../core/services/support-ticket.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-support-tickets',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">
            Support Tickets &amp; SLA Desk
          </h1>
          <p class="text-sm text-slate-400 mt-1">
            Clean Architecture ITSM workflow with automatic priority SLA deadlines &amp; realtime
            Socket.IO updates
          </p>
        </div>
        <select
          [(ngModel)]="statusFilter"
          (change)="loadTickets()"
          class="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-xl px-3 py-2"
        >
          <option value="ALL">All Statuses</option>
          <option *ngFor="let s of statuses" [value]="s">{{ s }}</option>
        </select>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div
          *ngFor="let s of statuses"
          class="bg-slate-900/80 border border-slate-800 rounded-xl p-4"
        >
          <div class="text-[11px] font-semibold text-slate-400">{{ s }}</div>
          <div class="text-2xl font-bold text-white mt-1">{{ summary()[s] || 0 }}</div>
        </div>
      </div>

      <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
        <h2 class="text-sm font-bold text-white mb-4">Create Support Ticket</h2>
        <form (ngSubmit)="createTicket()" class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            [(ngModel)]="form.title"
            name="title"
            required
            placeholder="Issue title (e.g. Increase rate limit)"
            class="md:col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <select
            [(ngModel)]="form.priority"
            name="priority"
            class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            <option value="URGENT">URGENT (SLA 15m / 2h)</option>
            <option value="HIGH">HIGH (SLA 1h / 4h)</option>
            <option value="MEDIUM">MEDIUM (SLA 4h / 12h)</option>
            <option value="LOW">LOW (SLA 8h / 24h)</option>
          </select>
          <input
            [(ngModel)]="form.category"
            name="category"
            placeholder="Category (API_GATEWAY, BILLING...)"
            class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <input
            [(ngModel)]="form.description"
            name="description"
            required
            placeholder="Describe technical details..."
            class="md:col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <div class="md:col-span-3 flex justify-end">
            <button
              type="submit"
              class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
            >
              + Submit Support Ticket
            </button>
          </div>
        </form>
      </div>

      <div class="space-y-3">
        <div
          *ngFor="let t of tickets()"
          class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3"
        >
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-mono text-xs text-brand-400 font-bold">{{ t.code }}</span>
                <span class="text-sm font-bold text-white">{{ t.title }}</span>
                <span
                  class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                  [ngClass]="
                    t.slaBreached
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  "
                >
                  {{ t.slaBreached ? 'SLA BREACHED' : 'SLA ON TRACK' }}
                </span>
                <span
                  class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-amber-300"
                >
                  {{ t.priority }}
                </span>
              </div>
              <p class="text-xs text-slate-400 mt-1">{{ t.description }}</p>
              <div class="text-[11px] text-slate-500 mt-1">
                Category: {{ t.category }} • Resolution Due:
                {{ t.slaResolutionDueAt | date: 'short' }}
              </div>
            </div>
            <select
              [ngModel]="t.status"
              (ngModelChange)="transition(t.id, $event)"
              class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200"
            >
              <option *ngFor="let s of statuses" [value]="s">{{ s }}</option>
            </select>
          </div>

          <div *ngIf="t.comments?.length" class="border-t border-slate-800 pt-2 space-y-1.5">
            <div
              *ngFor="let c of t.comments"
              class="text-xs text-slate-300 bg-slate-950/70 rounded-lg px-3 py-2"
            >
              <span class="font-semibold text-brand-400">{{ c.authorEmail }}</span>: {{ c.body }}
            </div>
          </div>

          <div class="flex gap-2 pt-1">
            <input
              [(ngModel)]="commentDrafts[t.id]"
              placeholder="Add reply comment..."
              class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
            />
            <button
              (click)="postComment(t.id)"
              class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Send
            </button>
          </div>
        </div>

        <div *ngIf="tickets().length === 0" class="text-center text-xs text-slate-500 py-8">
          No support tickets found. Create your first SLA-tracked ticket above.
        </div>
      </div>
    </div>
  `,
})
export class SupportTicketsComponent implements OnInit, OnDestroy {
  private service = inject(SupportTicketService);
  private realtime = inject(RealtimeSocketService);
  private toast = inject(ToastService);

  statuses = ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'];
  statusFilter = 'ALL';
  tickets = signal<SupportTicket[]>([]);
  summary = signal<Record<string, number>>({});
  commentDrafts: Record<string, string> = {};
  form = {
    title: '',
    description: '',
    category: 'API_GATEWAY',
    priority: 'HIGH',
  };

  private sub?: Subscription;

  ngOnInit() {
    this.loadTickets();
    this.realtime.connect();
    this.sub = this.realtime.notification$.subscribe(() => this.loadTickets());
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  loadTickets() {
    this.service.list(this.statusFilter).subscribe({
      next: (res) => {
        if (res.data) {
          this.tickets.set(res.data.content || []);
          this.summary.set(res.data.summary || {});
        }
      },
    });
  }

  createTicket() {
    if (!this.form.title.trim() || !this.form.description.trim()) return;
    this.service.create(this.form).subscribe({
      next: (res) => {
        this.toast.success(res.message || 'Ticket created');
        this.form = { title: '', description: '', category: 'API_GATEWAY', priority: 'HIGH' };
        this.loadTickets();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to create ticket'),
    });
  }

  transition(id: string, nextStatus: string) {
    this.service.transition(id, nextStatus).subscribe({
      next: (res) => {
        this.toast.success(res.message || 'Status updated');
        this.loadTickets();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Invalid workflow transition');
        this.loadTickets();
      },
    });
  }

  postComment(id: string) {
    const body = (this.commentDrafts[id] || '').trim();
    if (!body) return;
    this.service.addComment(id, body).subscribe({
      next: () => {
        this.commentDrafts[id] = '';
        this.loadTickets();
      },
    });
  }
}
