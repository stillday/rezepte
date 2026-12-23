import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { resolveHouseholdId } from '$lib/server/household';
import { artikelVerlauf } from '$lib/server/preise';

/** Einzelverlauf eines Artikels (itemKey = normalisierter Bon-Name) im eigenen Haushalt. */
export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	const { itemKey } = event.params;
	if (!/^[a-z0-9 ]{1,200}$/.test(itemKey)) throw error(400, 'Ungültiger Artikelschlüssel');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const verlauf = await artikelVerlauf(householdId, itemKey);
	if (!verlauf) throw error(404, 'Nicht gefunden');
	return json(verlauf);
};
