import mongoose from 'mongoose';
import { CATEGORIES, LEVELS } from '$lib/pantry';

// Abwärtskompatibel: Altdaten haben nur name + category (spice|oil|basic). Neue Felder haben Standardwerte;
// `checkedAt` fehlt bei Altdaten und gilt dann als „nie geprüft“.
const PantryItemSchema = new mongoose.Schema({
	name: { type: String, required: true },
	category: {
		type: String,
		enum: [...CATEGORIES],
		default: 'basic'
	},
	level: { type: String, enum: [...LEVELS], default: 'voll' },
	checkedAt: { type: Date },
	note: { type: String },
	// Artikelschlüssel aus dem Preisverlauf, die zu diesem Vorratsartikel gehören
	priceKeys: { type: [String], default: undefined }
}, { _id: false });

const PantrySchema = new mongoose.Schema({
	// Ein gemeinsamer Vorrat pro Haushalt (nicht mehr pro Nutzer).
	householdId: { type: String, required: true, unique: true },
	items: { type: [PantryItemSchema], default: [] }
}, { timestamps: true });

export const Pantry = mongoose.models.Pantry || mongoose.model('Pantry', PantrySchema);
