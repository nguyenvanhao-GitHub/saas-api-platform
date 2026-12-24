import { Logger } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { UsageReconciler } from './usage-reconciler.service';

function setup(update = jest.fn().mockResolvedValue([])) {
  const prisma = { usageEvent: { updateManyAndReturn: update } };
  return { reconciler: new UsageReconciler(prisma as unknown as PrismaService), update };
}

describe('UsageReconciler', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it('settles only events that stayed open for 15 minutes, and never as delivered', async () => {
    const { reconciler, update } = setup();
    await expect(reconciler.run(new Date('2026-12-01T00:20:00Z'))).resolves.toBe(0);
    expect(update).toHaveBeenCalledWith({
      where: { state: 'PENDING', occurredAt: { lt: new Date('2026-12-01T00:05:00Z') } },
      data: { state: 'ABORTED' },
      select: { requestId: true },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs the requests it closed, so they can be reviewed', async () => {
    const { reconciler } = setup(
      jest.fn().mockResolvedValue([{ requestId: 'req-1' }, { requestId: 'req-2' }]),
    );
    await expect(reconciler.run()).resolves.toBe(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('2 call(s): req-1, req-2'));
  });

  it('survives a database failure and tries again on the next tick', async () => {
    const { reconciler } = setup(jest.fn().mockRejectedValue(new Error('db down')));
    await expect(reconciler.scheduled()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('db down'));
  });
});
