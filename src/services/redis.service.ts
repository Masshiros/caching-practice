import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(RedisService.name);
    private client: Redis;

    constructor() {
        this.client = new Redis({
            host: process.env.REDIS_HOST || 'localhost',
            port: parseInt(process.env.REDIS_PORT || '6379', 10),
            retryStrategy: (times) => {
                const delay = Math.min(times * 50, 2000);
                return delay;
            },
            maxRetriesPerRequest: 3,
        });

        this.client.on('connect', () => {
            this.logger.log('Redis client connected');
        });

        this.client.on('ready', () => {
            this.logger.log('Redis client ready');
        });

        this.client.on('error', (error) => {
            this.logger.error(`Redis client error: ${error.message}`, error.stack);
        });

        this.client.on('close', () => {
            this.logger.warn('Redis client connection closed');
        });

        this.client.on('reconnecting', () => {
            this.logger.log('Redis client reconnecting...');
        });
    }

    async onModuleInit() {
        try {
            await this.client.ping();
            this.logger.log('Redis service initialized successfully');
        } catch (error) {
            this.logger.error(`Failed to initialize Redis service: ${error.message}`, error.stack);
        }
    }

    async onModuleDestroy() {
        await this.client.quit();
        this.logger.log('Redis service disconnected');
    }

    /**
     * Get a value from Redis
     */
    async get(key: string): Promise<string | null> {
        try {
            return await this.client.get(key);
        } catch (error) {
            this.logger.error(`Error getting key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Set a value in Redis
     */
    async set(key: string, value: string, ttlSeconds?: number): Promise<'OK' | null> {
        try {
            if (ttlSeconds) {
                return await this.client.setex(key, ttlSeconds, value);
            }
            return await this.client.set(key, value);
        } catch (error) {
            this.logger.error(`Error setting key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Delete a key from Redis
     */
    async delete(key: string): Promise<number> {
        try {
            return await this.client.del(key);
        } catch (error) {
            this.logger.error(`Error deleting key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }
    async delPattern(pattern: string): Promise<number> {
        try {
            const keys = await this.client.keys(pattern);

            if (keys.length === 0) {
                this.logger.debug(`No keys found matching pattern: ${pattern}`);
                return 0;
            }

            const deletedCount = await this.deleteMany(keys);
            this.logger.debug(`Deleted ${deletedCount} key(s) matching pattern: ${pattern}`);

            return deletedCount;
        } catch (error) {
            this.logger.error(`Error deleting keys with pattern ${pattern}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Delete multiple keys from Redis
     */
    async deleteMany(keys: string[]): Promise<number> {
        try {
            if (keys.length === 0) return 0;
            return await this.client.del(...keys);
        } catch (error) {
            this.logger.error(`Error deleting keys: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Check if a key exists in Redis
     */
    async exists(key: string): Promise<boolean> {
        try {
            const result = await this.client.exists(key);
            return result === 1;
        } catch (error) {
            this.logger.error(`Error checking existence of key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Set expiration time for a key
     */
    async expire(key: string, seconds: number): Promise<boolean> {
        try {
            const result = await this.client.expire(key, seconds);
            return result === 1;
        } catch (error) {
            this.logger.error(`Error setting expiration for key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Get the time to live (TTL) of a key in seconds
     */
    async getTtl(key: string): Promise<number> {
        try {
            return await this.client.ttl(key);
        } catch (error) {
            this.logger.error(`Error getting TTL for key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Get multiple keys at once
     */
    async mget(keys: string[]): Promise<(string | null)[]> {
        try {
            if (keys.length === 0) return [];
            return await this.client.mget(...keys);
        } catch (error) {
            this.logger.error(`Error getting multiple keys: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Set multiple key-value pairs at once
     */
    async mset(keyValuePairs: Record<string, string>): Promise<'OK'> {
        try {
            const args: string[] = [];
            for (const [key, value] of Object.entries(keyValuePairs)) {
                args.push(key, value);
            }
            if (args.length === 0) {
                throw new Error('No key-value pairs provided');
            }
            return await this.client.mset(...args);
        } catch (error) {
            this.logger.error(`Error setting multiple keys: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Increment a key's value
     */
    async increment(key: string): Promise<number> {
        try {
            return await this.client.incr(key);
        } catch (error) {
            this.logger.error(`Error incrementing key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Decrement a key's value
     */
    async decrement(key: string): Promise<number> {
        try {
            return await this.client.decr(key);
        } catch (error) {
            this.logger.error(`Error decrementing key ${key}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Get all keys matching a pattern
     */
    async keys(pattern: string): Promise<string[]> {
        try {
            return await this.client.keys(pattern);
        } catch (error) {
            this.logger.error(`Error getting keys with pattern ${pattern}: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Flush all keys from the current database
     */
    async flushAll(): Promise<'OK'> {
        try {
            return await this.client.flushdb();
        } catch (error) {
            this.logger.error(`Error flushing database: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Get the Redis client instance (for advanced operations)
     */
    getClient(): Redis {
        return this.client;
    }
}
