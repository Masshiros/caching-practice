import { Injectable } from '@nestjs/common';
import { SingleFlightService } from '../single-flight/single-flight.service';
import { BaseCacheStrategy } from './base/base-cache.strategy';
import { RedisService } from 'src/services/redis.service';


/**
 * Cache-Aside Strategy
 * 
 * Flow:
 * 1. Check cache
 * 2. If miss, use single-flight to fetch from DB
 * 3. Store in cache
 * 4. Return result
 * 
 * Features:
 * - Single-flight protection (prevents thundering herd)
 * - Distributed locking (for multi-instance deployments)
 * - Graceful degradation on cache failures
 */
@Injectable()
export class CacheAsideStrategy extends BaseCacheStrategy {
    private readonly lockTTL = 10; // seconds
    private readonly maxLockRetries = 20;

    constructor(
        protected readonly redisService: RedisService,
        private readonly singleFlightService: SingleFlightService,
    ) {
        super(redisService, CacheAsideStrategy.name);
    }

    /**
     * Get value from cache or fetch and cache it
     * Uses single-flight pattern to prevent duplicate fetches
     */
    async get<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl: number = this.defaultTTL,
    ): Promise<T> {
        // Step 1: Try cache first
        const cached = await this.checkCache<T>(key);
        if (cached !== null) {
            this.logger.debug(`Cache HIT for key: ${key}`);
            return cached;
        }

        this.logger.debug(`Cache MISS for key: ${key}`);

        // Step 2: Use single-flight to fetch and cache
        return await this.singleFlightService.execute(
            `cache-aside:${key}`,
            async () => {
                // Double-check cache (another request might have cached it)
                const doubleCheck = await this.checkCache<T>(key);
                if (doubleCheck !== null) {
                    this.logger.debug(`Cache HIT after single-flight wait: ${key}`);
                    return doubleCheck;
                }

                // Use distributed lock for multi-instance safety
                return await this.fetchWithLock(key, fetchFn, ttl);
            },
            {
                timeout: 30000,
                maxRetries: 3,
            },
        );
    }

    /**
     * Fetch data with distributed lock protection
     */
    private async fetchWithLock<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl: number,
    ): Promise<T> {
        const lockKey = `${key}:lock`;

        // Try to acquire lock
        const locked = await this.acquireLock(lockKey);

        if (locked) {
            try {
                // Triple-check cache after acquiring lock
                const tripleCheck = await this.checkCache<T>(key);
                if (tripleCheck !== null) {
                    this.logger.debug(`Cache HIT after lock acquisition: ${key}`);
                    return tripleCheck;
                }

                // Fetch and cache
                this.logger.debug(`Fetching data for key: ${key}`);
                const data = await fetchFn();
                await this.storeInCache(key, data, ttl);

                return data;
            } finally {
                await this.releaseLock(lockKey);
            }
        } else {
            // Lock not acquired, wait and retry
            return await this.waitForCache(key, fetchFn, ttl);
        }
    }

    /**
     * Wait for another process to cache the data
     */
    private async waitForCache<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl: number,
        retryCount: number = 0,
    ): Promise<T> {
        if (retryCount >= this.maxLockRetries) {
            this.logger.warn(`Max lock retries reached for key ${key}, fetching directly`);
            const data = await fetchFn();
            await this.storeInCache(key, data, ttl);
            return data;
        }

        this.logger.debug(`Waiting for cache (retry ${retryCount + 1}/${this.maxLockRetries}): ${key}`);

        await this.sleep(50 + Math.random() * 50); // 50-100ms with jitter

        // Check if cached
        const cached = await this.checkCache<T>(key);
        if (cached !== null) {
            return cached;
        }

        // Retry
        return this.waitForCache(key, fetchFn, ttl, retryCount + 1);
    }

    /**
     * Get list from cache or fetch and cache it
     */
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
     * Acquire distributed lock
     */
    private async acquireLock(lockKey: string): Promise<boolean> {
        try {
            const client = this.redisService.getClient();
            const result = await client.set(lockKey, '1', 'EX', this.lockTTL, 'NX');
            return result === 'OK';
        } catch (error) {
            this.logger.error(`Error acquiring lock for key ${lockKey}:`, error);
            return false;
        }
    }

    /**
     * Release distributed lock
     */
    private async releaseLock(lockKey: string): Promise<void> {
        try {
            await this.redisService.delete(lockKey);
        } catch (error) {
            this.logger.error(`Error releasing lock for key ${lockKey}:`, error);
        }
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}