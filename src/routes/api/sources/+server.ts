import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Source } from '$lib/server/models/Source';
import { resolveHouseholdId } from '$lib/server/household';
import { quelleAlsJson, upsertQuellen } from '$lib/server/vorrat';
import { SourcePostIn, objectId } from '$lib/server/vorratInput';
import { normalisiereName } from '$lib/pantry';

async function haushalt(event: Parameters<RequestHandler>[0]) {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	return resolveHouseholdId(session.user.id, session.user.name);
}

/** Bezugsquellen des Haushalts. Filter: ?item=<Artikelname> (normalisiert verglichen), ?storeId=<id>. */
export const GET: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const filter: Record<string, unknown> = { householdId };
	const item = event.url.searchParams.get('item');
	if (item) filter.itemKey = normalisiereName(item);
	const storeId = event.url.searchParams.get('storeId');
	if (storeId) {
		if (!objectId.safeParse(storeId).success) throw error(400, 'Ungültige storeId');
		filter.storeId = storeId;
	}
	const quellen = await Source.find(filter).sort({ itemKey: 1 }).limit(5000).lean();
	return json(quellen.map(quelleAlsJson));
};

/** Bezugsquelle(n) anlegen oder aktualisieren (ein Eintrag je Artikel und Shop). Shop per storeId oder storeName. */
export const POST: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const daten = SourcePostIn.safeParse(await event.request.json().catch(() => null));
	if (!daten.success) throw error(400, 'Ungültige Bezugsquellen-Daten');
	const r = await upsertQuellen(householdId, daten.data);
	if (r.gespeichert === 0) throw error(400, r.fehler.slice(0, 3).join('; ') || 'Nichts zu speichern');
	return json(r, { status: 201 });
};
