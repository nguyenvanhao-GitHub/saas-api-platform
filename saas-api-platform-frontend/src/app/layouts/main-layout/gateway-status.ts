import { GatewayStatus } from '../../core/services/status.service';

/** How the header badge and the dot in the menu show the state of the gateway. */
export const STATUS_BADGES: Record<GatewayStatus, { key: string; tone: string; dot: string }> = {
  ALL_SYSTEMS_OPERATIONAL: {
    key: 'status.operational',
    tone: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-400',
  },
  DEGRADED_PERFORMANCE: {
    key: 'status.degraded',
    tone: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    dot: 'bg-amber-400',
  },
  MAJOR_OUTAGE: {
    key: 'status.outage',
    tone: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    dot: 'bg-rose-500',
  },
  UNREACHABLE: {
    key: 'status.unreachable',
    tone: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    dot: 'bg-rose-500',
  },
  UNKNOWN: {
    key: 'status.unknown',
    tone: 'bg-slate-800 text-slate-400 border-slate-700',
    dot: 'bg-slate-500',
  },
};
