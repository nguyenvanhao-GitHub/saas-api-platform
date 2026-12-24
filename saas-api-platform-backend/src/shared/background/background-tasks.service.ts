import { Injectable, Logger } from '@nestjs/common';

/**
 * Work that outlives the request that started it, such as storing its trace.
 * Nobody awaits it, so a failure is logged here: an unheard rejection would end the
 * whole process. The shutdown waits for it, or calls just served would not be billed.
 */
@Injectable()
export class BackgroundTasks {
  private readonly logger = new Logger(BackgroundTasks.name);
  private readonly running = new Set<Promise<void>>();

  run(failure: string, work: Promise<unknown>): void {
    const task: Promise<void> = work.then(
      () => undefined,
      (error: Error) => this.logger.error(`${failure}: ${error?.message}`),
    );
    this.running.add(task);
    void task.finally(() => this.running.delete(task));
  }

  /** Resolves once nothing is running, including work started in the meantime. */
  async drain(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running);
  }
}
