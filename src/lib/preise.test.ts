import { describe, it, expect } from 'vitest';
import { formatProzent, korbIndex, linienPunkte, median, monatKurz, preisArtikel, sucheArtikel, zusammenfassung, type Beobachtung } from './preise';

const b = (itemKey: string, tag: string, cent: number, receiptId = tag, unit = 'stk'): Beobachtung => ({
	itemKey,
	itemName: itemKey.toUpperCase(),
	unit,
	shelfUnitCents: cent,
	seenAt: `${tag}T12:00:00Z`,
	receiptId
});

describe('Preisverlauf', () => {
	it('bildet den Median', () => {
		expect(median([3, 1, 2])).toBe(2);
		expect(median([1, 2, 3, 10])).toBe(2.5);
	});

	it('rechnet je Monat den Median und die Änderung vom ersten zum letzten Monat', () => {
		const [a] = preisArtikel([b('x', '2025-03-01', 240), b('x', '2025-01-02', 180), b('x', '2025-01-09', 220), b('x', '2025-01-20', 200)]);
		expect(a.monate).toEqual([
			{ monat: '2025-01', cent: 200 },
			{ monat: '2025-03', cent: 240 }
		]);
		expect(a).toMatchObject({ aenderung: 20, richtung: 'teurer', unsicher: false, kaeufe: 4, letzterKauf: { datum: '2025-03-01', cent: 240 } });
	});

	it('erkennt billiger, gleich und nur einen Monat', () => {
		const richtung = (liste: Beobachtung[]) => preisArtikel(liste)[0].richtung;
		expect(richtung([b('x', '2025-01-01', 200), b('x', '2025-02-01', 150)])).toBe('billiger');
		expect(richtung([b('x', '2025-01-01', 200), b('x', '2025-02-01', 200)])).toBe('gleich');
		expect(richtung([b('x', '2025-01-01', 200), b('x', '2025-01-05', 300)])).toBe('offen');
	});

	it('markiert eine wahrscheinlich andere Packung nur außerhalb 0,55 bis 1,8', () => {
		const a = (neu: number) => preisArtikel([b('x', '2025-01-01', 100), b('x', '2025-02-01', neu)])[0];
		expect(a(180).unsicher).toBe(false);
		expect(a(55).unsicher).toBe(false);
		expect(a(181)).toMatchObject({ unsicher: true, richtung: 'unsicher' });
		expect(a(54).unsicher).toBe(true);
	});

	it('nimmt Stückpreise, die im selben Monat stark schwanken, aus Vergleich und Korb-Index', () => {
		const daten = [b('banane', '2025-01-02', 100), b('banane', '2025-01-20', 151), b('banane', '2025-06-01', 200), b('a', '2025-01-01', 100), b('a', '2025-06-01', 110)];
		expect(preisArtikel(daten)[1]).toMatchObject({ itemKey: 'banane', ohneGewicht: true, unsicher: true, richtung: 'unsicher' });
		expect(korbIndex(daten)).toMatchObject({ prozent: 10, artikel: 1 });
		expect(zusammenfassung(daten).teurer).toBe(1);
		// genau Faktor 1,5 und Kilopreise gelten weiter als vergleichbar
		expect(preisArtikel([b('x', '2025-01-02', 100), b('x', '2025-01-20', 150)])[0].ohneGewicht).toBe(false);
		expect(preisArtikel([b('x', '2025-01-02', 100, 'r', 'kg'), b('x', '2025-01-20', 300, 's', 'kg')])[0].ohneGewicht).toBe(false);
	});

	it('mischt Stück- und Kilopreise nicht und übergeht Preise ab null', () => {
		const [a] = preisArtikel([b('x', '2025-01-01', 100), b('x', '2025-02-01', 900, 'r', 'kg'), b('x', '2025-03-01', 0, 's', 'kg')]);
		expect(a).toMatchObject({ unit: 'kg', aenderung: null, kaeufe: 1 });
	});

	it('mittelt den Korb-Index über Artikel aus den ersten und letzten 3 Monaten', () => {
		const daten = [
			b('a', '2024-12-28', 100),
			b('a', '2026-10-02', 120),
			b('b', '2025-02-10', 200),
			b('b', '2026-12-22', 200),
			b('nur-frueh', '2025-01-01', 100),
			b('nur-spaet', '2026-11-01', 100),
			b('mitte', '2025-03-01', 100),
			b('mitte', '2026-12-01', 150),
			b('packung', '2025-01-01', 100),
			b('packung', '2026-12-01', 900)
		];
		expect(korbIndex(daten)).toEqual({
			prozent: 10,
			artikel: 2,
			erst: { von: '2024-12', bis: '2025-02' },
			letzt: { von: '2026-10', bis: '2026-12' }
		});
	});

	it('hat bei zu kurzem Zeitraum keinen Korb-Index', () => {
		expect(korbIndex([b('a', '2025-01-01', 100), b('a', '2025-03-01', 120)])).toBeNull();
		expect(korbIndex([])).toBeNull();
	});

	it('fasst zusammen, sucht und formatiert', () => {
		const daten = [b('a', '2025-01-01', 100, 'r1'), b('b', '2025-01-01', 100, 'r1'), b('a', '2025-06-01', 130, 'r2')];
		expect(zusammenfassung(daten)).toMatchObject({ einkaeufe: 2, von: '2025-01-01', bis: '2025-06-01', teurer: 1, billiger: 0 });
		expect(sucheArtikel([{ itemName: 'KÄSE MILD' }, { itemName: 'BROT' }], 'kase')).toHaveLength(1);
		expect(monatKurz('2025-01')).toBe('Jän 25');
		expect(formatProzent(-3.25)).toBe('−3,3 %');
		expect(formatProzent(5)).toBe('+5,0 %');
	});

	it('setzt die Verlaufslinie nach echtem Zeitabstand', () => {
		const p = linienPunkte(
			[
				{ monat: '2025-01', cent: 100 },
				{ monat: '2025-02', cent: 100 },
				{ monat: '2025-05', cent: 200 }
			],
			48,
			20
		);
		expect(p).toEqual([
			[4, 16],
			[14, 16],
			[44, 4]
		]);
	});
});
