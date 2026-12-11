import type { PageServerLoad } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Store } from '$lib/server/models/Store';
import { Source } from '$lib/server/models/Source';
import { resolveHouseholdId } from '$lib/server/household';
import { quelleAlsJson, storeAlsJson } from '$lib/server/vorrat';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);
	const [shops, quellen] = await Promise.all([
		Store.find({ householdId }).sort({ type: 1, name: 1 }).lean(),
		Source.find({ householdId }).sort({ itemKey: 1 }).limit(5000).lean()
	]);
	return { shops: shops.map(storeAlsJson), quellen: quellen.map(quelleAlsJson) };
};
