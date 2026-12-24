import { Invoice } from '../../core/models';

const COLOURS: Record<Invoice['status'], string> = {
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-soft text-muted border-line',
};

export const invoiceBadge = (status: Invoice['status']): string =>
  `px-2.5 py-1 rounded-full font-semibold border whitespace-nowrap ${COLOURS[status]}`;
