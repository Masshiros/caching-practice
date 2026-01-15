import { Controller, Get, Post, Put, Param, Body } from '@nestjs/common';
import { CacheAsideStrategy } from '../services/cache/strategies/cache-aside.strategy';
import { ReadThroughStrategy } from '../services/cache/strategies/read-through.strategy';
import { WriteThroughStrategy } from '../services/cache/strategies/write-through.strategy';
import { WriteBehindStrategy } from '../services/cache/strategies/write-behind.strategy';
import { RefreshAheadStrategy } from '../services/cache/strategies/refresh-ahead.strategy';
import { Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DrizzleAsyncProvider } from '../services/db/drizzle/drizzle.provider';
import * as schema from '../services/db/drizzle/schema/schema';
import { eq } from 'drizzle-orm';

@Controller('cache')
export class CacheController {
  constructor(
    private readonly cacheAside: CacheAsideStrategy,
    private readonly readThrough: ReadThroughStrategy,
    private readonly writeThrough: WriteThroughStrategy,
    private readonly writeBehind: WriteBehindStrategy,
    private readonly refreshAhead: RefreshAheadStrategy,
    @Inject(DrizzleAsyncProvider) private db: NodePgDatabase<typeof schema>,
  ) { }

  /**
   * CACHE-ASIDE PATTERN
   * Use Case: General purpose caching, read-heavy workloads
   * - Application manages cache directly
   * - Cache miss: fetch from DB, then cache
   * - Best for: Frequently read data that doesn't change often
   */
  @Get('aside/product/:id')
  async getProductCacheAside(@Param('id') id: string) {
    const key = `product:${id}`;

    return await this.cacheAside.get(
      key,
      async () => {
        // Simulate database fetch
        const result = await this.db
          .select()
          .from(schema.products)
          .where(eq(schema.products.id, parseInt(id)))
          .limit(1);

        if (!result[0]) {
          throw new Error(`Product ${id} not found`);
        }

        return result[0];
      },
      3600, // TTL: 1 hour
    );
  }

  /**
   * READ-THROUGH PATTERN
   * Use Case: Cache-aware applications, automatic cache population
   * - Cache automatically loads from DB on miss
   * - Application only interacts with cache
   * - Best for: When you want cache to handle DB access automatically
   */
  @Get('read-through/product/:id')
  async getProductReadThrough(@Param('id') id: string) {
    const key = `product:${id}`;
    return await this.readThrough.get(key, 3600);
  }

  @Get('read-through/category/:id')
  async getCategoryReadThrough(@Param('id') id: string) {
    const key = `category:${id}`;
    return await this.readThrough.get(key, 3600);
  }

  @Get('read-through/user/:id')
  async getUserReadThrough(@Param('id') id: string) {
    const key = `user:${id}`;
    return await this.readThrough.get(key, 3600);
  }

  /**
   * WRITE-THROUGH PATTERN
   * Use Case: Data consistency critical, write-heavy workloads
   * - Writes to both cache and DB simultaneously
   * - Ensures data consistency
   * - Best for: When data must be immediately consistent (e.g., financial data)
   */
  @Put('write-through/product/:id')
  async updateProductWriteThrough(
    @Param('id') id: string,
    @Body() updateData: Partial<typeof schema.products.$inferInsert>,
  ) {
    const key = `product:${id}`;

    // Get existing product
    const existing = await this.db
      .select()
      .from(schema.products)
      .where(eq(schema.products.id, parseInt(id)))
      .limit(1);

    if (!existing[0]) {
      throw new Error(`Product ${id} not found`);
    }

    const updated = { ...existing[0], ...updateData };

    // Write-through: writes to both cache and DB
    return await this.writeThrough.set(key, updated, 3600);
  }

  @Put('write-through/user/:id')
  async updateUserWriteThrough(
    @Param('id') id: string,
    @Body() updateData: Partial<typeof schema.users.$inferInsert>,
  ) {
    const key = `user:${id}`;

    const existing = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, parseInt(id)))
      .limit(1);

    if (!existing[0]) {
      throw new Error(`User ${id} not found`);
    }

    const updated = { ...existing[0], ...updateData };

    return await this.writeThrough.set(key, updated, 3600);
  }

  /**
   * WRITE-BEHIND PATTERN
   * Use Case: High write throughput, eventual consistency acceptable
   * - Writes to cache immediately, queues DB writes
   * - Batches DB writes for performance
   * - Best for: High-frequency writes where slight delay is acceptable (e.g., analytics, logging)
   */
  @Put('write-behind/inventory/:id')
  async updateInventoryWriteBehind(
    @Param('id') id: string,
    @Body() updateData: Partial<typeof schema.inventory.$inferInsert>,
  ) {
    const key = `inventory:${id}`;

    const existing = await this.db
      .select()
      .from(schema.inventory)
      .where(eq(schema.inventory.id, parseInt(id)))
      .limit(1);

    if (!existing[0]) {
      throw new Error(`Inventory ${id} not found`);
    }

    const updated = { ...existing[0], ...updateData };

    // Write-behind: writes to cache immediately, queues DB write
    return await this.writeBehind.set(key, updated, 3600);
  }

  @Post('write-behind/analytics')
  async logAnalyticsWriteBehind(@Body() analyticsData: any) {
    const key = `analytics:${Date.now()}`;

    // Write-behind perfect for high-frequency analytics data
    return await this.writeBehind.set(key, analyticsData, 7200);
  }

  /**
   * REFRESH-AHEAD PATTERN
   * Use Case: Predictable access patterns, reduce cache misses
   * - Proactively refreshes cache before expiration
   * - Tracks popularity and access patterns
   * - Best for: Frequently accessed data with predictable patterns (e.g., popular products, trending items)
   */
  @Get('refresh-ahead/product/:id')
  async getProductRefreshAhead(@Param('id') id: string) {
    const key = `product:${id}`;

    return await this.refreshAhead.get(
      key,
      async () => {
        const result = await this.db
          .select()
          .from(schema.products)
          .where(eq(schema.products.id, parseInt(id)))
          .limit(1);

        if (!result[0]) {
          throw new Error(`Product ${id} not found`);
        }

        return result[0];
      },
      3600,
    );
  }

  @Get('refresh-ahead/trending')
  async getTrendingProductsRefreshAhead() {
    const key = 'trending:products';

    return await this.refreshAhead.get(
      key,
      async () => {
        // Simulate fetching trending products
        const result = await this.db
          .select()
          .from(schema.products)
          .limit(10);

        return result;
      },
      1800, // 30 minutes
    );
  }

  /**
   * Strategy comparison endpoint
   */
  @Get('strategies')
  getStrategies() {
    return {
      strategies: [
        {
          name: 'Cache-Aside',
          pattern: 'cache-aside',
          useCase: 'General purpose, read-heavy workloads',
          pros: ['Simple', 'Flexible', 'Good for read-heavy'],
          cons: ['Cache miss penalty', 'Application manages cache'],
          bestFor: ['Product catalogs', 'User profiles', 'General data'],
        },
        {
          name: 'Read-Through',
          pattern: 'read-through',
          useCase: 'Cache-aware applications, automatic population',
          pros: ['Automatic cache population', 'Simplified app logic'],
          cons: ['Cache must know DB structure', 'Less flexible'],
          bestFor: ['Consistent data access', 'When cache handles DB'],
        },
        {
          name: 'Write-Through',
          pattern: 'write-through',
          useCase: 'Data consistency critical, write-heavy',
          pros: ['Immediate consistency', 'Data always in sync'],
          cons: ['Slower writes', 'Higher latency'],
          bestFor: ['Financial data', 'Critical updates', 'Real-time data'],
        },
        {
          name: 'Write-Behind',
          pattern: 'write-behind',
          useCase: 'High write throughput, eventual consistency OK',
          pros: ['Fast writes', 'Batched DB operations', 'High throughput'],
          cons: ['Eventual consistency', 'Risk of data loss on crash'],
          bestFor: ['Analytics', 'Logging', 'High-frequency updates'],
        },
        {
          name: 'Refresh-Ahead',
          pattern: 'refresh-ahead',
          useCase: 'Predictable access patterns, reduce misses',
          pros: ['Reduces cache misses', 'Better user experience'],
          cons: ['Requires popularity tracking', 'Extra complexity'],
          bestFor: ['Popular products', 'Trending items', 'Predictable patterns'],
        },
      ],
    };
  }

  /**
   * Force flush write-behind queue (for testing)
   */
  @Post('write-behind/flush')
  async forceFlush() {
    await this.writeBehind.forceFlush();
    return { message: 'Write-behind queue flushed successfully' };
  }
}
