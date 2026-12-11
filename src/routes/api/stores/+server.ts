import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Store } from '$lib/server/models/Store';
import { resolveHouseholdId } from '$lib/server/household';
import { StoreIn } from '$lib/server/vorratInput';
import { normalisiereName } from '$lib/pantry';
import { storeAlsJson } from '$lib/server/vorrat';

async function haushalt(event: Parameters<RequestHandler>[0]) {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	return resolveHouseholdId(session.user.id, session.user.name);
}

export const GET: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const shops = await Store.find({ householdId }).sort({ type: 1, name: 1 }).lean();
	return json(shops.map(storeAlsJson));
};

export const POST: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const daten = StoreIn.safeParse(await event.request.json().catch(() => null));
	if (!daten.success) throw error(400, 'Ungültige Shop-Daten');
	const nameKey = normalisiereName(daten.data.name);
	if (!nameKey) throw error(400, 'Name fehlt');
	try {
		const shop = await Store.create({ ...daten.data, nameKey, householdId });
		return json(storeAlsJson(shop), { status: 201 });
	} catch (err) {
		if ((err as { code?: number }).code === 11000) throw error(409, 'Diesen Shop gibt es schon');
		throw err;
	}
};
