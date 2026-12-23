/**
 * Zod-Prüfung für Vorrat, Shops und Bezugsquellen (auch von Mira, deren Daten aus Fotos und Webseiten stammen).
 * Nur bekannte Felder, feste Höchstlängen, Preis als ganze Cent. Unbekannte Felder werden verworfen.
 */
import { z } from 'zod';
import { CATEGORIES, LEVELS, STORE_TYPES, normalisiereName } from '$lib/pantry';

// eslint-disable-next-line no-control-regex
const STEUER = /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g;

export const saubern = (v: unknown) => (typeof v === 'string' ? v.replace(STEUER, ' ').replace(/\s+/g, ' ').trim() : v);

const kurz = (max: number) => z.preprocess(saubern, z.string().max(max));
const pflicht = (max: number) => z.preprocess(saubern, z.string().min(1).max(max));

const datum = z.preprocess(
	(v) => (typeof v === 'string' || v instanceof Date ? new Date(v) : v),
	z.date().min(new Date('2000-01-01')).max(new Date('2100-01-01'))
);

export const PantryItemIn = z.object({
	name: pflicht(100),
	category: z.enum(CATEGORIES).optional(),
	level: z.enum(LEVELS).optional(),
	checkedAt: datum.optional(),
	note: kurz(200).optional(),
	// Bon-Namen (oder Artikelschlüssel), deren Preise zu diesem Artikel gehören
	priceKeys: z.array(pflicht(80).transform(normalisiereName)).max(10).optional()
});
export type PantryItemInput = z.infer<typeof PantryItemIn>;

export const PantryPostIn = z.union([
	PantryItemIn.transform((i) => [i]),
	z.object({ items: z.array(PantryItemIn).min(1).max(200) }).transform((o) => o.items)
]);

export const PantryPutIn = z.object({ items: z.array(PantryItemIn).max(500) });

export const StoreIn = z.object({
	name: pflicht(80),
	type: z.enum(STORE_TYPES).optional(),
	note: kurz(500).optional()
});
export const StoreUpdateIn = StoreIn.partial();

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const SourceIn = z
	.object({
		itemName: pflicht(100),
		storeId: objectId.optional(),
		storeName: pflicht(80).optional(),
		product: kurz(150).optional(),
		brand: kurz(80).optional(),
		priceCents: z.number().int().min(0).max(1_000_000).nullable().optional(),
		unit: kurz(60).optional(),
		seenAt: datum.optional(),
		available: z.boolean().optional(),
		shelf: kurz(150).optional()
	})
	.refine((s) => s.storeId || s.storeName, { message: 'storeId oder storeName nötig' });
export type SourceInput = z.infer<typeof SourceIn>;

export const SourcePostIn = z.union([
	SourceIn.transform((i) => [i]),
	z.object({ sources: z.array(SourceIn).min(1).max(500) }).transform((o) => o.sources)
]);

export const SourceUpdateIn = z.object({
	itemName: pflicht(100).optional(),
	product: kurz(150).optional(),
	brand: kurz(80).optional(),
	priceCents: z.number().int().min(0).max(1_000_000).nullable().optional(),
	unit: kurz(60).optional(),
	seenAt: datum.optional(),
	available: z.boolean().optional(),
	shelf: kurz(150).optional()
});

export { objectId };
