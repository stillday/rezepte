import { beforeEach, describe, expect, it, vi } from 'vitest';

// Kleiner Speicher statt MongoDB: genau die Aufrufe, die der Endpunkt benutzt
const { rezepte, haushalte } = vi.hoisted(() => ({
	rezepte: new Map<string, any>(),
	haushalte: new Map<string, string>()
}));
vi.mock('$lib/server/mongoose', () => ({ connectMongoose: async () => {} }));
vi.mock('$lib/server/household', () => ({
	resolveHouseholdId: async (userId: string) => haushalte.get(userId),
	getPersonen: async (householdId: string) =>
		householdId === 'h-jan' ? [{ id: 'tristan1', name: 'Tristan' }, { id: 'finnFINN', name: 'Finn' }] : []
}));
vi.mock('$lib/server/models/Recipe', () => {
	const finde = (f: any) => {
		const r = rezepte.get(String(f._id));
		return r && r.householdId === f.householdId ? r : null;
	};
	const kette = (wert: () => any) => ({ select: () => ({ lean: async () => structuredClone(wert()) }) });
	return {
		Recipe: {
			findOne: (f: any) => kette(() => finde(f)),
			findOneAndUpdate: (f: any, u: any) =>
				kette(() => {
					const r = finde(f);
					if (r) Object.assign(r, u.$set);
					return r;
				})
		}
	};
});

const { PUT } = await import('./+server');

const RID = 'a'.repeat(24);
const aufruf = async (userId: string | null, body: unknown, id = RID) => {
	const event = {
		params: { id },
		locals: { auth: async () => (userId ? { user: { id: userId, name: 'x' } } : null) },
		request: new Request('http://x', { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body) })
	} as any;
	try {
		const res = await PUT(event);
		return { status: res.status, body: await res.json() };
	} catch (e: any) {
		return { status: e.status as number, body: e.body };
	}
};

beforeEach(() => {
	rezepte.clear();
	haushalte.clear();
	haushalte.set('u-jan', 'h-jan');
	haushalte.set('u-fremd', 'h-fremd');
	rezepte.set(RID, { householdId: 'h-jan', title: 'Nudeln', ratings: [{ personId: 'finnFINN', urteil: 'nicht' }] });
});

describe('PUT /api/recipes/[id]/bewertung', () => {
	it('setzt Favorit und Urteile im eigenen Haushalt', async () => {
		const a = await aufruf('u-jan', { favorite: true, ratings: { tristan1: 'gut' } });
		expect(a.status).toBe(200);
		expect(a.body.favorite).toBe(true);
		expect(a.body.ratings).toEqual([
			{ personId: 'finnFINN', urteil: 'nicht' },
			{ personId: 'tristan1', urteil: 'gut' }
		]);
		expect(rezepte.get(RID).title).toBe('Nudeln');
	});
	it('nimmt eine Bewertung mit null zurück', async () => {
		const a = await aufruf('u-jan', { ratings: { finnFINN: null } });
		expect(a.body.ratings).toEqual([]);
	});
	it('fremder Haushalt bekommt 404 und ändert nichts', async () => {
		const a = await aufruf('u-fremd', { favorite: true });
		expect(a.status).toBe(404);
		expect(rezepte.get(RID).favorite).toBeUndefined();
	});
	it('ohne Anmeldung 401', async () => {
		expect((await aufruf(null, { favorite: true })).status).toBe(401);
	});
	it('ungültige Eingaben ergeben 400', async () => {
		expect((await aufruf('u-jan', { ratings: { fremd123: 'gut' } })).status).toBe(400);
		expect((await aufruf('u-jan', { ratings: { tristan1: 'lecker' } })).status).toBe(400);
		expect((await aufruf('u-jan', { title: 'Hack' })).status).toBe(400);
		expect((await aufruf('u-jan', 'kein json')).status).toBe(400);
		expect((await aufruf('u-jan', { favorite: true }, 'kaputt')).status).toBe(400);
	});
});
