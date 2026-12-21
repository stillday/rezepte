/**
 * Zod-Prüfung für Personen des Haushalts und Rezept-Bewertungen (auch von Mira).
 * Nur bekannte Felder, feste Höchstlängen. Personen-IDs vergibt immer der Server.
 */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { NAME_MAX, PERSON_ID, PERSONEN_MAX, URTEILE, type Bewertung, type Person, type Urteil } from '$lib/bewertung';

// eslint-disable-next-line no-control-regex
const STEUER = /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g;
const saubern = (v: unknown) => (typeof v === 'string' ? v.replace(STEUER, ' ').replace(/\s+/g, ' ').trim() : v);

const personId = z.string().regex(PERSON_ID);

export const PersonenIn = z.object({
	personen: z
		.array(
			z.object({
				id: personId.optional(),
				name: z.preprocess(saubern, z.string().min(1).max(NAME_MAX))
			})
		)
		.max(PERSONEN_MAX)
});

export const BewertungIn = z
	.object({
		favorite: z.boolean().optional(),
		// personId → Urteil; null nimmt die Bewertung dieser Person zurück
		ratings: z
			.record(personId, z.enum(URTEILE).nullable())
			.refine((r) => Object.keys(r).length <= PERSONEN_MAX, 'zu viele Personen')
			.optional()
	})
	.strict()
	.refine((b) => b.favorite !== undefined || b.ratings !== undefined, 'nichts zu ändern');
export type BewertungEingabe = z.infer<typeof BewertungIn>;

export const neuePersonId = () => randomBytes(6).toString('base64url');

/**
 * Neue Personenliste aus der Eingabe: bekannte IDs bleiben (Umbenennen behält die Bewertungen),
 * unbekannte oder fehlende IDs bekommen eine neue. `entfernt` = IDs, deren Bewertungen weg müssen.
 */
export function personenUebernehmen(
	eingabe: z.infer<typeof PersonenIn>['personen'],
	bisher: Person[]
): { personen: Person[]; entfernt: string[] } {
	const bekannt = new Set(bisher.map((p) => p.id));
	const vergeben = new Set<string>();
	const personen = eingabe.map((p) => {
		let id = p.id && bekannt.has(p.id) && !vergeben.has(p.id) ? p.id : neuePersonId();
		while (vergeben.has(id)) id = neuePersonId();
		vergeben.add(id);
		return { id, name: p.name };
	});
	const entfernt = bisher.map((p) => p.id).filter((id) => !vergeben.has(id));
	return { personen, entfernt };
}

/** Wendet die Änderungen auf die bisherigen Bewertungen an. Unbekannte Personen → Fehler. */
export function bewertungenAnwenden(
	bisher: Bewertung[],
	aenderungen: Record<string, Urteil | null>,
	personen: Person[]
): Bewertung[] | null {
	const gueltig = new Set(personen.map((p) => p.id));
	if (Object.keys(aenderungen).some((id) => !gueltig.has(id))) return null;
	const neu = new Map(bisher.filter((r) => gueltig.has(r.personId)).map((r) => [r.personId, r.urteil]));
	for (const [id, urteil] of Object.entries(aenderungen)) {
		if (urteil === null) neu.delete(id);
		else neu.set(id, urteil);
	}
	return [...neu].map(([personId, urteil]) => ({ personId, urteil }));
}
