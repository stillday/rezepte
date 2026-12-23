import { describe, it, expect } from 'vitest';
import beispiel from '../../../tests/fixtures/spar-bons.beispiel.json';
import { BonImportIn } from './preisInput';
import { positionenZumSpeichern } from './preisImport';
import { PantryItemIn } from './vorratInput';

describe('Kassabon-Import', () => {
	const daten = BonImportIn.parse(beispiel);

	it('nimmt das Format an, zählt gleiche Artikel je Bon durch und übergeht Leergut und Gratis-Zugaben', () => {
		const { positionen, uebersprungen } = positionenZumSpeichern(daten.items);
		expect(uebersprungen).toBe(2);
		expect(positionen).toHaveLength(7);
		const schluessel = positionen.map((p) => `${p.receiptId}|${p.itemKey}|${p.pos}`);
		expect(new Set(schluessel).size).toBe(7);
		expect(schluessel).toContain('a1|500g testnudeln|1');
		expect(positionen[0].seenAt.toISOString()).toBe('2025-01-07T12:00:00.000Z');
	});

	it('lehnt falsche und übergroße Daten ab', () => {
		const mit = (aenderung: object) => BonImportIn.safeParse({ ...beispiel, items: [{ ...beispiel.items[0], ...aenderung }] }).success;
		expect(mit({})).toBe(true);
		expect(mit({ name: 'x'.repeat(81) })).toBe(false);
		expect(mit({ shelfUnitCents: 100_001 })).toBe(false);
		expect(mit({ shelfUnitCents: 1.5 })).toBe(false);
		expect(mit({ date: '2025-02-30' })).toBe(false);
		expect(mit({ receiptId: { $ne: '' } })).toBe(false);
		expect(mit({ unit: 'l' })).toBe(false);
		expect(BonImportIn.safeParse({ ...beispiel, format: 'x' }).success).toBe(false);
		expect(BonImportIn.safeParse({ ...beispiel, items: Array(5001).fill(beispiel.items[0]) }).success).toBe(false);
	});

	it('normalisiert priceKeys am Vorratsartikel', () => {
		expect(PantryItemIn.parse({ name: 'Kapern', priceKeys: ['SPAR KAPERN 100G'] }).priceKeys).toEqual(['100g kapern spar']);
		expect(PantryItemIn.safeParse({ name: 'Kapern', priceKeys: Array(11).fill('a') }).success).toBe(false);
	});
});
