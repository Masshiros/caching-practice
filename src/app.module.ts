import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './services/db/db.module';
import { StrategiesModule } from './services/cache/strategies/strategies.module';
import { CacheController } from './controllers/cache.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DbModule,
    StrategiesModule,
  ],
  controllers: [AppController, CacheController],
  providers: [AppService],
})
export class AppModule { }
