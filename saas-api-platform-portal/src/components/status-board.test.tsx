import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBoard } from './status-board';

const base = {
  uptimeSeconds: 90_061,
  overallUptime: '25h 1m since last restart',
  avgLatencyMs: 4,
  servicesCount: 2,
  lastUpdated: '2026-12-16T08:00:00.000Z',
};

describe('StatusBoard', () => {
  it('reports a healthy platform', () => {
    render(
      <StatusBoard
        status={{
          ...base,
          overallStatus: 'ALL_SYSTEMS_OPERATIONAL',
          services: [
            { name: 'PostgreSQL', category: 'DATABASE', status: 'OPERATIONAL', latencyMs: 3 },
            { name: 'Redis', category: 'CACHE', status: 'OPERATIONAL', latencyMs: 1 },
          ],
        }}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('Mọi dịch vụ hoạt động bình thường');
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(screen.getByText('1 ngày 1 giờ')).toBeTruthy();
    // 08:00 UTC is 15:00 in Vietnam.
    expect(screen.getByText(/15:00:00/)).toBeTruthy();
  });

  it('counts only operational services and names the degraded one', () => {
    render(
      <StatusBoard
        status={{
          ...base,
          overallStatus: 'DEGRADED_PERFORMANCE',
          services: [
            { name: 'PostgreSQL', category: 'DATABASE', status: 'OPERATIONAL', latencyMs: 3 },
            { name: 'MongoDB', category: 'TELEMETRY', status: 'DEGRADED', latencyMs: 0 },
          ],
        }}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('Một số dịch vụ đang suy giảm');
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText('Suy giảm')).toBeTruthy();
  });
});
