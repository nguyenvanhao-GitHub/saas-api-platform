import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/**
 * Prisma Client running on the Rust-free "client" engine with the `pg` driver
 * adapter: no native query-engine binary to download or ship in the image,
 * and the connection pool is a plain node-postgres pool we control.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
        max: Number(config.get<string>('DATABASE_POOL_SIZE', '10')),
      }),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
