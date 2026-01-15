import { Injectable } from '@nestjs/common';
import { CacheStrategyType, ICacheStrategy } from '../strategies/base/cache-strategy.interface';
import { CacheAsideStrategy } from '../strategies/cache-aside.strategy';
import { ReadThroughStrategy } from '../strategies/read-through.strategy';
import { WriteThroughStrategy } from '../strategies/write-through.strategy';
import { WriteBehindStrategy } from '../strategies/write-behind.strategy';
import { RefreshAheadStrategy } from '../strategies/refresh-ahead.strategy';

/**
 * Strategy Factory Service
 * Creates and manages cache strategy instances
 */
@Injectable()
export class StrategyFactoryService {
    constructor(
        private readonly cacheAsideStrategy: CacheAsideStrategy,
        private readonly readThroughStrategy: ReadThroughStrategy,
        private readonly writeThroughStrategy: WriteThroughStrategy,
        private readonly writeBehindStrategy: WriteBehindStrategy,
        private readonly refreshAheadStrategy: RefreshAheadStrategy,
    ) { }

    /**
     * Get strategy by type
     */
    getStrategy(type: CacheStrategyType): ICacheStrategy {
        switch (type) {
            case CacheStrategyType.CACHE_ASIDE:
                return this.cacheAsideStrategy;
            case CacheStrategyType.READ_THROUGH:
                return this.readThroughStrategy;
            case CacheStrategyType.WRITE_THROUGH:
                return this.writeThroughStrategy;
            case CacheStrategyType.WRITE_BEHIND:
                return this.writeBehindStrategy;
            case CacheStrategyType.REFRESH_AHEAD:
                return this.refreshAheadStrategy;
            default:
                // Default to cache-aside
                return this.cacheAsideStrategy;
        }
    }
}
