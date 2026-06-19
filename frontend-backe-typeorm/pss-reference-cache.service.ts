import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { PssReferenceCache, PssRefType } from '../entities/pss-reference-cache.entity';

/**
 * EMS-028C
 * Fetches and caches service definitions, intake schemas, working-day calendars,
 * and compliance thresholds from the PSS Reference API.
 *
 * Refresh intervals:
 *   SERVICE_CATALOGUE + INTAKE_SCHEMA  → every 60 minutes
 *   WORKING_CALENDAR + COMPLIANCE_THRESHOLDS → every 24 hours
 *
 * If PSS is unreachable, stale cache is served and a flag is set so the
 * UI can display an "outdated reference data" banner.
 */
@Injectable()
export class PssReferenceCacheService implements OnModuleInit {
  private readonly logger = new Logger(PssReferenceCacheService.name);
  private readonly baseUrl: string;

  constructor(
    @InjectRepository(PssReferenceCache)
    private readonly cacheRepo: Repository<PssReferenceCache>,
    private readonly httpService: HttpService,
    private readonly cfg: ConfigService,
  ) {
    this.baseUrl = this.cfg.getOrThrow<string>('PSS_REFERENCE_API_URL');
  }

  async onModuleInit() {
    // Warm the cache on startup
    await this.refreshAll();
  }

  /** Run every 60 minutes — catalogue + schemas */
  @Cron(CronExpression.EVERY_HOUR)
  async refreshFrequent() {
    await this.fetchAndStore(PssRefType.SERVICE_CATALOGUE, 60);
    await this.fetchAndStore(PssRefType.INTAKE_SCHEMA, 60);
  }

  /** Run every 24 hours — calendars + thresholds */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async refreshDaily() {
    await this.fetchAndStore(PssRefType.WORKING_CALENDAR, 60 * 24);
    await this.fetchAndStore(PssRefType.COMPLIANCE_THRESHOLDS, 60 * 24);
  }

  private async refreshAll() {
    await this.fetchAndStore(PssRefType.SERVICE_CATALOGUE, 60);
    await this.fetchAndStore(PssRefType.INTAKE_SCHEMA, 60);
    await this.fetchAndStore(PssRefType.WORKING_CALENDAR, 60 * 24);
    await this.fetchAndStore(PssRefType.COMPLIANCE_THRESHOLDS, 60 * 24);
  }

  private async fetchAndStore(refType: PssRefType, refreshMinutes: number) {
    const url = `${this.baseUrl}/${refType.toLowerCase().replace('_', '-')}`;
    const refreshAfter = new Date(Date.now() + refreshMinutes * 60 * 1000);

    try {
      const { data } = await this.httpService.axiosRef.get(url, { timeout: 8_000 });

      // data is expected to be an array of { key, payload } or a single object
      const entries: Array<{ key: string; payload: Record<string, unknown> }> =
        Array.isArray(data) ? data : [{ key: 'global', payload: data }];

      for (const entry of entries) {
        await this.cacheRepo.upsert(
          {
            refType,
            refKey: entry.key,
            payload: entry.payload,
            fetchedAt: new Date(),
            refreshAfter,
            isPssReachable: true,
          },
          ['refType', 'refKey'],
        );
      }

      this.logger.log(`PSS cache refreshed: ${refType} (${entries.length} entries)`);
    } catch (err: any) {
      this.logger.warn(`PSS unreachable for ${refType}: ${err.message}. Serving stale cache.`);

      // Mark existing cache entries as stale but keep serving them
      await this.cacheRepo
        .createQueryBuilder()
        .update()
        .set({ isPssReachable: false })
        .where('"refType" = :refType', { refType })
        .execute();
    }
  }

  /** Returns cached payload; null if not yet populated */
  async get(refType: PssRefType, refKey = 'global'): Promise<Record<string, unknown> | null> {
    const entry = await this.cacheRepo.findOne({ where: { refType, refKey } });
    return entry?.payload ?? null;
  }

  /** True when at least one refType is marked unreachable — drives UI banner */
  async isPssUnreachable(): Promise<boolean> {
    const stale = await this.cacheRepo.count({ where: { isPssReachable: false } });
    return stale > 0;
  }
}
