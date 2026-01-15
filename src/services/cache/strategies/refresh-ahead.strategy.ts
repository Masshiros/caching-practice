import { Injectable } from '@nestjs/common';
import { RedisService } from 'src/services/redis.service';
import { BaseCacheStrategy } from './base/base-cache.strategy';

/**
 * Refresh-Ahead Strategy
 * 
 * Flow:
 * 1. Track access patterns
 * 2. Proactively refresh cache before expiration
 * 3. Only for popular items
 * 
 * Features:
 * - Reduces cache misses
 * - Better user experience
 * - Popularity tracking
 */
@Injectable()
export class RefreshAheadStrategy extends BaseCacheStrategy {
  private accessLog: Map<string, number[]> = new Map();

  constructor(protected readonly redisService: RedisService) {
    super(redisService, RefreshAheadStrategy.name);
  }

  /**
   * Refresh-Ahead Pattern
   * Proactively refresh cache before expiration
   */
  async get<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttl: number = this.defaultTTL,
  ): Promise<T> {
    // Track access
    this.logAccess(key);

    // Check cache
    const cached = await this.checkCache<T>(key);

    if (cached !== null) {
      // Check if we should refresh proactively
      const timeLeft = await this.redisService.getTtl(key);

      if (this.shouldRefreshAhead(key, timeLeft, ttl)) {
        this.logger.debug(`Proactively refreshing ${key} in background`);
        // Refresh in background (don't await)
        this.refreshInBackground(key, fetchFn, ttl);
      }

      return cached;
    }

    // Cache miss - fetch and cache
    const data = await fetchFn();
    await this.storeInCache(key, data, ttl);
    return data;
  }

  async getList<T>(
    prefix: string,
    queryParams: Record<string, any>,
    fetchFn: () => Promise<T>,
    ttl: number = this.defaultTTL,
  ): Promise<T> {
    const cacheKey = this.generateListCacheKey(prefix, queryParams);
    return this.get<T>(cacheKey, fetchFn, ttl);
  }

  /**
   * Determine if cache should be refreshed proactively
   */
  private shouldRefreshAhead(
    key: string,
    timeLeft: number,
    ttl: number,
  ): boolean {
    // Refresh when 20% of TTL remaining
    const threshold = ttl * 0.2;

    // Only refresh if frequently accessed
    const isPopular = this.isPopular(key);

    return timeLeft < threshold && timeLeft > 0 && isPopular;
  }

  /**
   * Check if key is popular (frequently accessed)
   */
  private isPopular(key: string): boolean {
    const accesses = this.accessLog.get(key) || [];

    // Count accesses in last minute
    const recentAccesses = accesses.filter(
      (time) => Date.now() - time < 60000,
    );

    // Popular if accessed 10+ times in last minute
    return recentAccesses.length >= 10;
  }

  /**
   * Log key access for popularity tracking
   */
  private logAccess(key: string): void {
    const accesses = this.accessLog.get(key) || [];
    accesses.push(Date.now());

    // Keep only last hour of accesses
    const oneHourAgo = Date.now() - 3600000;
    const recent = accesses.filter((time) => time > oneHourAgo);

    this.accessLog.set(key, recent);
  }

  /**
   * Refresh cache in background
   */
  private async refreshInBackground<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttl: number,
  ): Promise<void> {
    try {
      const data = await fetchFn();
      await this.storeInCache(key, data, ttl);
      this.logger.debug(`Background refresh completed for ${key}`);
    } catch (error) {
      this.logger.error(
        `Background refresh failed for ${key}: ${error.message}`,
        error.stack,
      );
      // Don't throw - graceful degradation
    }
  }
}
