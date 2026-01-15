import { Module } from '@nestjs/common';
import { CacheAsideStrategy } from './cache-aside.strategy';
import { ReadThroughStrategy } from './read-through.strategy';
import { WriteThroughStrategy } from './write-through.strategy';
import { WriteBehindStrategy } from './write-behind.strategy';
import { RefreshAheadStrategy } from './refresh-ahead.strategy';
import { RedisService } from '../../redis.service';
import { DbModule } from '../../db/db.module';
import { SingleFlightService } from '../single-flight/single-flight.service';
import { StrategyFactoryService } from '../providers/strategy-factory.service';

@Module({
    imports: [DbModule],
    providers: [
        RedisService,
        SingleFlightService,
        CacheAsideStrategy,
        ReadThroughStrategy,
        WriteThroughStrategy,
        WriteBehindStrategy,
        RefreshAheadStrategy,
        StrategyFactoryService,
    ],
    exports: [
        RedisService,
        SingleFlightService,
        CacheAsideStrategy,
        ReadThroughStrategy,
        WriteThroughStrategy,
        WriteBehindStrategy,
        RefreshAheadStrategy,
        StrategyFactoryService,
    ],
})
export class StrategiesModule { }
