import { describe, it, expect } from 'vitest';
import { datumMitTag, formatMenge, kaeufeZuPunkten, linienStuecke, monatsEnde, preisTicks, spanne, tagZahl, type Kauf } from './preisChart';

const k = (datum: string, shelf: number, paid = shelf, qty = 1): Kauf => ({
	datum,
	name: 'X',
	unit: 'stk',
	qty,
	paidUnitCents: paid,
	shelfUnitCents: shelf,
	totalCents: paid * qty,
	promo: paid < shelf,
	shop: 'Laden'
});

describe('Preis-Diagramm', () => {
	it('rechnet Tage auf einer echten Zeitachse', () => {
		expect(tagZahl('2025-03-01') - tagZahl('2025-02-01')).toBe(28);
		expect(monatsEnde('2024-02') - tagZahl('2024-02-01')).toBe(28);
	});
	it('fasst gleiche Käufe eines Tages zusammen, verschiedene nicht', () => {
		const p = kaeufeZuPunkten([k('2025-01-02', 100), k('2025-01-02', 100), k('2025-01-02', 100, 80), k('2025-01-01', 100)]);
		expect(p.map((x) => [x.datum, x.paidUnitCents, x.qty])).toEqual([
			['2025-01-01', 100, 1],
			['2025-01-02', 80, 1],
			['2025-01-02', 100, 2]
		]);
	});
	it('trennt die Linie bei Monaten ohne Bons, auch über den Jahreswechsel', () => {
		const m = (monat: string) => ({ monat, cent: 1 });
		expect(linienStuecke([m('2024-12'), m('2025-01'), m('2026-10')]).map((s) => s.map((x) => x.monat))).toEqual([['2024-12', '2025-01'], ['2026-10']]);
	});
	it('wählt glatte Achsenwerte', () => {
		expect(preisTicks(99, 129)).toEqual([90, 100, 110, 120, 130]);
		const gleich = preisTicks(149, 149);
		expect(gleich[0]).toBeLessThan(149);
		expect(gleich.at(-1)).toBeGreaterThan(149);
	});
	it('findet günstigsten und teuersten Regalpreis und formatiert', () => {
		const s = spanne([k('2025-01-01', 100), k('2025-02-01', 300), k('2025-03-01', 100)]);
		expect([s.guenstigster.datum, s.teuerster.datum]).toEqual(['2025-03-01', '2025-02-01']);
		expect(datumMitTag('2026-12-22')).toBe('Di, 22.12.2026');
		expect(formatMenge(0.25, 'kg')).toBe('0,250 kg');
		expect(formatMenge(2, 'stk')).toBe('2 Stück');
	});
});
