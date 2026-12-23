import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Pantry } from '$lib/server/models/Pantry';
import { resolveHouseholdId } from '$lib/server/household';
import { artikelMitStandard, entferneVorratsArtikel, upsertVorrat } from '$lib/server/vorrat';
import { PantryPostIn, PantryPutIn } from '$lib/server/vorratInput';
import { normalisiereName } from '$lib/pantry';

async function haushalt(event: Parameters<RequestHandler>[0]) {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	return resolveHouseholdId(session.user.id, session.user.name);
}

/** Vorrat mit Füllstand; Altdaten bekommen Standardwerte (voll, nie geprüft). */
export const GET: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const pantry = await Pantry.findOne({ householdId }).lean();
	return json({ items: (pantry?.items ?? []).map(artikelMitStandard) });
};

/** Artikel anlegen oder ändern (einzeln oder {items:[…]}); nur gesendete Felder ändern sich. */
export const POST: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const eingabe = PantryPostIn.safeParse(await event.request.json().catch(() => null));
	if (!eingabe.success) throw error(400, 'Ungültige Vorratsdaten');
	try {
		const n = await upsertVorrat(householdId, eingabe.data);
		return json({ ok: true, gespeichert: n });
	} catch {
		throw error(503, 'Vorrat gerade nicht speicherbar, bitte erneut versuchen');
	}
};

/** Ersetzt den ganzen Vorrat (alter Weg, jetzt mit Prüfung). Doppelte Namen werden zusammengeführt. */
export const PUT: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const eingabe = PantryPutIn.safeParse(await event.request.json().catch(() => null));
	if (!eingabe.success) throw error(400, 'Ungültige Vorratsdaten');

	const alt = await Pantry.findOne({ householdId }).lean();
	const geprueftVorher = new Map<string, Date | undefined>(
		(alt?.items ?? []).map((i: { name: string; checkedAt?: Date }) => [normalisiereName(i.name), i.checkedAt])
	);
	const preisKeysVorher = new Map<string, string[] | undefined>(
		(alt?.items ?? []).map((i: { name: string; priceKeys?: string[] }) => [normalisiereName(i.name), i.priceKeys])
	);
	const nachKey = new Map<string, Record<string, unknown>>();
	for (const i of eingabe.data.items) {
		const key = normalisiereName(i.name);
		if (!key) continue;
		nachKey.set(key, {
			...i,
			checkedAt: i.checkedAt ?? geprueftVorher.get(key),
			priceKeys: i.priceKeys ?? preisKeysVorher.get(key)
		});
	}
	await Pantry.findOneAndUpdate({ householdId }, { $set: { items: [...nachKey.values()] } }, { upsert: true });
	return json({ ok: true });
};

/** Artikel entfernen: DELETE /api/pantry?key=<normalisierter Name> oder ?name=<Name>. */
export const DELETE: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const roh = event.url.searchParams.get('key') ?? event.url.searchParams.get('name') ?? '';
	const key = normalisiereName(roh);
	if (!key) throw error(400, 'key oder name fehlt');
	const entfernt = await entferneVorratsArtikel(householdId, key);
	if (!entfernt) throw error(404, 'Artikel nicht gefunden');
	return json({ ok: true });
};
