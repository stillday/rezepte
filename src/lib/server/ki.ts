import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import { istBesitzer, type Nutzer } from './besitzer';
import { entschluesseln, verschluesseln } from './geheim';
import { Verbindung } from './models/Verbindung';
import { KI_ANBIETER, type KiAnbieter } from '$lib/verbindungen';

export interface Ki {
	anbieter: KiAnbieter;
	schluessel: string;
	modell: string;
}
export interface Bild {
	base64: string;
	mimeType: string;
}

const KEINE_KI = 'Dafür brauchst du einen eigenen KI-Schlüssel. Trag ihn unter „Verbindungen“ ein.';
export const istAnbieter = (a: unknown): a is KiAnbieter => typeof a === 'string' && Object.hasOwn(KI_ANBIETER, a);

/** Feste Adressen je Anbieter: Nutzer können keinen eigenen Server angeben (sonst SSRF). */
const ZIEL: Record<KiAnbieter, { modelle: string; kopf: (s: string) => Record<string, string> }> = {
	gemini: { modelle: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', kopf: (s) => ({ 'x-goog-api-key': s }) },
	openai: { modelle: 'https://api.openai.com/v1/models', kopf: (s) => ({ Authorization: `Bearer ${s}` }) },
	anthropic: { modelle: 'https://api.anthropic.com/v1/models?limit=100', kopf: (s) => ({ 'x-api-key': s, 'anthropic-version': '2023-06-01' }) }
};

async function ruf(url: string, anbieter: KiAnbieter, schluessel: string, body?: unknown): Promise<any> {
	const r = await fetch(url, {
		method: body ? 'POST' : 'GET',
		headers: { ...ZIEL[anbieter].kopf(schluessel), ...(body ? { 'content-type': 'application/json' } : {}) },
		body: body ? JSON.stringify(body) : undefined,
		signal: AbortSignal.timeout(body ? 60_000 : 10_000),
		redirect: 'error'
	});
	if (r.ok) return r.json();
	const name = KI_ANBIETER[anbieter].name;
	const text = (await r.text()).slice(0, 2000);
	// Google meldet einen falschen Schlüssel als 400
	if (r.status === 401 || r.status === 403 || (r.status === 400 && /API_KEY_INVALID|API key not valid/i.test(text))) throw error(400, `${name} lehnt den Schlüssel ab.`);
	if (r.status === 429) throw error(429, `Limit oder Guthaben bei ${name} aufgebraucht.`);
	if (r.status === 404) throw error(400, `Das gewählte Modell gibt es bei ${name} nicht mehr. Bitte unter „Verbindungen“ ein anderes wählen.`);
	throw error(502, `${name} antwortet gerade nicht richtig (${r.status}).`);
}

/** Prüft den Schlüssel beim Anbieter und liefert die passenden Modelle, bestes Standardmodell zuerst. */
export async function kiModelle(anbieter: KiAnbieter, schluessel: string): Promise<string[]> {
	const d = await ruf(ZIEL[anbieter].modelle, anbieter, schluessel);
	let ids: string[];
	let standard: string | undefined;
	if (anbieter === 'gemini') {
		ids = (d.models ?? [])
			.filter((m: any) => m.supportedGenerationMethods?.includes('generateContent'))
			.map((m: any) => String(m.name).replace(/^models\//, ''))
			.filter((i: string) => i.startsWith('gemini-') && !/image|tts|audio|live|embedding|robotics|computer/.test(i));
		standard = ids.find((i) => i === 'gemini-2.5-flash') ?? ids.find((i) => /flash$/.test(i));
	} else if (anbieter === 'openai') {
		ids = [...(d.data ?? [])]
			.sort((a: any, b: any) => (b.created ?? 0) - (a.created ?? 0))
			.map((m: any) => String(m.id))
			.filter((i) => /^gpt-/.test(i) && !/audio|realtime|image|tts|transcribe|search|instruct|codex|gpt-3/.test(i));
		standard = ids.find((i) => /mini$/.test(i));
	} else {
		ids = (d.data ?? []).map((m: any) => String(m.id));
		standard = ids.find((i) => i.includes('haiku'));
	}
	if (ids.length === 0) throw error(400, `Mit diesem Schlüssel ist bei ${KI_ANBIETER[anbieter].name} kein passendes Modell verfügbar.`);
	return standard ? [standard, ...ids.filter((i) => i !== standard)] : ids;
}

/** Eigener Schlüssel zuerst. Der Schlüssel der App gilt nur für den Betreiber. */
export async function kiFuer(nutzer: Nutzer): Promise<Ki> {
	const v = await Verbindung.findOne({ userId: nutzer.id }, { ki: 1 }).lean<{ ki?: { anbieter: string; geheim: string; modell: string } }>();
	if (v?.ki && istAnbieter(v.ki.anbieter)) {
		const schluessel = entschluesseln(nutzer.id, 'ki', v.ki.geheim);
		if (!schluessel) throw error(409, 'Dein KI-Schlüssel ist nicht mehr lesbar. Bitte unter „Verbindungen“ neu eintragen.');
		return { anbieter: v.ki.anbieter, schluessel, modell: v.ki.modell };
	}
	if (istBesitzer(nutzer.email) && env.GEMINI_API_KEY) {
		return { anbieter: 'gemini', schluessel: env.GEMINI_API_KEY, modell: env.GEMINI_MODEL || 'gemini-2.5-flash' };
	}
	throw error(409, KEINE_KI);
}

export async function kiText(ki: Ki, prompt: string, bild?: Bild): Promise<string> {
	if (ki.anbieter === 'gemini') {
		const d = await ruf(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ki.modell)}:generateContent`, 'gemini', ki.schluessel, {
			contents: [{ role: 'user', parts: [{ text: prompt }, ...(bild ? [{ inlineData: { data: bild.base64, mimeType: bild.mimeType } }] : [])] }]
		});
		return (d.candidates?.[0]?.content?.parts ?? []).map((p: any) => (p.thought ? '' : (p.text ?? ''))).join('');
	}
	if (ki.anbieter === 'openai') {
		const d = await ruf('https://api.openai.com/v1/chat/completions', 'openai', ki.schluessel, {
			model: ki.modell,
			messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...(bild ? [{ type: 'image_url', image_url: { url: `data:${bild.mimeType};base64,${bild.base64}` } }] : [])] }]
		});
		return String(d.choices?.[0]?.message?.content ?? '');
	}
	const d = await ruf('https://api.anthropic.com/v1/messages', 'anthropic', ki.schluessel, {
		model: ki.modell,
		max_tokens: 8000,
		messages: [{ role: 'user', content: [...(bild ? [{ type: 'image', source: { type: 'base64', media_type: bild.mimeType, data: bild.base64 } }] : []), { type: 'text', text: prompt }] }]
	});
	return (d.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
}

export async function kiSpeichern(userId: string, anbieter: KiAnbieter, schluessel: string): Promise<void> {
	const [modell] = await kiModelle(anbieter, schluessel);
	const ki = { anbieter, geheim: verschluesseln(userId, 'ki', schluessel), endung: schluessel.slice(-4), modell };
	await Verbindung.updateOne({ userId }, { $set: { ki } }, { upsert: true });
}

async function eigeneKi(userId: string): Promise<Ki> {
	return kiFuer({ id: userId }); // ohne E-Mail: nie der Schlüssel des Betreibers
}

export async function eigeneKiModelle(userId: string): Promise<string[]> {
	const ki = await eigeneKi(userId);
	return kiModelle(ki.anbieter, ki.schluessel);
}

export async function kiModellWaehlen(userId: string, modell: string): Promise<void> {
	if (!(await eigeneKiModelle(userId)).includes(modell)) throw error(400, 'Dieses Modell gibt es mit deinem Schlüssel nicht.');
	await Verbindung.updateOne({ userId, ki: { $exists: true } }, { $set: { 'ki.modell': modell } });
}

export async function kiLoeschen(userId: string): Promise<void> {
	await Verbindung.updateOne({ userId }, { $unset: { ki: '' } });
}
