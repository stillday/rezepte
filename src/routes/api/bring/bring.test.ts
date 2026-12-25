import { beforeEach, describe, expect, it, vi } from 'vitest';

const HAUPT = 'a'.repeat(24);
const SAUCE = 'b'.repeat(24);
const mocks = vi.hoisted(() => ({ add: vi.fn(), find: vi.fn(), vorrat: { items: [] as { name: string; level: string }[] } }));

const lean = (wert: unknown) => ({ lean: async () => wert, select: () => ({ lean: async () => wert }) });
vi.mock('$lib/server/mongoose', () => ({ connectMongoose: async () => {} }));
vi.mock('$lib/server/household', () => ({ resolveHouseholdId: async () => 'haus' }));
vi.mock('$lib/server/bringSync', () => ({ addIngredientsToBring: mocks.add }));
vi.mock('$lib/server/models/Pantry', () => ({ Pantry: { findOne: () => lean(mocks.vorrat) } }));
vi.mock('$lib/server/models/WeekPlan', () => ({ WeekPlan: { findOne: () => lean({ slots: [{ day: 0, recipeId: HAUPT }] }) } }));
const haupt = { _id: HAUPT, servings: 2, ingredients: [{ name: 'Spaghetti', amount: '250', unit: 'g' }, { name: 'Paradeissauce', amount: '400', unit: 'g', link: { recipeId: SAUCE, servings: 4 } }] };
const sauce = { _id: SAUCE, title: 'Paradeissauce', servings: 8, ingredients: [{ name: 'Paradeiser', amount: '1', unit: 'kg' }] };
vi.mock('$lib/server/models/Recipe', () => ({ Recipe: { findOne: () => lean(haupt), find: mocks.find } }));

import { POST as bring } from './+server';
import { POST as plan } from '../planner/shopping-list/+server';

const event = (body: unknown) => ({ locals: { auth: async () => ({ user: { id: 'u', email: 'x' } }) }, request: { json: async () => body } }) as never;

describe('Einkauf mit verknüpften Rezepten', () => {
	beforeEach(() => {
		mocks.add.mockReset().mockResolvedValue({ added: 1, items: [] });
		mocks.vorrat.items = [];
		mocks.find.mockReset().mockImplementation((q: { _id: { $in: string[] }; householdId: string }) => {
			expect(q.householdId).toBe('haus');
			return lean([haupt, sauce].filter((r) => q._id.$in.includes(r._id)));
		});
	});

	it('einzelnes Rezept: Zutaten der Sauce kommen mit, auf die Portionen gerechnet', async () => {
		await bring(event({ recipeId: HAUPT, servings: 4 }));
		expect(mocks.add.mock.calls[0][1]).toEqual([{ name: 'Spaghetti', amount: '500', unit: 'g' }, { name: 'Paradeiser', amount: '1', unit: 'kg' }]);
	});

	it('Wochenplan: Zutaten der Sauce kommen mit', async () => {
		await plan(event({}));
		expect(mocks.add.mock.calls[0][1]).toEqual([{ name: 'Spaghetti', amount: '250', unit: 'g' }, { name: 'Paradeiser', amount: '0,5', unit: 'kg' }]);
	});

	it('fertige Sauce im Vorrat: nichts dafür kaufen', async () => {
		mocks.vorrat.items = [{ name: 'Paradeissauce', level: 'voll' }];
		await bring(event({ recipeId: HAUPT }));
		expect(mocks.add.mock.calls[0][1].map((z: { name: string }) => z.name)).toEqual(['Spaghetti']);
	});
});
