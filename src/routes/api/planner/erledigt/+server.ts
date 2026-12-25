import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { WeekPlan } from '$lib/server/models/WeekPlan';
import { resolveHouseholdId } from '$lib/server/household';
import { ErledigtIn } from '$lib/server/planerInput';
import { wocheVon } from '$lib/planer';

/** Hakt ein Gericht des Wochenplans für die laufende Woche ab oder macht es wieder offen. */
export const POST: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');

	const body = ErledigtIn.safeParse(await event.request.json().catch(() => null));
	if (!body.success) throw error(400, 'Ungültige Eingabe');
	const { day, recipeId, erledigt } = body.data;

	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const woche = wocheVon();
	const treffer = await WeekPlan.findOneAndUpdate(
		{ householdId, slots: { $elemMatch: { day, recipeId } } },
		erledigt ? { $set: { 'slots.$.doneWeek': woche } } : { $unset: { 'slots.$.doneWeek': 1 } }
	);
	if (!treffer) throw error(404, 'Gericht steht nicht im Wochenplan');
	return json({ ok: true, woche, erledigt });
};
