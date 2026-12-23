import type { PageServerLoad } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { resolveHouseholdId } from '$lib/server/household';
import { ladeBeobachtungen } from '$lib/server/preise';
import { preisArtikel, zusammenfassung } from '$lib/preise';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);
	const beobachtungen = await ladeBeobachtungen(householdId);
	const artikel = preisArtikel(beobachtungen);
	return {
		artikel,
		summe: zusammenfassung(beobachtungen, artikel),
		suchwort: (event.url.searchParams.get('q') ?? '').slice(0, 80)
	};
};
