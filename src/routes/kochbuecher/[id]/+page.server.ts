import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Cookbook } from '$lib/server/models/Cookbook';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId } from '$lib/server/household';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	if (!isValidObjectId(event.params.id)) throw error(404, 'Kochbuch nicht gefunden');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);
	const buch = await Cookbook.findOne({ _id: event.params.id, householdId }).lean();
	if (!buch) throw error(404, 'Kochbuch nicht gefunden');
	const rezepte = await Recipe.find({ householdId, cookbookId: event.params.id })
		.select('title cookbookPage')
		.sort({ cookbookPage: 1, title: 1 })
		.lean();
	return {
		buch: {
			id: buch._id.toString(),
			title: buch.title as string,
			author: (buch.author as string) ?? '',
			publisher: (buch.publisher as string) ?? '',
			category: (buch.category as string) ?? '',
			notes: (buch.notes as string) ?? '',
			index: ((buch.index ?? []) as { title: string; page?: number; chapter?: string }[]).map((e) => ({
				title: e.title,
				page: e.page ?? null,
				chapter: e.chapter ?? ''
			}))
		},
		rezepte: rezepte.map((r) => ({ id: r._id.toString(), title: r.title as string, page: (r.cookbookPage as number) ?? null }))
	};
};
