import { Inject, Injectable } from "@nestjs/common";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { DrizzleAsyncProvider } from "src/services/db/drizzle/drizzle.provider";
import { RedisService } from "src/services/redis.service";
import * as schema from "src/services/db/drizzle/schema/schema";
import { BaseCacheStrategy } from "./base/base-cache.strategy";

/**
 * Write-Through Strategy
 * 
 * Flow:
 * 1. Write to both cache and database simultaneously
 * 2. Ensures data consistency
 * 
 * Features:
 * - Immediate consistency
 * - Data always in sync
 * - Best for critical updates
 */
@Injectable()
export class WriteThroughStrategy extends BaseCacheStrategy {
    constructor(
        protected readonly redisService: RedisService,
        @Inject(DrizzleAsyncProvider) private db: NodePgDatabase<typeof schema>,
    ) {
        super(redisService, WriteThroughStrategy.name);
    }

    async get<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl: number = this.defaultTTL,
    ): Promise<T> {
        const cached = await this.checkCache<T>(key);
        if (cached !== null) {
            return cached;
        }
        // If not in cache, fetch and cache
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

    async set<T>(key: string, value: T, ttl: number = this.defaultTTL): Promise<void> {
        const startTime = Date.now();
        try {
            // Write-through: write to both cache and database
            await Promise.all([
                this.storeInCache(key, value, ttl),
                this.writeToDatabase(key, value),
            ]);
            const duration = Date.now() - startTime;
            this.logger.debug(`Write-through completed for ${key} (${duration}ms)`);
        } catch (error) {
            this.logger.error(`Write-through failed for ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    private async writeToDatabase<T>(key: string, value: T): Promise<void> {
        const [entity, id] = key.split(":");

        if (!entity || !id) {
            throw new Error(`Invalid key format. Expected format: 'entity:id', got: ${key}`);
        }

        const entityId = parseInt(id, 10);
        if (isNaN(entityId)) {
            throw new Error(`Invalid ID in key: ${key}. ID must be a number.`);
        }

        switch (entity) {
            case "product": {
                const product = value as typeof schema.products.$inferInsert;
                await this.db
                    .update(schema.products)
                    .set({
                        ...product,
                        updatedAt: new Date(),
                    })
                    .where(eq(schema.products.id, entityId));
                this.logger.debug(`Updated product ${entityId} in database`);
                break;
            }

            case "category": {
                const category = value as typeof schema.categories.$inferInsert;
                await this.db
                    .update(schema.categories)
                    .set({
                        ...category,
                        updatedAt: new Date(),
                    })
                    .where(eq(schema.categories.id, entityId));
                this.logger.debug(`Updated category ${entityId} in database`);
                break;
            }

            case "inventory": {
                const inv = value as typeof schema.inventory.$inferInsert;
                await this.db
                    .update(schema.inventory)
                    .set({
                        ...inv,
                        updatedAt: new Date(),
                    })
                    .where(eq(schema.inventory.id, entityId));
                this.logger.debug(`Updated inventory ${entityId} in database`);
                break;
            }

            case "user": {
                const user = value as typeof schema.users.$inferInsert;
                await this.db
                    .update(schema.users)
                    .set({
                        ...user,
                        updatedAt: new Date(),
                    })
                    .where(eq(schema.users.id, entityId));
                this.logger.debug(`Updated user ${entityId} in database`);
                break;
            }

            case "setting": {
                const setting = value as typeof schema.settings.$inferInsert;
                await this.db
                    .update(schema.settings)
                    .set({
                        ...setting,
                        updatedAt: new Date(),
                    })
                    .where(eq(schema.settings.id, entityId));
                this.logger.debug(`Updated setting ${entityId} in database`);
                break;
            }

            case "config": {
                const config = value as typeof schema.config.$inferInsert;
                await this.db
                    .update(schema.config)
                    .set({
                        ...config,
                        updatedAt: new Date(),
                    })
                    .where(eq(schema.config.id, entityId));
                this.logger.debug(`Updated config ${entityId} in database`);
                break;
            }

            default:
                throw new Error(
                    `Unknown entity type: ${entity}. Supported types: product, category, inventory, user, setting, config`,
                );
        }
    }
}
