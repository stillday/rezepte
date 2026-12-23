import type { PageServerLoad } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Pantry } from '$lib/server/models/Pantry';
import { resolveHouseholdId } from '$lib/server/household';
import { artikelMitStandard, quellenFuerArtikel } from '$lib/server/vorrat';
import { preiseFuerVorrat } from '$lib/server/preise';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);

	const pantry = await Pantry.findOne({ householdId }).lean();
	const items = (pantry?.items ?? []).map(artikelMitStandard);
	const quellen = await quellenFuerArtikel(householdId, [...new Set(items.map((i: { key: string }) => i.key))] as string[]);
	const preise = await preiseFuerVorrat(householdId, items);
	return { items, quellen: Object.fromEntries(quellen), preise };
};
