import { Injectable, Logger } from "@nestjs/common";

export interface SingleFlightOptions {
    timeout?: number;
    maxRetries?: number;
}
interface InflightRequest {
    promise: Promise<any>
    timestamp: number
}
@Injectable()
export class SingleFlightService {
    private readonly logger = new Logger(SingleFlightService.name)
    private readonly inflight = new Map<string, InflightRequest>();
    private readonly defaultOptions: Required<SingleFlightOptions> = {
        timeout: 30000,
        maxRetries: 3,
    };
    constructor() {
        setInterval(() => { this.cleanupStaleEntries() });
    }
    async execute<T>(key: string, fn: () => Promise<T>, options: SingleFlightOptions = {}): Promise<T> {
        const opts = { ...this.defaultOptions, ...options };
        // check inflight 
        const existing = this.inflight.get(key);
        if (existing) {
            this.logger.debug(`Request coalesced for key: ${key}`);
            return await existing.promise as T;
        }
        // Create new inflight request
        this.logger.debug(`Starting new request for key: ${key}`);

        const promise = this.wrapWithProtection(key, fn, opts);
        this.inflight.set(key, {
            promise, timestamp: Date.now(),
        })
        promise
            .finally(() => {
                this.inflight.delete(key);
            })
            .catch(() => {

            });

        return promise;
    }
    private async wrapWithProtection<T>(
        key: string,
        fn: () => Promise<T>,
        options: Required<SingleFlightOptions>,
    ): Promise<T> {

        const withRetry = this.wrapWithRetry(fn, options.maxRetries, key);

        return this.wrapWithTimeout(withRetry, options.timeout, key);
    }
    private async wrapWithTimeout<T>(
        promise: Promise<T>,
        timeout: number,
        key: string,
    ): Promise<T> {
        return Promise.race([
            promise,
            new Promise<T>((_, reject) => {
                setTimeout(() => {
                    reject(new Error(`Single-flight timeout for key: ${key} after ${timeout}ms`));
                }, timeout);
            }),
        ]);
    }
    private async wrapWithRetry<T>(
        fn: () => Promise<T>,
        maxRetries: number,
        key: string,
    ): Promise<T> {
        let lastError: Error;

        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                return await fn();
            } catch (error) {
                lastError = error as Error;

                if (attempt < maxRetries - 1) {
                    const delay = this.calculateBackoff(attempt);
                    this.logger.warn(
                        `Retry attempt ${attempt + 1}/${maxRetries} for key: ${key} after ${delay}ms`,
                    );
                    await this.sleep(delay);
                }
            }
        }

        throw lastError!;
    }
    private calculateBackoff(attempt: number): number {
        const base = 1000 * Math.pow(2, attempt);
        const jitter = base * (0.5 + Math.random() * 0.5);
        return Math.min(jitter, 10000);
    }

    isInFlight(key: string): boolean {
        return this.inflight.has(key);
    }

    getInflightCount(): number {
        return this.inflight.size;
    }
    private cleanupStaleEntries(): void {
        const fiveMinutesAgo = Date.now() - 300000;
        let cleaned = 0;

        for (const [key, request] of this.inflight.entries()) {
            if (request.timestamp < fiveMinutesAgo) {
                this.inflight.delete(key);
                cleaned++;
            }
        }

        if (cleaned > 0) {
            this.logger.warn(`Cleaned up ${cleaned} stale single-flight entries`);
        }
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}