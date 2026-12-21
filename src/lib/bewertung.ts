/**
 * Bewertungen pro Rezept: wem hat es geschmeckt, wem nicht, und ist es ein Favorit.
 * Personen (wer mitisst) pflegt jeder Haushalt selbst, siehe Seite „Haushalt“.
 * Diese Datei ist auch im Browser nutzbar (keine Server-Abhängigkeiten).
 */

export const URTEILE = ['gut', 'geht', 'nicht'] as const;
export type Urteil = (typeof URTEILE)[number];

export const URTEIL_INFO: Record<Urteil, { emoji: string; label: string }> = {
	gut: { emoji: '😋', label: 'schmeckt' },
	geht: { emoji: '😐', label: 'geht so' },
	nicht: { emoji: '🙁', label: 'mag nicht' }
};

export type Person = { id: string; name: string };
export type Bewertung = { personId: string; urteil: Urteil };

export const PERSONEN_MAX = 20;
export const NAME_MAX = 40;
export const PERSON_ID = /^[A-Za-z0-9_-]{8}$/;

/** Urteil einer Person zu einem Rezept, undefined = noch nicht bewertet. */
export function urteilVon(ratings: Bewertung[] | undefined, personId: string): Urteil | undefined {
	return ratings?.find((r) => r.personId === personId)?.urteil;
}

/** Nur Bewertungen von Personen, die es im Haushalt noch gibt, in der Reihenfolge der Personenliste. */
export function sichtbareBewertungen(ratings: Bewertung[] | undefined, personen: Person[]) {
	return personen
		.map((p) => ({ person: p, urteil: urteilVon(ratings, p.id) }))
		.filter((x): x is { person: Person; urteil: Urteil } => x.urteil !== undefined);
}
