import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ko from '@/i18n/dictionaries/ko.json';
import vi from '@/i18n/dictionaries/vi.json';
import { StatusBoard, StatusOutage } from './status-board';

const viTexts = { ...vi.status, duration: vi.duration };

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
        lang="vi"
        t={viTexts}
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
        lang="vi"
        t={viTexts}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('Một số dịch vụ đang suy giảm');
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText('Suy giảm')).toBeTruthy();
  });

  it('renders labels, durations and the time in the chosen language', () => {
    render(
      <StatusBoard
        status={{
          ...base,
          overallStatus: 'MAJOR_OUTAGE',
          services: [{ name: 'Redis', category: 'CACHE', status: 'DOWN', latencyMs: 0 }],
          servicesCount: 1,
        }}
        lang="ko"
        t={{ ...ko.status, duration: ko.duration }}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe(ko.status.overall.MAJOR_OUTAGE);
    expect(screen.getByText(ko.status.component.DOWN)).toBeTruthy();
    expect(screen.getByText('1일 1시간')).toBeTruthy();
    expect(screen.getByText(/오후 3:00:00/)).toBeTruthy();
  });

  it('names the services it knows in the chosen language, others as the API does', () => {
    render(
      <StatusBoard
        status={{
          ...base,
          overallStatus: 'ALL_SYSTEMS_OPERATIONAL',
          services: [
            {
              name: 'Redis (rate limit, cache, sessions)',
              category: 'CACHE',
              status: 'OPERATIONAL',
              latencyMs: 1,
            },
            { name: 'New service', category: 'GATEWAY', status: 'OPERATIONAL', latencyMs: 1 },
          ],
        }}
        lang="ko"
        t={{ ...ko.status, duration: ko.duration }}
      />,
    );
    expect(screen.getByText('Redis (요청 한도, 캐시, 세션)')).toBeTruthy();
    expect(screen.getByText('New service')).toBeTruthy();
  });
});

describe('StatusOutage', () => {
  it('calls an API that does not answer a major outage and says when it was checked', () => {
    render(
      <StatusOutage
        message={vi.errors.unreachable}
        checkedAt="2026-12-16T08:00:00.000Z"
        lang="vi"
        t={viTexts}
      />,
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Đang có sự cố lớn');
    expect(alert.textContent).toContain('Không kết nối được tới API');
    expect(screen.getByText(/15:00:00/)).toBeTruthy();
  });
});
