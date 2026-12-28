import { GatewayStatus } from '../../core/services/status.service';

/** How the header badge and the dot in the user menu show the state of the gateway. */
export const STATUS_BADGES: Record<GatewayStatus, { key: string; tone: string; dot: string }> = {
  ALL_SYSTEMS_OPERATIONAL: {
    key: 'status.operational',
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  DEGRADED_PERFORMANCE: {
    key: 'status.degraded',
    tone: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  MAJOR_OUTAGE: {
    key: 'status.outage',
    tone: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
  },
  UNREACHABLE: {
    key: 'status.unreachable',
    tone: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
  },
  UNKNOWN: {
    key: 'status.unknown',
    tone: 'bg-soft text-muted border-edge',
    dot: 'bg-faint',
  },
};
