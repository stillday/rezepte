import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { resolveHouseholdId } from '$lib/server/household';
import { ladeBeobachtungen } from '$lib/server/preise';
import { preisArtikel, sucheArtikel, zusammenfassung } from '$lib/preise';

/** Preisverlauf je Artikel. Filter: ?q=<Wort im Bon-Namen>. Die Zusammenfassung gilt immer für alle Daten. */
export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const q = (event.url.searchParams.get('q') ?? '').slice(0, 80);
	const beobachtungen = await ladeBeobachtungen(householdId);
	const artikel = preisArtikel(beobachtungen);
	return json({ zusammenfassung: zusammenfassung(beobachtungen, artikel), artikel: sucheArtikel(artikel, q) });
};
