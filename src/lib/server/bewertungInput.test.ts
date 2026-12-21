import { describe, expect, it } from 'vitest';
import { BewertungIn, PersonenIn, bewertungenAnwenden, personenUebernehmen } from './bewertungInput';
import { sichtbareBewertungen } from '$lib/bewertung';

const jan = { id: 'janJAN01', name: 'Jan' };
const tristan = { id: 'tristan1', name: 'Tristan' };
const finn = { id: 'finnFINN', name: 'Finn' };

describe('Bewertung prüfen', () => {
	it('nimmt Favorit und Urteile an', () => {
		expect(BewertungIn.safeParse({ favorite: true }).success).toBe(true);
		expect(BewertungIn.safeParse({ ratings: { [tristan.id]: 'gut', [finn.id]: null } }).success).toBe(true);
	});
	it('lehnt Leeres, Unbekanntes und Fremdes ab', () => {
		expect(BewertungIn.safeParse({}).success).toBe(false);
		expect(BewertungIn.safeParse(null).success).toBe(false);
		expect(BewertungIn.safeParse({ favorite: 'ja' }).success).toBe(false);
		expect(BewertungIn.safeParse({ ratings: { [finn.id]: 'super' } }).success).toBe(false);
		expect(BewertungIn.safeParse({ ratings: { 'kein-id': 'gut' } }).success).toBe(false);
		expect(BewertungIn.safeParse({ ratings: { $where: 'gut' } }).success).toBe(false);
		expect(BewertungIn.safeParse({ favorite: true, householdId: 'x' }).success).toBe(false);
		const viele = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`p${String(i).padStart(7, '0')}`, 'gut']));
		expect(BewertungIn.safeParse({ ratings: viele }).success).toBe(false);
	});
});

describe('Bewertungen anwenden', () => {
	const personen = [jan, tristan, finn];
	it('setzt, ändert und nimmt zurück', () => {
		const a = bewertungenAnwenden([], { [tristan.id]: 'gut' }, personen);
		expect(a).toEqual([{ personId: tristan.id, urteil: 'gut' }]);
		const b = bewertungenAnwenden(a!, { [tristan.id]: 'nicht', [finn.id]: 'geht' }, personen);
		expect(b).toEqual([{ personId: tristan.id, urteil: 'nicht' }, { personId: finn.id, urteil: 'geht' }]);
		expect(bewertungenAnwenden(b!, { [tristan.id]: null }, personen)).toEqual([{ personId: finn.id, urteil: 'geht' }]);
	});
	it('lehnt Personen ab, die es im Haushalt nicht gibt', () => {
		expect(bewertungenAnwenden([], { ['fremd123']: 'gut' }, personen)).toBeNull();
	});
	it('räumt Bewertungen entfernter Personen beim Speichern weg', () => {
		expect(bewertungenAnwenden([{ personId: 'weg12345', urteil: 'gut' }], { [jan.id]: 'gut' }, personen)).toEqual([
			{ personId: jan.id, urteil: 'gut' }
		]);
	});
	it('zeigt nur Bewertungen bekannter Personen in Listen-Reihenfolge', () => {
		const r = [{ personId: finn.id, urteil: 'nicht' as const }, { personId: 'weg12345', urteil: 'gut' as const }, { personId: jan.id, urteil: 'gut' as const }];
		expect(sichtbareBewertungen(r, personen).map((x) => x.person.name)).toEqual(['Jan', 'Finn']);
		expect(sichtbareBewertungen(undefined, personen)).toEqual([]);
	});
});

describe('Personenliste', () => {
	it('prüft Namen und Menge', () => {
		expect(PersonenIn.safeParse({ personen: [{ name: '  Tristan ' }] }).data?.personen[0].name).toBe('Tristan');
		expect(PersonenIn.safeParse({ personen: [{ name: '   ' }] }).success).toBe(false);
		expect(PersonenIn.safeParse({ personen: [{ name: 'x'.repeat(41) }] }).success).toBe(false);
		expect(PersonenIn.safeParse({ personen: Array.from({ length: 21 }, () => ({ name: 'A' })) }).success).toBe(false);
		expect(PersonenIn.safeParse({ personen: [{ id: '../x', name: 'A' }] }).success).toBe(false);
		expect(PersonenIn.safeParse({}).success).toBe(false);
	});
	it('behält bekannte IDs, vergibt neue und meldet Entfernte', () => {
		const { personen, entfernt } = personenUebernehmen(
			[{ id: jan.id, name: 'Papa' }, { name: 'Finn' }, { id: 'erfunden', name: 'Gast' }],
			[jan, tristan]
		);
		expect(personen[0]).toEqual({ id: jan.id, name: 'Papa' });
		expect(personen[1].id).toMatch(/^[A-Za-z0-9_-]{8}$/);
		expect(personen[2].id).not.toBe('erfunden');
		expect(new Set(personen.map((p) => p.id)).size).toBe(3);
		expect(entfernt).toEqual([tristan.id]);
	});
	it('vergibt eine doppelt geschickte ID nur einmal', () => {
		const { personen } = personenUebernehmen([{ id: jan.id, name: 'A' }, { id: jan.id, name: 'B' }], [jan]);
		expect(personen[0].id).toBe(jan.id);
		expect(personen[1].id).not.toBe(jan.id);
	});
});
