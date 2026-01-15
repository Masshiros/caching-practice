import { Inject, Injectable } from "@nestjs/common";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { DrizzleAsyncProvider } from "src/services/db/drizzle/drizzle.provider";
import { RedisService } from "src/services/redis.service";
import * as schema from "src/services/db/drizzle/schema/schema";
import { BaseCacheStrategy } from "./base/base-cache.strategy";

/**
 * Read-Through Strategy
 * 
 * Flow:
 * 1. Check cache
 * 2. If miss, cache automatically loads from DB
 * 3. Application only interacts with cache
 * 
 * Features:
 * - Automatic cache population
 * - Simplified application logic
 * - Cache handles DB access
 */
@Injectable()
export class ReadThroughStrategy extends BaseCacheStrategy {
    constructor(
        protected readonly redisService: RedisService,
        @Inject(DrizzleAsyncProvider) private db: NodePgDatabase<typeof schema>,
    ) {
        super(redisService, ReadThroughStrategy.name);
    }

    async get<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl: number = this.defaultTTL,
    ): Promise<T> {
        const startTime = Date.now();
        const cached = await this.checkCache<T>(key);

        if (cached !== null) {
            const duration = Date.now() - startTime;
            this.logger.debug(`Cache HIT: ${key} (${duration}ms)`);
            return cached;
        }

        this.logger.debug(`Cache MISS: ${key}`);
        // Cache automatically loads from database
        const data = await this.loadFromDatabase<T>(key);

        if (!data) {
            throw new Error(`Entity not found for key: ${key}`);
        }

        await this.storeInCache(key, data, ttl);
        const duration = Date.now() - startTime;
        this.logger.debug(`Loaded and cached ${key} (${duration}ms)`);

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

    private async loadFromDatabase<T>(key: string): Promise<T | null> {
        const [entity, id] = key.split(":");

        if (!id) {
            throw new Error(`Invalid key format. Expected format: 'entity:id', got: ${key}`);
        }

        const entityId = parseInt(id, 10);
        if (isNaN(entityId)) {
            throw new Error(`Invalid ID in key: ${key}. ID must be a number.`);
        }

        switch (entity) {
            case "product": {
                const result = await this.db
                    .select()
                    .from(schema.products)
                    .where(eq(schema.products.id, entityId))
                    .limit(1);
                return (result[0] || null) as T | null;
            }

            case "category": {
                const result = await this.db
                    .select()
                    .from(schema.categories)
                    .where(eq(schema.categories.id, entityId))
                    .limit(1);
                return (result[0] || null) as T | null;
            }

            case "inventory": {
                const result = await this.db
                    .select()
                    .from(schema.inventory)
                    .where(eq(schema.inventory.id, entityId))
                    .limit(1);
                return (result[0] || null) as T | null;
            }

            case "user": {
                const result = await this.db
                    .select()
                    .from(schema.users)
                    .where(eq(schema.users.id, entityId))
                    .limit(1);
                return (result[0] || null) as T | null;
            }

            case "setting": {
                const result = await this.db
                    .select()
                    .from(schema.settings)
                    .where(eq(schema.settings.id, entityId))
                    .limit(1);
                return (result[0] || null) as T | null;
            }

            case "config": {
                const result = await this.db
                    .select()
                    .from(schema.config)
                    .where(eq(schema.config.id, entityId))
                    .limit(1);
                return (result[0] || null) as T | null;
            }

            default:
                throw new Error(
                    `Unknown entity type: ${entity}. Supported types: product, category, inventory, user, setting, config`,
                );
        }
    }
}
