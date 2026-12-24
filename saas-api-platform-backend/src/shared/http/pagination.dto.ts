import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { Optional } from './validation';

/** Shared query parameters for list endpoints. `page` is zero-based. */
export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 1_000_000 })
  @Optional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  page: number = 0;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 100 })
  @Optional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  size: number = 10;

  get skip(): number {
    return this.page * this.size;
  }
}
