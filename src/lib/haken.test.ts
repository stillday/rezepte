import { describe, expect, it } from 'vitest';
import { behalteHaken, wocheVon } from './planer';

describe('wocheVon', () => {
	it.each([
		['2026-12-25T12:00:00Z', '2026-12-21'],
		['2026-12-21T00:00:00Z', '2026-12-21'],
		['2026-12-27T22:59:00Z', '2026-12-21'], // Sonntag 23:59 in Wien
		['2026-12-27T23:00:00Z', '2026-12-28'], // Montag 00:00 in Wien
		['2027-01-01T10:00:00Z', '2026-12-28'],
		['2026-07-05T22:00:00Z', '2026-07-06'] // Sommerzeit
	])('%s gehört zu %s', (zeit, montag) => expect(wocheVon(new Date(zeit))).toBe(montag));
});

describe('behalteHaken', () => {
	const w = '2026-12-21';
	it('lässt Haken bei gleichem Tag und Rezept stehen', () => {
		expect(behalteHaken([{ day: 1, recipeId: 'a' }, { day: 2, recipeId: 'b' }], [{ day: 1, recipeId: 'a', doneWeek: w }, { day: 2, recipeId: 'b' }]))
			.toEqual([{ day: 1, recipeId: 'a', doneWeek: w }, { day: 2, recipeId: 'b' }]);
	});
	it('nimmt den Haken beim Verschieben mit', () => {
		expect(behalteHaken([{ day: 5, recipeId: 'a' }], [{ day: 1, recipeId: 'a', doneWeek: w }])).toEqual([{ day: 5, recipeId: 'a', doneWeek: w }]);
	});
	it('gibt einem zusätzlichen gleichen Gericht keinen fremden Haken', () => {
		expect(behalteHaken([{ day: 0, recipeId: 'a' }, { day: 1, recipeId: 'a' }], [{ day: 1, recipeId: 'a', doneWeek: w }]))
			.toEqual([{ day: 0, recipeId: 'a' }, { day: 1, recipeId: 'a', doneWeek: w }]);
	});
	it('vergisst Haken gelöschter Gerichte', () => expect(behalteHaken([], [{ day: 1, recipeId: 'a', doneWeek: w }])).toEqual([]));
});
