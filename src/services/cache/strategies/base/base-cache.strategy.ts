import { Logger } from "@nestjs/common";
import { ICacheStrategy } from "./cache-strategy.interface";
import { RedisService } from "src/services/redis.service";

export abstract class BaseCacheStrategy implements ICacheStrategy {
    protected readonly logger: Logger;
    protected readonly defaultTTL = 300;
    constructor(
        protected readonly redisService: RedisService,
        loggerContext: string,
    ) {
        this.logger = new Logger(loggerContext);
    }
    abstract get<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl?: number,
    ): Promise<T>;
    abstract getList<T>(
        prefix: string,
        queryParams: Record<string, any>,
        fetchFn: () => Promise<any>,

        ttl?: number,
    ): Promise<any>;

    async set<T>(key: string, value: T, ttl?: number): Promise<void> {
        try {
            await this.redisService.set(key, JSON.stringify(value), ttl || this.defaultTTL)
            this.logger.debug(`Set cache for key ${key}`);
        } catch (error) {
            this.logger.error(`Error setting cache for key ${key}:`, error);
            throw error
        }
    }
    async invalidate(key: string): Promise<void> {
        try {
            await this.redisService.delete(key)
            this.logger.debug(`Invalidated cache key: ${key}`);

        } catch (error) {
            this.logger.error(`Error invalidating key ${key}:`, error);
        }
    }
    async invalidatePattern(pattern: string): Promise<void> {
        try {
            await this.redisService.delPattern(pattern);
            this.logger.debug(`Invalidated cache pattern: ${pattern}`);
        } catch (error) {
            this.logger.error(`Error invalidating pattern ${pattern}:`, error);
        }
    }

    async invalidateListCache(prefix: string): Promise<void> {
        try {
            await this.redisService.delPattern(`${prefix}*`);
            await this.redisService.delete(prefix);
            this.logger.debug(`Invalidated list cache for prefix: ${prefix}`);
        } catch (error) {
            this.logger.error(`Error invalidating list cache for prefix ${prefix}:`, error);
        }
    }
    generateListCacheKey(prefix: string, queryParams: Record<string, any>): string {
        const filteredParams = Object.entries(queryParams).filter(
            ([_, value]) => value !== undefined && value !== null
        );
        filteredParams.sort(([a], [b]) => a.localeCompare(b));
        const keyParts = filteredParams.map(([key, value]) => {
            const normalizedValue = Array.isArray(value) ? value[0] : value;
            return `${key}:${normalizedValue}`;
        });
        const keySuffix = keyParts.length > 0 ? `:${keyParts.join('|')}` : '';
        return `${prefix}${keySuffix}`;
    }
    protected async checkCache<T>(key: string): Promise<T | null> {
        try {
            const cached = await this.redisService.get(key);
            if (cached === null) {
                return null;
            }
            return JSON.parse(cached) as T;
        } catch (error) {
            this.logger.error(`Error checking cache for key ${key}:`, error);
            return null;
        }
    }
    protected async storeInCache<T>(
        key: string,
        value: T,
        ttl: number,
    ): Promise<void> {
        try {
            await this.redisService.set(key, JSON.stringify(value), ttl);
        } catch (error) {
            this.logger.error(`Error storing in cache for key ${key}:`, error);

        }
    }
}