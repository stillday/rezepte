import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { resolveHouseholdId } from '$lib/server/household';
import { BonImportIn } from '$lib/server/preisInput';
import { importiereBons } from '$lib/server/preise';

/** Kassabons im Format `spar-bons/1` übernehmen. Ein erneuter Import legt nichts doppelt an. */
export const POST: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	const daten = BonImportIn.safeParse(await event.request.json().catch(() => null));
	if (!daten.success) throw error(400, 'Ungültige Bon-Daten');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	return json(await importiereBons(householdId, daten.data));
};
