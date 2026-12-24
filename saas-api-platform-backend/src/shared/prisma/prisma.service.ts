import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { pgAdapter } from './pg-adapter';

/**
 * Prisma Client running on the Rust-free "client" engine with the `pg` driver
 * adapter: no native query-engine binary to download or ship in the image,
 * and the connection pool is a plain node-postgres pool we control.
 * SharedModule disconnects it at the end of a shutdown.
 */
@Injectable()
export class PrismaService extends PrismaClient {
  constructor(config: ConfigService) {
    super({
      adapter: pgAdapter(
        config.getOrThrow<string>('DATABASE_URL'),
        Number(config.get<string>('DATABASE_POOL_SIZE', '10')),
      ),
    });
  }
}
