import type { PageServerLoad } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Cookbook } from '$lib/server/models/Cookbook';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId } from '$lib/server/household';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);
	const [buecher, verknuepft] = await Promise.all([
		Cookbook.aggregate([
			{ $match: { householdId } },
			{ $project: { title: 1, author: 1, publisher: 1, category: 1, eintraege: { $size: '$index' } } },
			{ $sort: { category: 1, title: 1 } }
		]),
		Recipe.aggregate([
			{ $match: { householdId, cookbookId: { $exists: true, $ne: null } } },
			{ $group: { _id: '$cookbookId', n: { $sum: 1 } } }
		])
	]);
	const rezepte = new Map(verknuepft.map((v) => [v._id as string, v.n as number]));
	return {
		buecher: buecher.map((b) => ({
			id: b._id.toString(),
			title: b.title as string,
			author: (b.author as string) ?? '',
			publisher: (b.publisher as string) ?? '',
			category: (b.category as string) || 'Ohne Kategorie',
			eintraege: b.eintraege as number,
			rezepte: rezepte.get(b._id.toString()) ?? 0
		}))
	};
};
