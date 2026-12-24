import { PrismaPg } from '@prisma/adapter-pg';

/**
 * The only way this project opens a Prisma connection. The adapter sends dates as UTC
 * without saying so, and reads them back the same way, so the session must be in UTC.
 * On a server set to another time zone (a PostgreSQL installed on Windows takes that of
 * the computer) every stored time would be hours off for SQL that groups by hour or day.
 */
export function pgAdapter(connectionString: string, max?: number): PrismaPg {
  return new PrismaPg({ connectionString, max, options: '-c timezone=UTC' });
}
