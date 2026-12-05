export interface AppEnvironment {
  /**
   * 'api'  - data comes from the .NET Lead Management API (the source of truth for business rules).
   * 'mock' - data comes from an in-browser implementation of the same API contract, so the
   *          Angular app runs on its own, without the backend.
   */
  readonly dataSource: 'api' | 'mock';
  /** Base URL of the API. "/api" is proxied to the backend by the dev server (proxy.conf.json). */
  readonly apiBaseUrl: string;
}
