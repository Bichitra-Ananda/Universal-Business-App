/** Network reachability status reported by the host environment. */
export type ConnectivityStatus = 'online' | 'offline';

/** Offline asset caching status for the Web Service Worker layer. */
export type OfflineCacheStatus =
  'unsupported' | 'disabled-in-dev' | 'ready' | 'update-available' | 'error';
