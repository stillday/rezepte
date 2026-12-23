import { describe, expect, it } from 'vitest';
import { PlanIn } from './planerInput';

const id = 'a'.repeat(24);

describe('PlanIn', () => {
	it('nimmt gültige Pläne und streicht fremde Felder', () => {
		expect(PlanIn.parse({ slots: [{ day: 6, recipeId: id, uid: 3 }], householdId: 'x' })).toEqual({ slots: [{ day: 6, recipeId: id }] });
		expect(PlanIn.safeParse({ slots: [] }).success).toBe(true);
	});

	it.each([
		['ohne slots', {}],
		['kein Objekt', null],
		['Tag 7', { slots: [{ day: 7, recipeId: id }] }],
		['Tag als Text', { slots: [{ day: '1', recipeId: id }] }],
		['Objekt als ID', { slots: [{ day: 1, recipeId: { $ne: null } }] }],
		['kurze ID', { slots: [{ day: 1, recipeId: 'abc' }] }],
		['zu viele', { slots: Array.from({ length: 51 }, () => ({ day: 1, recipeId: id })) }]
	])('lehnt ab: %s', (_, body) => {
		expect(PlanIn.safeParse(body).success).toBe(false);
	});
});
