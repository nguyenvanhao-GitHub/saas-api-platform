import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService, AuthUser } from './services/auth.service';
import { SocketService } from './services/socket.service';
import { TicketItem, TicketsService } from './services/tickets.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="shell">
      <header class="topbar">
        <div>
          <h1>SaaS API Platform</h1>
          <span class="subtitle">Node.js • NestJS 10 • Angular 18 • MongoDB • Redis • Socket.IO</span>
        </div>
        <div *ngIf="user" class="user-bar">
          <span class="badge">{{ user.role }}</span>
          <span>{{ user.fullName }}</span>
          <button class="btn-outline" (click)="logout()">Logout</button>
        </div>
      </header>

      <div *ngIf="liveNotice" class="toast">{{ liveNotice }}</div>

      <section *ngIf="!user" class="card auth-card">
        <h2>{{ authMode === 'login' ? 'Sign In' : 'Create Account' }}</h2>
        <form (ngSubmit)="submitAuth()">
          <div *ngIf="authMode === 'register'" class="field">
            <label>Full Name</label>
            <input [(ngModel)]="authForm.fullName" name="fullName" required />
          </div>
          <div class="field">
            <label>Email</label>
            <input [(ngModel)]="authForm.email" name="email" type="email" required />
          </div>
          <div class="field">
            <label>Password</label>
            <input [(ngModel)]="authForm.password" name="password" type="password" required />
          </div>
          <div *ngIf="authMode === 'register'" class="field">
            <label>Role (Demo)</label>
            <select [(ngModel)]="authForm.role" name="role">
              <option value="ADMIN">ADMIN</option>
              <option value="USER">USER</option>
            </select>
          </div>
          <p *ngIf="errorMessage" class="error">{{ errorMessage }}</p>
          <button class="btn-primary" type="submit">
            {{ authMode === 'login' ? 'Login' : 'Register' }}
          </button>
        </form>
        <button class="link-btn" (click)="toggleAuthMode()">
          {{ authMode === 'login' ? 'Need an account? Register' : 'Have an account? Login' }}
        </button>
      </section>

      <main *ngIf="user" class="grid">
        <section class="stats-row">
          <div class="stat-card" *ngFor="let s of statusList">
            <div class="stat-label">{{ s }}</div>
            <div class="stat-value">{{ stats[s] || 0 }}</div>
          </div>
        </section>

        <section class="card">
          <h3>Create Ticket</h3>
          <form class="ticket-form" (ngSubmit)="createTicket()">
            <input [(ngModel)]="newTicket.title" name="title" placeholder="Ticket title" required />
            <input [(ngModel)]="newTicket.category" name="category" placeholder="Category (e.g. NETWORK)" />
            <select [(ngModel)]="newTicket.priority" name="priority">
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </select>
            <textarea [(ngModel)]="newTicket.description" name="description" placeholder="Describe the issue..." required></textarea>
            <button class="btn-primary" type="submit">Submit Ticket</button>
          </form>
        </section>

        <section class="card">
          <div class="list-header">
            <h3>Tickets <small *ngIf="isCached" class="cache-tag">Redis Cache HIT</small></h3>
            <select [(ngModel)]="selectedStatus" (change)="loadTickets()">
              <option value="ALL">All Statuses</option>
              <option *ngFor="let s of statusList" [value]="s">{{ s }}</option>
            </select>
          </div>

          <div *ngFor="let t of tickets" class="ticket-row">
            <div>
              <strong>{{ t.code }} — {{ t.title }}</strong>
              <p class="desc">{{ t.description }}</p>
              <small>{{ t.category }} • Priority: {{ t.priority }} • By {{ t.createdBy }}</small>
            </div>
            <div class="actions">
              <select [ngModel]="t.status" (ngModelChange)="changeStatus(t._id, $event)">
                <option *ngFor="let s of statusList" [value]="s">{{ s }}</option>
              </select>
              <button *ngIf="user.role === 'ADMIN'" class="btn-danger" (click)="deleteTicket(t._id)">
                Delete
              </button>
            </div>
          </div>
          <p *ngIf="tickets.length === 0" class="empty">No tickets yet.</p>
        </section>
      </main>
    </div>
  `,
  styles: [`
    .shell { max-width: 1024px; margin: 0 auto; padding: 24px; }
    .topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
    .topbar h1 { margin: 0; font-size: 24px; }
    .subtitle { font-size: 13px; color: #64748b; }
    .user-bar { display: flex; gap: 10px; align-items: center; }
    .badge { background: #dbeafe; color: #1d4ed8; padding: 3px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .toast { background: #0f766e; color: #fff; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; }
    .card { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); margin-bottom: 16px; }
    .auth-card { max-width: 420px; margin: 40px auto; }
    .field { display: flex; flex-direction: column; margin-bottom: 12px; }
    .field label { font-size: 13px; margin-bottom: 4px; color: #334155; }
    input, select, textarea { padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    .stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 16px; }
    .stat-card { background: #fff; padding: 16px; border-radius: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
    .stat-label { font-size: 12px; color: #64748b; }
    .stat-value { font-size: 24px; font-weight: 700; margin-top: 4px; }
    .ticket-form { display: grid; gap: 10px; }
    .list-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .cache-tag { background: #dcfce7; color: #166534; padding: 2px 8px; border-radius: 999px; font-size: 11px; margin-left: 8px; }
    .ticket-row { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid #e2e8f0; }
    .desc { margin: 4px 0; color: #475569; font-size: 14px; }
    .actions { display: flex; gap: 8px; align-items: center; }
    .btn-primary { background: #2563eb; color: #fff; border: none; padding: 9px 14px; border-radius: 8px; cursor: pointer; font-weight: 600; }
    .btn-outline { background: transparent; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 8px; cursor: pointer; }
    .btn-danger { background: #dc2626; color: #fff; border: none; padding: 6px 10px; border-radius: 8px; cursor: pointer; }
    .link-btn { background: none; border: none; color: #2563eb; cursor: pointer; margin-top: 12px; padding: 0; }
    .error { color: #dc2626; font-size: 13px; }
    .empty { color: #64748b; text-align: center; }
  `],
})
export class AppComponent implements OnInit, OnDestroy {
  user: AuthUser | null = null;
  authMode: 'login' | 'register' = 'login';
  authForm = {
    fullName: '',
    email: '',
    password: '',
    role: 'ADMIN' as 'ADMIN' | 'USER',
  };
  errorMessage = '';

  statusList = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
  selectedStatus = 'ALL';
  tickets: TicketItem[] = [];
  stats: Record<string, number> = {};
  isCached = false;
  liveNotice = '';

  newTicket = {
    title: '',
    description: '',
    priority: 'MEDIUM',
    category: 'GENERAL',
  };

  private readonly subs = new Subscription();

  constructor(
    private readonly auth: AuthService,
    private readonly ticketsService: TicketsService,
    private readonly socket: SocketService,
  ) {}

  ngOnInit() {
    this.subs.add(
      this.auth.user$.subscribe((user) => {
        this.user = user;
        if (user) {
          this.socket.connect();
          this.loadTickets();
          this.loadStats();
        } else {
          this.socket.disconnect();
        }
      }),
    );

    this.subs.add(
      this.socket.ticketCreated$.subscribe((ticket) => {
        this.notify(`Realtime: New ticket ${ticket.code} created`);
        this.loadTickets();
        this.loadStats();
      }),
    );

    this.subs.add(
      this.socket.ticketUpdated$.subscribe((ticket) => {
        this.notify(`Realtime: ${ticket.code} moved to ${ticket.status}`);
        this.loadTickets();
        this.loadStats();
      }),
    );

    this.subs.add(
      this.socket.ticketDeleted$.subscribe(() => {
        this.notify('Realtime: A ticket was deleted');
        this.loadTickets();
        this.loadStats();
      }),
    );
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }

  toggleAuthMode() {
    this.authMode = this.authMode === 'login' ? 'register' : 'login';
    this.errorMessage = '';
  }

  submitAuth() {
    this.errorMessage = '';
    const req$ =
      this.authMode === 'login'
        ? this.auth.login({
            email: this.authForm.email,
            password: this.authForm.password,
          })
        : this.auth.register(this.authForm);

    req$.subscribe({
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Authentication failed';
      },
    });
  }

  logout() {
    this.auth.logout();
  }

  loadTickets() {
    this.ticketsService.list(this.selectedStatus).subscribe((res) => {
      this.tickets = res.items;
      this.isCached = res.cached;
    });
  }

  loadStats() {
    this.ticketsService.stats().subscribe((res) => {
      this.stats = res.summary;
    });
  }

  createTicket() {
    this.ticketsService.create(this.newTicket).subscribe(() => {
      this.newTicket = {
        title: '',
        description: '',
        priority: 'MEDIUM',
        category: 'GENERAL',
      };
    });
  }

  changeStatus(id: string, status: string) {
    this.ticketsService.updateStatus(id, status).subscribe();
  }

  deleteTicket(id: string) {
    this.ticketsService.remove(id).subscribe();
  }

  private notify(msg: string) {
    this.liveNotice = msg;
    setTimeout(() => {
      if (this.liveNotice === msg) this.liveNotice = '';
    }, 4000);
  }
}
