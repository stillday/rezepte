import mongoose from 'mongoose';
import { STORE_TYPES } from '$lib/pantry';

// Eine Bezugsquelle des Haushalts: Laden, Lieferdienst oder Versand (z. B. „Spar Seestadt“, „gurkerl“, „Amazon“).
const StoreSchema = new mongoose.Schema(
	{
		householdId: { type: String, required: true, index: true },
		name: { type: String, required: true },
		nameKey: { type: String, required: true },
		type: { type: String, enum: [...STORE_TYPES], default: 'markt' },
		note: { type: String, default: '' }
	},
	{ timestamps: true }
);
StoreSchema.index({ householdId: 1, nameKey: 1 }, { unique: true });

export const Store = mongoose.models.Store || mongoose.model('Store', StoreSchema);
