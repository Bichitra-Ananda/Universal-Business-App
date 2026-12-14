/**
 * Supported target runtime platforms for Universal Business App.
 */
export type RuntimePlatform = 'web' | 'electron' | 'android';

/**
 * Runtime platform capabilities inspected at startup.
 */
export interface PlatformCapabilities {
  readonly platform: RuntimePlatform;
  readonly isWeb: boolean;
  readonly isDesktop: boolean;
  readonly isMobile: boolean;
  readonly supportsIndexedDb: boolean;
  readonly supportsServiceWorker: boolean;
  readonly supportsWebCrypto: boolean;
}
