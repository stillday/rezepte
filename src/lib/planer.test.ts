import { describe, expect, it } from 'vitest';
import { moveSlot, stepDay, type PlanSlot } from './planer';

const plan: PlanSlot[] = [
	{ uid: 1, day: 0, recipeId: 'a' },
	{ uid: 2, day: 0, recipeId: 'b' },
	{ uid: 3, day: 3, recipeId: 'c' },
	{ uid: 4, day: 0, recipeId: 'a' }
];
const tag = (slots: PlanSlot[], day: number) => slots.filter((s) => s.day === day).map((s) => s.uid);

describe('moveSlot', () => {
	it('verschiebt auf einen leeren Tag', () => {
		const r = moveSlot(plan, 2, 5)!;
		expect(tag(r.slots, 5)).toEqual([2]);
		expect(tag(r.slots, 0)).toEqual([1, 4]);
		expect(r.from).toEqual({ day: 0, pos: 1 });
	});

	it('fügt auf einem belegten Tag hinten an, statt zu tauschen', () => {
		expect(tag(moveSlot(plan, 1, 3)!.slots, 3)).toEqual([3, 1]);
	});

	it('nimmt ein Verschieben an die alte Stelle zurück', () => {
		const r = moveSlot(plan, 2, 3)!;
		const zurueck = moveSlot(r.slots, 2, r.from.day, r.from.pos)!;
		expect(tag(zurueck.slots, 0)).toEqual([1, 2, 4]);
		expect(tag(zurueck.slots, 3)).toEqual([3]);
	});

	it('unterscheidet dasselbe Rezept am selben Tag', () => {
		const r = moveSlot(plan, 4, 6)!;
		expect(tag(r.slots, 0)).toEqual([1, 2]);
		expect(tag(r.slots, 6)).toEqual([4]);
	});

	it('ändert das Original nicht und verliert nichts', () => {
		const kopie = structuredClone(plan);
		expect(moveSlot(plan, 1, 2)!.slots).toHaveLength(plan.length);
		expect(plan).toEqual(kopie);
	});

	it.each([
		['gleicher Tag', 1, 0],
		['unbekanntes Gericht', 99, 2],
		['Tag zu klein', 1, -1],
		['Tag zu groß', 1, 7],
		['kein ganzer Tag', 1, 1.5]
	])('tut nichts bei %s', (_, uid, day) => {
		expect(moveSlot(plan, uid, day)).toBeNull();
	});
});

describe('stepDay', () => {
	it('bleibt innerhalb der Woche', () => {
		expect(stepDay(0, 'ArrowLeft')).toBe(0);
		expect(stepDay(6, 'ArrowRight')).toBe(6);
		expect(stepDay(2, 'ArrowDown')).toBe(3);
		expect(stepDay(2, 'ArrowUp')).toBe(1);
		expect(stepDay(4, 'Home')).toBe(0);
		expect(stepDay(4, 'End')).toBe(6);
		expect(stepDay(4, 'x')).toBe(4);
	});
});
