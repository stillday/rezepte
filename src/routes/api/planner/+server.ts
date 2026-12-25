import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { WeekPlan } from '$lib/server/models/WeekPlan';
import { resolveHouseholdId } from '$lib/server/household';
import { PlanIn } from '$lib/server/planerInput';
import { behalteHaken, wocheVon, type GespeicherterSlot } from '$lib/planer';
import { Recipe } from '$lib/server/models/Recipe';
import { isValidObjectId } from 'mongoose';

function sanitizeSlots(input: unknown): GespeicherterSlot[] {
	if (!Array.isArray(input)) return [];
	const out: GespeicherterSlot[] = [];
	for (const raw of input as { day?: unknown; recipeId?: unknown; doneWeek?: unknown }[]) {
		const day = raw?.day;
		const recipeId = raw?.recipeId;
		if (typeof recipeId === 'string' && isValidObjectId(recipeId) && typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6) {
			out.push({ day, recipeId, ...(typeof raw.doneWeek === 'string' ? { doneWeek: raw.doneWeek } : {}) });
		}
	}
	return out.slice(0, 50);
}

export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');

	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const plan = await WeekPlan.findOne({ householdId }).lean();
	const slots = sanitizeSlots(plan?.slots ?? []);
	// Titel und Haken für Anzeigen außerhalb der App (Dashboard, Handy).
	const rezepte = await Recipe.find({ _id: { $in: slots.map((s) => s.recipeId) }, householdId }).select('title').lean();
	const titel = new Map(rezepte.map((r) => [r._id.toString(), r.title as string]));
	const woche = wocheVon();
	return json({
		woche,
		slots: slots.map(({ day, recipeId, doneWeek }) => ({ day, recipeId, title: titel.get(recipeId) ?? null, erledigt: doneWeek === woche }))
	});
};

export const PUT: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');

	const body = PlanIn.safeParse(await event.request.json().catch(() => null));
	if (!body.success) throw error(400, 'Ungültiger Wochenplan');
	const { slots } = body.data;

	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const alt = await WeekPlan.findOne({ householdId }).lean();
	await WeekPlan.findOneAndUpdate({ householdId }, { $set: { slots: behalteHaken(slots, sanitizeSlots(alt?.slots ?? [])) } }, { upsert: true });

	return json({ ok: true });
};
