import { Inject, Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { DrizzleAsyncProvider } from "src/services/db/drizzle/drizzle.provider";
import { RedisService } from "src/services/redis.service";
import * as schema from "src/services/db/drizzle/schema/schema";
import { BaseCacheStrategy } from "./base/base-cache.strategy";

/**
 * Write-Behind Strategy
 * 
 * Flow:
 * 1. Write to cache immediately
 * 2. Queue database writes
 * 3. Batch flush to database periodically
 * 
 * Features:
 * - Fast writes
 * - Batched database operations
 * - High throughput
 * - Eventual consistency
 */
@Injectable()
export class WriteBehindStrategy extends BaseCacheStrategy implements OnModuleInit, OnModuleDestroy {
    private writeQueue: Map<string, any> = new Map();
    private flushInterval: NodeJS.Timeout | null = null;
    private readonly FLUSH_INTERVAL_MS = 5000; // Flush every 5 seconds

    constructor(
        protected readonly redisService: RedisService,
        @Inject(DrizzleAsyncProvider) private db: NodePgDatabase<typeof schema>,
    ) {
        super(redisService, WriteBehindStrategy.name);
    }

    onModuleInit() {
        // Start periodic flush
        this.flushInterval = setInterval(() => {
            this.flushQueue().catch((error) => {
                this.logger.error("Periodic flush failed", error);
            });
        }, this.FLUSH_INTERVAL_MS);
        this.logger.log(`Write-behind strategy initialized with ${this.FLUSH_INTERVAL_MS}ms flush interval`);
    }

    onModuleDestroy() {
        // Clear interval and force flush on shutdown
        if (this.flushInterval) {
            clearInterval(this.flushInterval);
            this.flushInterval = null;
        }
        // Force flush remaining writes
        this.forceFlush().catch((error) => {
            this.logger.error("Force flush on shutdown failed", error);
        });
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

        // Write-behind: write to cache immediately, queue for database
        await this.storeInCache(key, value, ttl);

        // Add to write queue (will be flushed periodically)
        this.writeQueue.set(key, value);

        const duration = Date.now() - startTime;
        this.logger.debug(`Write-behind queued ${key} (${duration}ms)`);
    }

    /**
     * Flush write queue to database
     */
    private async flushQueue(): Promise<void> {
        if (this.writeQueue.size === 0) {
            return;
        }

        const entries = Array.from(this.writeQueue.entries());

        this.logger.debug(`Flushing ${entries.length} writes to database`);

        try {
            // Batch write to database
            await this.batchWrite(entries);

            // Clear queue
            this.writeQueue.clear();

            this.logger.debug("Flush completed successfully");
        } catch (error) {
            this.logger.error(`Flush failed: ${error.message}`, error.stack);
            // Keep data in queue for retry
        }
    }

    /**
     * Force flush (useful for shutdown)
     */
    async forceFlush(): Promise<void> {
        await this.flushQueue();
    }

    /**
     * Batch write entries to database
     */
    private async batchWrite(entries: Array<[string, any]>): Promise<void> {
        // Group writes by entity type for better batching
        const writesByEntity = new Map<string, Array<[string, any]>>();

        for (const [key, value] of entries) {
            const [entity] = key.split(":");
            if (!writesByEntity.has(entity)) {
                writesByEntity.set(entity, []);
            }
            writesByEntity.get(entity)!.push([key, value]);
        }

        // Execute writes for each entity type
        for (const [entity, entityWrites] of writesByEntity.entries()) {
            await Promise.all(
                entityWrites.map(([key, value]) => this.writeToDatabase(key, value)),
            );
        }
    }

    /**
     * Write a single entry to database
     */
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
                break;
            }

            default:
                throw new Error(
                    `Unknown entity type: ${entity}. Supported types: product, category, inventory, user, setting, config`,
                );
        }
    }
}
