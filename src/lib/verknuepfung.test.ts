import { describe, expect, it } from 'vitest';
import { einkaufsZutaten, fertigImVorrat, pruefeVerweis, pruefeZutaten, teileVon, zusammenfassen, type TeilRezept } from './verknuepfung';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const C = 'c'.repeat(24);

const balls: TeilRezept = { id: A, title: 'Salsiccia-Meatballs', servings: 4, steps: [], ingredients: [{ name: 'Rinderfaschiertes', amount: '300', unit: 'g' }, { name: 'Parmesan', amount: '50', unit: 'g' }] };
const sauce: TeilRezept = { id: B, title: 'Geröstete Paradeissauce', servings: 8, steps: [], ingredients: [{ name: 'Paradeiser', amount: '1', unit: 'kg' }] };
const alle = new Map([[A, balls], [B, sauce]]);
const pasta = {
	id: C,
	ingredients: [
		{ name: 'Spaghetti', amount: '250', unit: 'g' },
		{ name: 'geröstete Paradeissauce (S. 55)', amount: '400', unit: 'g', link: { recipeId: B, servings: 4 } },
		{ name: 'Parmesan', amount: '10', unit: 'g' },
		{ name: 'Meatballs (S. 34)', amount: '8', unit: 'Stk.', link: { recipeId: A, servings: 2 } }
	]
};

describe('einkaufsZutaten', () => {
	it('ersetzt verknüpfte Zutaten durch deren Zutaten in der richtigen Menge', () => {
		expect(zusammenfassen(einkaufsZutaten(pasta, 1, alle))).toEqual([
			{ name: 'Spaghetti', amount: '250', unit: 'g' },
			{ name: 'Paradeiser', amount: '0,5', unit: 'kg' },
			{ name: 'Parmesan', amount: '35', unit: 'g' },
			{ name: 'Rinderfaschiertes', amount: '150', unit: 'g' }
		]);
	});
	it('rechnet die Portionen des Hauptrezepts mit', () => {
		expect(einkaufsZutaten(pasta, 2, alle).find((z) => z.name === 'Rinderfaschiertes')?.amount).toBe('300');
	});
	it('lässt ein fertiges Teilrezept aus dem Vorrat weg', () => {
		const da = fertigImVorrat([{ name: 'Geröstete Paradeissauce', level: 'voll' }, { name: 'Salsiccia-Meatballs', level: 'leer' }], (i) => i.level === 'voll');
		const namen = einkaufsZutaten(pasta, 1, alle, da).map((z) => z.name);
		expect(namen).not.toContain('Paradeiser');
		expect(namen).toContain('Rinderfaschiertes');
	});
	it('behält die Zutat, wenn das Rezept fehlt oder gelöscht ist', () => {
		const r = { id: C, ingredients: [{ name: 'Brioche Buns', amount: '4', link: { page: 38 } }, { name: 'Sauce', link: { recipeId: 'd'.repeat(24) } }] };
		expect(einkaufsZutaten(r, 1, alle).map((z) => z.name)).toEqual(['Brioche Buns', 'Sauce']);
		expect(teileVon(r, alle)).toEqual({ teile: [], fehlt: [{ name: 'Brioche Buns', page: 38 }, { name: 'Sauce', page: undefined }] });
	});
	it('läuft bei Kreisen nicht endlos', () => {
		const x: TeilRezept = { id: A, title: 'X', servings: 1, steps: [], ingredients: [{ name: 'Y', link: { recipeId: B } }] };
		const y: TeilRezept = { id: B, title: 'Y', servings: 1, steps: [], ingredients: [{ name: 'X', link: { recipeId: A } }] };
		const kreis = new Map([[A, x], [B, y]]);
		expect(einkaufsZutaten(x, 1, kreis)).toEqual([{ name: 'X', unit: undefined, amount: '' }]);
		expect(teileVon(x, kreis).teile.map((t) => t.rezept.title)).toEqual(['Y']);
	});
});

describe('teileVon', () => {
	it('nennt Teilrezepte mit Anteil', () => {
		expect(teileVon(pasta, alle).teile.map((t) => [t.rezept.title, t.faktor])).toEqual([['Geröstete Paradeissauce', 0.5], ['Salsiccia-Meatballs', 0.5]]);
	});
	it('stellt verschachtelte Teile vor das Rezept, das sie braucht', () => {
		const mitSauce = { ...balls, ingredients: [...balls.ingredients, { name: 'Sauce', link: { recipeId: B, servings: 8 } }] };
		const r = { id: C, ingredients: [{ name: 'Meatballs', link: { recipeId: A, servings: 2 } }] };
		expect(teileVon(r, new Map([[A, mitSauce], [B, sauce]])).teile.map((t) => [t.rezept.id, t.faktor])).toEqual([[B, 0.5], [A, 0.5]]);
	});
});

describe('zusammenfassen', () => {
	it('verbindet verschiedene Einheiten statt eine zu verlieren', () => {
		expect(zusammenfassen([{ name: 'Butter', amount: '50', unit: 'g' }, { name: 'butter', amount: '1', unit: 'EL' }, { name: 'Butter' }])).toEqual([{ name: 'Butter', amount: '50 g + 1 EL', unit: '' }]);
	});
});

describe('Eingabe prüfen', () => {
	it('verwirft Selbstverweis, falsche IDs und unsinnige Zahlen', () => {
		expect(pruefeVerweis({ recipeId: A, servings: 2 }, A)).toBeUndefined();
		expect(pruefeVerweis({ recipeId: { $ne: null } })).toBeUndefined();
		expect(pruefeVerweis({ recipeId: A, servings: -1, page: 1.5 })).toEqual({ recipeId: A });
		expect(pruefeZutaten([{ name: 'x', link: 'böse' }, { name: 'y' }])).toEqual([{ name: 'x' }, { name: 'y' }]);
	});
});
