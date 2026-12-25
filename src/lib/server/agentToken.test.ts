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
		expect(istErlaubt('POST', '/api/planner/erledigt')).toBe(true);
		expect(istErlaubt('POST', '/api/import/url')).toBe(true);
		expect(istErlaubt('GET', '/api/cookbooks')).toBe(true);
		expect(istErlaubt('POST', '/api/cookbooks')).toBe(true);
		expect(istErlaubt('PUT', `/api/cookbooks/${id}`)).toBe(true);
	});
	it('erlaubt Vorrat-Füllstand, Shops und Bezugsquellen lesen und schreiben, aber nicht löschen', () => {
		expect(istErlaubt('GET', '/api/pantry')).toBe(true);
		expect(istErlaubt('POST', '/api/pantry')).toBe(true);
		expect(istErlaubt('DELETE', '/api/pantry')).toBe(false);
		for (const basis of ['stores', 'sources']) {
			expect(istErlaubt('GET', `/api/${basis}`)).toBe(true);
			expect(istErlaubt('POST', `/api/${basis}`)).toBe(true);
			expect(istErlaubt('PUT', `/api/${basis}/${id}`)).toBe(true);
			expect(istErlaubt('DELETE', `/api/${basis}/${id}`)).toBe(false);
			expect(istErlaubt('PUT', `/api/${basis}/nicht-gueltig`)).toBe(false);
		}
	});
	it('erlaubt Bewertungen setzen und Personen lesen, aber nicht Personen ändern', () => {
		expect(istErlaubt('PUT', `/api/recipes/${id}/bewertung`)).toBe(true);
		expect(istErlaubt('GET', '/api/household/personen')).toBe(true);
		expect(istErlaubt('PUT', '/api/household/personen')).toBe(false);
		expect(istErlaubt('DELETE', `/api/recipes/${id}/bewertung`)).toBe(false);
		expect(istErlaubt('PUT', '/api/recipes/kaputt/bewertung')).toBe(false);
	});
	it('erlaubt Preise importieren und lesen, sonst nichts am Preisverlauf', () => {
		expect(istErlaubt('GET', '/api/prices')).toBe(true);
		expect(istErlaubt('POST', '/api/prices/import')).toBe(true);
		expect(istErlaubt('GET', '/api/prices/kapern')).toBe(false);
		expect(istErlaubt('DELETE', '/api/prices')).toBe(false);
		expect(istErlaubt('DELETE', '/api/prices/kapern')).toBe(false);
		expect(istErlaubt('POST', '/api/prices')).toBe(false);
	});
	it('sperrt Löschen, Haushalt, Vorrat-Ändern und andere Importe', () => {
		expect(istErlaubt('DELETE', `/api/recipes/${id}`)).toBe(false);
		expect(istErlaubt('DELETE', `/api/cookbooks/${id}`)).toBe(false);
		expect(istErlaubt('POST', '/api/household/invite')).toBe(false);
		expect(istErlaubt('POST', '/api/household/join')).toBe(false);
		expect(istErlaubt('PUT', '/api/pantry')).toBe(false);
		expect(istErlaubt('POST', '/api/import/social')).toBe(false);
		expect(istErlaubt('POST', '/api/verbindungen/bring')).toBe(false);
		expect(istErlaubt('DELETE', '/api/verbindungen/ki')).toBe(false);
		expect(istErlaubt('POST', '/api/import/scan')).toBe(false);
		expect(istErlaubt('GET', '/api/recipes/../household')).toBe(false);
		expect(istErlaubt('GET', `/api/recipes/${id}/x`)).toBe(false);
	});
});
