// Injected by build.js at compile time from load-tests/k6/.env (may be empty).
declare const __DOTENV__: Record<string, string>;

/**
 * Resolve a config value. Precedence:
 *   1. real env var passed to k6:  BASE_URL=... k6 run dist/scenarios/oversell.js
 *   2. .env file (baked in at build time)
 *   3. fallback
 */
export function env(key: string, fallback: string): string {
	return __ENV[key] || __DOTENV__[key] || fallback;
}
