export interface ICacheStrategy {
    get<T>(key: string, fetchFn: () => Promise<T>, ttl?: number): Promise<T>
    getList<T>(prefix: string, queryParams: Record<string, any>, fetchFn: () => Promise<T>, ttl?: number): Promise<any>
    set<T>(key: string, value: T, ttls?: number): Promise<void>
    invalidate(key: string): Promise<void>;
    invalidatePattern(pattern: string): Promise<void>;
    invalidateListCache(prefix: string): Promise<void>;
    generateListCacheKey(
        prefix: string,
        queryParams: Record<string, any>,
    ): string;
}
export enum CacheStrategyType {
    CACHE_ASIDE = 'cache-aside',
    READ_THROUGH = 'read-through',
    WRITE_THROUGH = 'write-through',
    WRITE_BEHIND = 'write-behind',
    REFRESH_AHEAD = 'refresh-ahead',
}