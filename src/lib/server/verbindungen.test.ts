import { beforeEach, describe, expect, it, vi } from 'vitest';

const { env, db } = vi.hoisted(() => ({
	env: {
		AUTH_SECRET: 'test-geheimnis', MIRA_USER_EMAIL: 'Chef@example.test', BRING_EMAIL: 'chef@bring.test', BRING_PASSWORD: 'chef-pw',
		BRING_LIST_UUID: 'chef-liste', GEMINI_API_KEY: 'server-gemini-schluessel'
	} as Record<string, string>,
	db: new Map<string, any>()
}));
vi.mock('$env/dynamic/private', () => ({ env }));
// Kleiner Speicher statt MongoDB: genau die Aufrufe, die der Code benutzt
vi.mock('./models/Verbindung', () => ({
	Verbindung: {
		findOne: ({ userId }: any) => ({ lean: async () => structuredClone(db.get(userId) ?? null) }),
		updateOne: async (f: any, u: any, o?: any) => {
			const d = db.get(f.userId) ?? (o?.upsert ? {} : null);
			if (!d || (f['bring.geheim'] && d.bring?.geheim !== f['bring.geheim'])) return;
			for (const [k, v] of Object.entries(u.$set ?? {})) { const [a, b] = k.split('.'); if (b) d[a][b] = v; else d[a] = v; }
			for (const k of Object.keys(u.$unset ?? {})) delete d[k];
			db.set(f.userId, d);
		}
	}
}));

const { verschluesseln, entschluesseln } = await import('./geheim');
const { istBesitzer } = await import('./besitzer');
const { addIngredientsToBring, bringListeWaehlen, bringVerbinden } = await import('./bringSync');
const { kiFuer, kiSpeichern, kiText } = await import('./ki');

const chef = { id: 'u-chef', email: 'chef@example.test' };
const gast = { id: 'u-gast', email: 'gast@example.test' };
const zutaten = [{ name: 'Salz & Pfeffer', amount: '1', unit: 'TL' }];

let rufe: { url: string; method: string; auth: string; body: string }[] = [];
let abgelaufen = new Set<string>();
const antwort = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
beforeEach(() => {
	rufe = [];
	abgelaufen = new Set();
	db.clear();
	vi.stubGlobal('fetch', async (url: string, init: any = {}) => {
		const h = new Headers(init.headers);
		const auth = h.get('authorization') ?? h.get('x-goog-api-key') ?? h.get('x-api-key') ?? '';
		const body = String(init.body ?? '');
		rufe.push({ url: String(url), method: init.method ?? 'GET', auth, body });
		if (url.endsWith('/bringauth')) {
			const p = new URLSearchParams(body);
			const wer = p.get('email')!.split('@')[0];
			return p.get('password') === `${wer}-pw` ? antwort({ uuid: wer, access_token: `${wer}-1`, refresh_token: `${wer}-r`, expires_in: 600000 }) : antwort({}, 401);
		}
		if (url.endsWith('/bringauth/token')) return new URLSearchParams(body).get('refresh_token') === 'gast-r' ? antwort({ access_token: 'gast-2', refresh_token: 'gast-r2', expires_in: 600000 }) : antwort({}, 401);
		if (abgelaufen.has(auth)) return antwort({}, 401);
		if (url.endsWith('/lists')) return antwort({ lists: [{ listUuid: 'gast-liste', name: 'Zuhause' }, { listUuid: 'gast-2te', name: 'Party' }] });
		if (url.includes('/bringlists/')) return new Response(null, { status: 204 });
		if (url.includes('googleapis') && url.includes('/models?')) return auth === 'gast-schluessel-1234567890' ? antwort({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] }) : antwort({ error: { message: 'API key not valid' } }, 400);
		if (url.endsWith('openai.com/v1/models')) return antwort({ data: [{ id: 'gpt-x', created: 1 }, { id: 'gpt-x-mini', created: 2 }, { id: 'whisper-1', created: 3 }] });
		if (url.includes('/chat/completions')) return antwort({ choices: [{ message: { content: '{"title":"O"}' } }] });
		if (url.includes('anthropic.com/v1/models')) return antwort({ data: [{ id: 'claude-gross' }, { id: 'claude-haiku-x' }] });
		if (url.includes('/v1/messages')) return antwort({ content: [{ type: 'thinking', thinking: '…' }, { type: 'text', text: '{"title":"C"}' }] });
		if (url.includes(':generateContent')) return antwort({ candidates: [{ content: { parts: [{ text: '{"title":"G"}' }] } }] });
		throw new Error(`unerwartet: ${url}`);
	});
});

describe('Verschlüsselung', () => {
	it('geht nur mit demselben Nutzer und Zweck wieder auf', () => {
		const w = verschluesseln('a', 'ki', 'geheim');
		expect(w).not.toContain('geheim');
		expect(entschluesseln('a', 'ki', w)).toBe('geheim');
		expect(entschluesseln('b', 'ki', w)).toBeNull();
		expect(entschluesseln('a', 'bring', w)).toBeNull();
		expect(entschluesseln('a', 'ki', 'AAAA')).toBeNull();
	});
});

describe('Betreiber', () => {
	it('erkennt nur das eingetragene Konto; ohne Eintrag gibt es keinen', () => {
		expect(istBesitzer('CHEF@example.test')).toBe(true);
		expect(istBesitzer('gast@example.test')).toBe(false);
		expect(istBesitzer(undefined)).toBe(false);
		const alt = env.MIRA_USER_EMAIL;
		env.MIRA_USER_EMAIL = '';
		expect(istBesitzer('')).toBe(false);
		expect(istBesitzer(null)).toBe(false);
		env.MIRA_USER_EMAIL = alt;
	});
});

describe('Bring!', () => {
	it('Gast ohne eigenes Konto: 409 und kein einziger Aufruf bei Bring!', async () => {
		await expect(addIngredientsToBring(gast, zutaten, [])).rejects.toMatchObject({ status: 409 });
		expect(rufe).toEqual([]);
	});
	it('Betreiber schreibt weiter auf seine Liste', async () => {
		expect((await addIngredientsToBring(chef, zutaten, [])).added).toBe(1);
		const put = rufe.find((r) => r.method === 'PUT')!;
		expect(put.url).toContain('/chef-liste');
		expect(new URLSearchParams(put.body).get('purchase')).toBe('Salz & Pfeffer');
	});
	it('Gast schreibt nach dem Verbinden nur auf seine eigene Liste; Passwort und Token liegen nicht lesbar in der DB', async () => {
		await bringVerbinden(gast.id, 'gast@bring.test', 'gast-pw');
		expect(JSON.stringify(db.get(gast.id))).not.toMatch(/gast-pw|gast-1|gast-r/);
		await bringListeWaehlen(gast.id, 'gast-2te');
		await expect(bringListeWaehlen(gast.id, 'chef-liste')).rejects.toMatchObject({ status: 400 });
		rufe = [];
		await addIngredientsToBring(gast, zutaten, []);
		expect(rufe.map((r) => [r.url.split('/').pop(), r.auth])).toEqual([['gast-2te', 'Bearer gast-1']]);
	});
	it('falsches Passwort speichert nichts', async () => {
		await expect(bringVerbinden(gast.id, 'gast@bring.test', 'falsch')).rejects.toMatchObject({ status: 400 });
		expect(db.size).toBe(0);
	});
	it('erneuert einen abgelaufenen Token genau einmal, auch bei zwei gleichzeitigen Anfragen', async () => {
		await bringVerbinden(gast.id, 'gast@bring.test', 'gast-pw');
		abgelaufen.add('Bearer gast-1');
		rufe = [];
		await Promise.all([addIngredientsToBring(gast, zutaten, []), addIngredientsToBring(gast, zutaten, [])]);
		expect(rufe.filter((r) => r.url.endsWith('/token'))).toHaveLength(1);
		expect(rufe.filter((r) => r.auth === 'Bearer gast-2')).toHaveLength(2);
		rufe = [];
		await addIngredientsToBring(gast, zutaten, []);
		expect(rufe.map((r) => r.auth)).toEqual(['Bearer gast-2']);
	});
	it('ist auch der neue Token ungültig, wird zum Neu-Verbinden aufgefordert', async () => {
		await bringVerbinden(gast.id, 'gast@bring.test', 'gast-pw');
		abgelaufen.add('Bearer gast-1').add('Bearer gast-2');
		await expect(addIngredientsToBring(gast, zutaten, [])).rejects.toMatchObject({ status: 409 });
	});
});

describe('KI', () => {
	it('Server-Schlüssel gilt nur für den Betreiber', async () => {
		expect((await kiFuer(chef)).schluessel).toBe('server-gemini-schluessel');
		await expect(kiFuer(gast)).rejects.toMatchObject({ status: 409 });
		await expect(kiFuer({ id: chef.id })).rejects.toMatchObject({ status: 409 });
	});
	it('prüft den Schlüssel vor dem Speichern und legt ihn nur verschlüsselt ab', async () => {
		await expect(kiSpeichern(gast.id, 'gemini', 'falscher-schluessel-000000')).rejects.toMatchObject({ status: 400 });
		expect(db.size).toBe(0);
		await kiSpeichern(gast.id, 'gemini', 'gast-schluessel-1234567890');
		expect(JSON.stringify(db.get(gast.id))).not.toContain('gast-schluessel');
		expect(await kiFuer(gast)).toEqual({ anbieter: 'gemini', schluessel: 'gast-schluessel-1234567890', modell: 'gemini-2.5-flash' });
	});
	it.each([['openai', 'gpt-x-mini', 'O'], ['anthropic', 'claude-haiku-x', 'C']] as const)('%s: wählt ein Standardmodell und liefert Text, auch mit Bild', async (anbieter, modell, titel) => {
		await kiSpeichern(gast.id, anbieter, 'eigener-schluessel-9876543210');
		const ki = await kiFuer(gast);
		expect(ki.modell).toBe(modell);
		expect(await kiText(ki, 'Lies', { base64: 'QUJD', mimeType: 'image/jpeg' })).toBe(`{"title":"${titel}"}`);
		expect(rufe.at(-1)!.auth).toContain('eigener-schluessel');
		expect(rufe.at(-1)!.body).toContain('QUJD');
		expect(rufe.some((r) => r.auth.includes('server-gemini'))).toBe(false);
	});
});
