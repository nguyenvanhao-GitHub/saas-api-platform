import { Invoice } from '../../core/models';

const COLOURS: Record<Invoice['status'], string> = {
  PAID: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  PENDING: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  FAILED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  CANCELLED: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
};

export const invoiceBadge = (status: Invoice['status']): string =>
  `px-2.5 py-1 rounded-full font-semibold border whitespace-nowrap ${COLOURS[status]}`;
