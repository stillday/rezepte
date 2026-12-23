import { sequence } from '@sveltejs/kit/hooks';
import { authHandle } from './auth';
import { redirect, error, type Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { bearerAus, istErlaubt, miraKonfiguriert, miraSitzung, schluesselPasst } from '$lib/server/agentToken';

const rateLimits = new Map<string, { count: number; reset: number }>();

function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
	const now = Date.now();
	const bucket = rateLimits.get(key);
	if (!bucket || bucket.reset < now) {
		rateLimits.set(key, { count: 1, reset: now + windowMs });
		return true;
	}
	if (bucket.count >= limit) return false;
	bucket.count++;
	return true;
}

// Mira-Zugang per Bearer-Schlüssel (siehe $lib/server/agentToken). Ohne Bearer-Kopf ändert sich nichts.
const miraGuard: Handle = async ({ event, resolve }) => {
	const schluessel = bearerAus(event.request.headers.get('authorization'));
	if (schluessel === null) return resolve(event);
	const path = event.url.pathname;
	if (!path.startsWith('/api/') || !miraKonfiguriert() || !schluesselPasst(schluessel, env.MIRA_TOKEN_SHA256)) {
		return new Response('Unauthorized', { status: 401 });
	}
	if (!istErlaubt(event.request.method, path)) return new Response('Forbidden', { status: 403 });
	if (!checkRateLimit('mira', 120, 60_000)) return new Response('Too Many Requests', { status: 429 });
	const session = await miraSitzung();
	if (!session) return new Response('Unauthorized', { status: 401 });
	console.info('[mira]', event.request.method, path);
	event.locals.auth = async () => session;
	return resolve(event);
};

const authGuard: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	const isProtected =
		path.startsWith('/recipes') ||
		path.startsWith('/pantry') ||
		path.startsWith('/stores') ||
		path.startsWith('/preise') ||
		path.startsWith('/household') ||
		path.startsWith('/planner') ||
		path.startsWith('/kochbuecher') ||
		path.startsWith('/verbindungen') ||
		(path.startsWith('/api/') && !path.startsWith('/api/auth'));

	if (!isProtected) return resolve(event);

	const session = await event.locals.auth();
	if (!session) {
		if (path.startsWith('/api/')) return new Response('Unauthorized', { status: 401 });
		throw redirect(303, '/');
	}

	if ((path.startsWith('/api/import/') || path === '/api/prices/import') && session.user?.id) {
		if (!checkRateLimit(`import:${session.user.id}`, 10, 60_000)) {
			throw error(429, 'Zu viele Anfragen — bitte warte eine Minute');
		}
	}

	// Schützt fremde Bring!-Konten und KI-Anbieter davor, dass hier Zugänge durchprobiert werden.
	if (path.startsWith('/api/verbindungen/') && session.user?.id) {
		if (!checkRateLimit(`verbindungen:${session.user.id}`, 10, 5 * 60_000)) {
			throw error(429, 'Zu viele Versuche — bitte in ein paar Minuten erneut versuchen');
		}
	}

	// Begrenzt Versuche, Einladungscodes zu erraten (Code selbst ist mit 192 Bit Entropie
	// bereits robust, aber Defense-in-Depth gegen einen eingeloggten Angreifer).
	if (path === '/api/household/join' && session.user?.id) {
		if (!checkRateLimit(`household-join:${session.user.id}`, 10, 5 * 60_000)) {
			throw error(429, 'Zu viele Versuche — bitte in ein paar Minuten erneut versuchen');
		}
	}

	return resolve(event);
};

const securityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
	response.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
	return response;
};

export const handle = sequence(authHandle, miraGuard, authGuard, securityHeaders);
