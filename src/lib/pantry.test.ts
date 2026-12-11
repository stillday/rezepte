import { describe, it, expect } from 'vitest';
import { istVorraetig, levelVon, normalisiereName, tageSeitPruefung, langeNichtGeprueft, formatPreis, quellenText, zutatenFuerEinkauf } from './pantry';

describe('Vorrat: Füllstand', () => {
	it('Altdaten ohne level zählen als voll und vorrätig', () => {
		expect(levelVon({})).toBe('voll');
		expect(levelVon({ level: 'quatsch' })).toBe('voll');
		expect(istVorraetig({})).toBe(true);
	});
	it('leer und wenig sind nicht vorrätig, halb und voll schon', () => {
		expect(istVorraetig({ level: 'leer' })).toBe(false);
		expect(istVorraetig({ level: 'wenig' })).toBe(false);
		expect(istVorraetig({ level: 'halb' })).toBe(true);
		expect(istVorraetig({ level: 'voll' })).toBe(true);
	});
});

describe('Vorrat: Namensschlüssel', () => {
	it('ist unabhängig von Groß-/Kleinschreibung, Wortfolge und Satzzeichen', () => {
		expect(normalisiereName('Paprika geräuchert')).toBe(normalisiereName('geräuchert, PAPRIKA'));
		expect(normalisiereName('Fenchel (ganz)')).toBe('fenchel ganz');
		expect(normalisiereName('Süßkartoffel')).toBe('susskartoffel');
	});
	it('unterscheidet verschiedene Artikel', () => {
		expect(normalisiereName('Paprika')).not.toBe(normalisiereName('Paprika geräuchert'));
	});
});

describe('Vorrat: Prüfdatum', () => {
	const jetzt = new Date('2026-12-11T12:00:00Z');
	it('rechnet Tage und erkennt „lange nicht geprüft“', () => {
		expect(tageSeitPruefung(null, jetzt)).toBeNull();
		expect(tageSeitPruefung('2026-12-01T12:00:00Z', jetzt)).toBe(10);
		expect(langeNichtGeprueft(undefined, jetzt)).toBe(true);
		expect(langeNichtGeprueft('2026-12-01T12:00:00Z', jetzt)).toBe(false);
		expect(langeNichtGeprueft('2026-10-01T12:00:00Z', jetzt)).toBe(true);
	});
});

describe('Bezugsquellen: Anzeige', () => {
	it('formatiert Cent als Euro und hängt das Datum an', () => {
		expect(formatPreis(299)).toContain('2,99');
		const t = quellenText(
			[
				{ storeName: 'Spar', available: true, priceCents: 299, seenAt: '2026-12-11T10:00:00Z' },
				{ storeName: 'Hofer', available: false, seenAt: '2026-12-11T10:00:00Z' }
			],
			new Date('2026-12-11T12:00:00Z')
		);
		expect(t.gibt[0]).toMatch(/^Spar 2,99.*\(11\.12\.\)$/);
		expect(t.gibtNicht).toEqual(['Hofer (11.12.)']);
	});
});

describe('Einkauf: Vorrat berücksichtigen', () => {
	const zutaten = [{ name: 'Salz' }, { name: 'Paprikapulver' }, { name: 'Butter' }, { name: 'salz' }, { name: 'Tomaten' }];
	it('lässt vorrätige Dinge weg und entfernt Doppelte', () => {
		const r = zutatenFuerEinkauf(zutaten, [{ name: 'Salz' }, { name: 'Butter', level: 'halb' }]);
		expect(r.map((z) => z.name)).toEqual(['Paprikapulver', 'Tomaten']);
	});
	it('leere und knappe Vorräte kommen auf die Liste', () => {
		const r = zutatenFuerEinkauf(zutaten, [
			{ name: 'Salz', level: 'leer' },
			{ name: 'Butter', level: 'wenig' },
			{ name: 'Paprikapulver', level: 'voll' }
		]);
		expect(r.map((z) => z.name)).toEqual(['Salz', 'Butter', 'Tomaten']);
	});
});
