import { Logger } from '@nestjs/common';
import { BackgroundTasks } from './background-tasks.service';

describe('BackgroundTasks', () => {
  it('waits for running work, also when that work starts more', async () => {
    const tasks = new BackgroundTasks();
    const done: string[] = [];
    const work = async (name: string, ms: number, next?: () => void) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      done.push(name);
      next?.();
    };
    tasks.run(
      'first failed',
      work('first', 5, () => tasks.run('second failed', work('second', 5))),
    );
    await tasks.drain();
    expect(done).toEqual(['first', 'second']);
    await expect(tasks.drain()).resolves.toBeUndefined();
  });

  it('logs a failure instead of leaving it unheard', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const tasks = new BackgroundTasks();
    tasks.run('Trace not stored', Promise.reject(new Error('Connection is closed.')));
    await tasks.drain();
    expect(error).toHaveBeenCalledWith('Trace not stored: Connection is closed.');
    error.mockRestore();
  });
});
