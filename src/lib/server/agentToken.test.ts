import { describe, it, expect, vi } from 'vitest';
import { createHash } from 'node:crypto';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/mongoClient', () => ({ default: Promise.resolve({}) }));

const { bearerAus, istErlaubt, schluesselPasst } = await import('./agentToken');

const id = 'a'.repeat(24);
const S = 'x'.repeat(48);
const H = createHash('sha256').update(S).digest('hex');

describe('Mira-Zugang', () => {
	it('liest den Bearer-Kopf', () => {
		expect(bearerAus(null)).toBeNull();
		expect(bearerAus('Bearer abc')).toBe('abc');
		expect(bearerAus('Basic abc')).toBe('');
	});
	it('prüft den Schlüssel gegen den Hash', () => {
		expect(schluesselPasst(S, H)).toBe(true);
		expect(schluesselPasst(S + 'y', H)).toBe(false);
		expect(schluesselPasst('kurz', createHash('sha256').update('kurz').digest('hex'))).toBe(false);
		expect(schluesselPasst(S, undefined)).toBe(false);
		expect(schluesselPasst(S, 'kein-hex')).toBe(false);
	});
	it('erlaubt nur die freigegebenen Routen', () => {
		expect(istErlaubt('GET', '/api/recipes')).toBe(true);
		expect(istErlaubt('POST', '/api/recipes')).toBe(true);
		expect(istErlaubt('PUT', `/api/recipes/${id}`)).toBe(true);
		expect(istErlaubt('GET', '/api/planner')).toBe(true);
		expect(istErlaubt('POST', '/api/import/url')).toBe(true);
		expect(istErlaubt('GET', '/api/cookbooks')).toBe(true);
		expect(istErlaubt('POST', '/api/cookbooks')).toBe(true);
		expect(istErlaubt('PUT', `/api/cookbooks/${id}`)).toBe(true);
	});
	it('sperrt Löschen, Haushalt, Vorrat-Ändern und andere Importe', () => {
		expect(istErlaubt('DELETE', `/api/recipes/${id}`)).toBe(false);
		expect(istErlaubt('DELETE', `/api/cookbooks/${id}`)).toBe(false);
		expect(istErlaubt('POST', '/api/household/invite')).toBe(false);
		expect(istErlaubt('POST', '/api/household/join')).toBe(false);
		expect(istErlaubt('PUT', '/api/pantry')).toBe(false);
		expect(istErlaubt('POST', '/api/import/social')).toBe(false);
		expect(istErlaubt('POST', '/api/import/scan')).toBe(false);
		expect(istErlaubt('GET', '/api/recipes/../household')).toBe(false);
		expect(istErlaubt('GET', `/api/recipes/${id}/x`)).toBe(false);
	});
});
