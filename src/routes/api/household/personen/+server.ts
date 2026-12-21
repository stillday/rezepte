import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { resolveHouseholdId, getPersonen, setPersonen } from '$lib/server/household';
import { PersonenIn } from '$lib/server/bewertungInput';

// Wer im Haushalt mitisst. Lesen darf auch Mira; ändern nur angemeldete Mitglieder (nicht Mira,
// weil Entfernen einer Person deren Bewertungen löscht).
export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	return json({ personen: await getPersonen(householdId) });
};

export const PUT: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	const body = await event.request.json().catch(() => null);
	const eingabe = PersonenIn.safeParse(body);
	if (!eingabe.success) throw error(400, 'Ungültige Personenliste');

	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	return json({ personen: await setPersonen(householdId, eingabe.data.personen) });
};
