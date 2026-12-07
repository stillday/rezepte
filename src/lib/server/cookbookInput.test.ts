import { describe, it, expect } from 'vitest';
import { pruefeKochbuch, seite, GRENZEN } from './cookbookInput';

describe('pruefeKochbuch', () => {
	it('verlangt beim Anlegen einen Titel', () => {
		expect(pruefeKochbuch({ author: 'x' }, true)).toBeNull();
		expect(pruefeKochbuch({ title: '   ' }, true)).toBeNull();
		expect(pruefeKochbuch({ title: 'Veggies', author: 'Jamie Oliver' }, true)).toEqual({ title: 'Veggies', author: 'Jamie Oliver' });
	});

	it('lässt beim Ändern Felder weg, die nicht geschickt wurden', () => {
		expect(pruefeKochbuch({ notes: 'Lieblingsbuch' }, false)).toEqual({ notes: 'Lieblingsbuch' });
	});

	it('verwirft unbekannte Felder, Steuerzeichen und kürzt', () => {
		const r = pruefeKochbuch({ title: 'A‮B\u0007', householdId: 'fremd', userId: 'x', author: 'y'.repeat(500) }, true)!;
		expect(r).toEqual({ title: 'A B', author: 'y'.repeat(GRENZEN.text) });
	});

	it('prüft das Inhaltsverzeichnis', () => {
		const r = pruefeKochbuch(
			{ title: 'B', index: [{ title: 'Ramen', page: 12, chapter: 'Suppen' }, { title: '' }, 'kaputt', { title: 'Gyoza', page: -3 }, { title: 'Miso', page: '44' }] },
			true
		)!;
		expect(r.index).toEqual([{ title: 'Ramen', page: 12, chapter: 'Suppen' }, { title: 'Gyoza' }, { title: 'Miso', page: 44 }]);
		expect(pruefeKochbuch({ title: 'B', index: 'nein' }, true)).toBeNull();
		expect(pruefeKochbuch({ title: 'B', index: Array(GRENZEN.eintraege + 1).fill({ title: 'x' }) }, true)).toBeNull();
	});

	it('Seiten nur als ganze Zahl im Bereich', () => {
		expect(seite(1.5)).toBeUndefined();
		expect(seite(0)).toBeUndefined();
		expect(seite(GRENZEN.seite + 1)).toBeUndefined();
		expect(seite('17')).toBe(17);
		expect(seite('')).toBeUndefined();
	});
});
