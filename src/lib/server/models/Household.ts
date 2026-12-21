import mongoose from 'mongoose';

// Wer im Haushalt mitisst (für „wem schmeckt's“) — eigene Liste, unabhängig von den Konten.
const PersonSchema = new mongoose.Schema(
	{
		id: { type: String, required: true },
		name: { type: String, required: true }
	},
	{ _id: false }
);

const HouseholdSchema = new mongoose.Schema(
	{
		name: { type: String, required: true },
		ownerUserId: { type: String, required: true },
		inviteCode: { type: String, required: true, unique: true },
		personen: { type: [PersonSchema], default: undefined }
	},
	{ timestamps: true }
);

export const Household = mongoose.models.Household || mongoose.model('Household', HouseholdSchema);
