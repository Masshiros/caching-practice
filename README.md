# Caching Practice Project

A comprehensive NestJS application demonstrating various caching strategies and patterns for building high-performance, scalable applications.

## Purpose

This project serves as a practical implementation and learning resource for different caching strategies commonly used in production systems. It demonstrates how to implement, compare, and choose the right caching pattern for different use cases.

### Key Objectives

- **Learn caching patterns**: Understand when and how to use different caching strategies
- **Performance optimization**: Reduce database load and improve response times
- **Scalability**: Handle high-traffic scenarios with efficient caching
- **Best practices**: Implement production-ready caching solutions with proper error handling and monitoring

## Technical Stack

### Core Framework
- **[NestJS](https://nestjs.com/)** (v11.0.1) - Progressive Node.js framework for building efficient server-side applications
- **[TypeScript](https://www.typescriptlang.org/)** (v5.7.3) - Type-safe JavaScript

### Caching Layer
- **[Redis](https://redis.io/)** - In-memory data structure store
- **[ioredis](https://github.com/redis/ioredis)** (v5.9.1) - Robust Redis client for Node.js

### Database
- **[PostgreSQL](https://www.postgresql.org/)** - Relational database
- **[Drizzle ORM](https://orm.drizzle.team/)** (v0.45.1) - TypeScript ORM with type safety
- **[pg](https://node-postgres.com/)** (v8.13.1) - PostgreSQL client for Node.js

### Configuration & Environment
- **[@nestjs/config](https://docs.nestjs.com/techniques/configuration)** (v3.2.3) - Configuration management

### Development Tools
- **[Drizzle Kit](https://orm.drizzle.team/kit-docs/overview)** (v0.31.8) - Database migrations and schema management
- **[Jest](https://jestjs.io/)** (v30.0.0) - Testing framework
- **[ESLint](https://eslint.org/)** (v9.18.0) - Code linting
- **[Prettier](https://prettier.io/)** (v3.4.2) - Code formatting

## Caching Strategies Implemented

### 1. **Cache-Aside (Lazy Loading)**
- **Use Case**: General purpose, read-heavy workloads
- **Flow**: Application checks cache first, fetches from DB on miss, then caches
- **Features**: 
  - Single-flight pattern (prevents thundering herd)
  - Distributed locking for multi-instance deployments
  - Graceful degradation on cache failures

### 2. **Read-Through**
- **Use Case**: Cache-aware applications, automatic cache population
- **Flow**: Cache automatically loads from DB on miss
- **Features**: Simplified application logic, cache handles DB access

### 3. **Write-Through**
- **Use Case**: Data consistency critical, write-heavy workloads
- **Flow**: Writes to both cache and database simultaneously
- **Features**: Immediate consistency, data always in sync

### 4. **Write-Behind (Write-Back)**
- **Use Case**: High write throughput, eventual consistency acceptable
- **Flow**: Writes to cache immediately, queues DB writes, batches periodically
- **Features**: Fast writes, batched database operations, high throughput

### 5. **Refresh-Ahead**
- **Use Case**: Predictable access patterns, reduce cache misses
- **Flow**: Proactively refreshes cache before expiration for popular items
- **Features**: Popularity tracking, background refresh, reduces cache misses

## Project Structure

```
src/
├── controllers/
│   └── cache.controller.ts          # API endpoints for testing strategies
├── services/
│   ├── cache/
│   │   ├── providers/
│   │   │   └── strategy-factory.service.ts  # Factory for strategy selection
│   │   ├── single-flight/
│   │   │   └── single-flight.service.ts     # Prevents duplicate requests
│   │   └── strategies/
│   │       ├── base/
│   │       │   ├── base-cache.strategy.ts   # Base class with common functionality
│   │       │   └── cache-strategy.interface.ts
│   │       ├── cache-aside.strategy.ts
│   │       ├── read-through.strategy.ts
│   │       ├── write-through.strategy.ts
│   │       ├── write-behind.strategy.ts
│   │       └── refresh-ahead.strategy.ts
│   ├── db/
│   │   ├── db.module.ts
│   │   └── drizzle/
│   │       ├── drizzle.provider.ts
│   │       ├── drizzle.config.ts
│   │       └── schema/
│   │           └── schema.ts                # Database schema definitions
│   └── redis.service.ts             # Redis client wrapper
├── app.module.ts
└── main.ts
```

## Database Schema

The project includes a sample e-commerce schema:

- **Users** - User accounts
- **Categories** - Product categories
- **Products** - Product catalog
- **Inventory** - Stock management
- **Settings** - Application settings (key-value)
- **Config** - Configuration data (JSON)

## Prerequisites

- Node.js (v18 or higher)
- Docker and Docker Compose (for Redis and PostgreSQL)
- npm or yarn

## Setup

### 1. Install Dependencies

```bash
npm install --legacy-peer-deps
```

> **Note**: The `--legacy-peer-deps` flag is required due to `@nestjs/config` peer dependency compatibility with NestJS v11.

### 2. Start Services with Docker Compose

```bash
docker-compose up -d
```

This will start:
- **Redis** on port `6379`
- **PostgreSQL** on port `5432`

### 3. Environment Configuration

Create a `.env` file in the root directory:

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres

# Redis (optional, defaults are set in redis.service.ts)
REDIS_HOST=localhost
REDIS_PORT=6379

# Application
PORT=3000
```

### 4. Run Database Migrations

```bash
npx drizzle-kit generate
npx drizzle-kit migrate
```

### 5. Start the Application

```bash
# Development mode
npm run start:dev

# Production mode
npm run start:prod
```

## API Endpoints

### Strategy Comparison
- `GET /cache/strategies` - Get comparison of all strategies

### Cache-Aside Pattern
- `GET /cache/aside/product/:id` - Get product using cache-aside

### Read-Through Pattern
- `GET /cache/read-through/product/:id` - Get product using read-through
- `GET /cache/read-through/category/:id` - Get category using read-through
- `GET /cache/read-through/user/:id` - Get user using read-through

### Write-Through Pattern
- `PUT /cache/write-through/product/:id` - Update product using write-through
- `PUT /cache/write-through/user/:id` - Update user using write-through

### Write-Behind Pattern
- `PUT /cache/write-behind/inventory/:id` - Update inventory using write-behind
- `POST /cache/write-behind/analytics` - Log analytics using write-behind
- `POST /cache/write-behind/flush` - Force flush write-behind queue

### Refresh-Ahead Pattern
- `GET /cache/refresh-ahead/product/:id` - Get product using refresh-ahead
- `GET /cache/refresh-ahead/trending` - Get trending products using refresh-ahead

## Usage Examples

### Using Strategy Factory

```typescript
import { StrategyFactoryService } from './services/cache/providers/strategy-factory.service';
import { CacheStrategyType } from './services/cache/strategies/base/cache-strategy.interface';

constructor(private readonly strategyFactory: StrategyFactoryService) {}

async getProduct(id: string) {
  const strategy = this.strategyFactory.getStrategy(CacheStrategyType.CACHE_ASIDE);
  return await strategy.get(
    `product:${id}`,
    async () => {
      // Fetch from database
      return await this.db.select().from(products).where(eq(products.id, id));
    },
    3600 // TTL in seconds
  );
}
```

### Direct Strategy Usage

```typescript
import { CacheAsideStrategy } from './services/cache/strategies/cache-aside.strategy';

constructor(private readonly cacheAside: CacheAsideStrategy) {}

async getData(key: string) {
  return await this.cacheAside.get(
    key,
    async () => fetchFromDatabase(),
    3600
  );
}
```

## Features

### Single-Flight Pattern
Prevents duplicate concurrent requests for the same resource, reducing database load during cache misses.

### Distributed Locking
Ensures only one instance fetches data when cache is empty in multi-instance deployments.

### Graceful Degradation
Continues to work even if cache is unavailable, falling back to database queries.

### Popularity Tracking
Refresh-ahead strategy tracks access patterns to proactively refresh popular items.

### Batch Operations
Write-behind strategy batches database writes for improved performance.

## Development

### Running Tests

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

### Code Quality

```bash
# Linting
npm run lint

# Formatting
npm run format
```

## When to Use Each Strategy

| Strategy | Best For | Consistency | Performance |
|----------|----------|-------------|-------------|
| **Cache-Aside** | General purpose, read-heavy | Eventual | High read performance |
| **Read-Through** | Simplified app logic | Eventual | Good for reads |
| **Write-Through** | Critical data, financial | Immediate | Slower writes |
| **Write-Behind** | High write volume, analytics | Eventual | Fast writes |
| **Refresh-Ahead** | Predictable patterns, popular items | Eventual | Best user experience |

## License

UNLICENSED - Private project

## Resources

- [NestJS Documentation](https://docs.nestjs.com)
- [Redis Documentation](https://redis.io/docs/)
- [Drizzle ORM Documentation](https://orm.drizzle.team/)
- [Caching Patterns Guide](https://aws.amazon.com/caching/caching-patterns/)
