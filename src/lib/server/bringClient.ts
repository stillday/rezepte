/** Kleiner Client für die Bring!-Schnittstelle. Nur das, was die App braucht. */
const BASIS = 'https://api.getbring.com/rest/v2';
// Öffentlicher Schlüssel der Bring!-Web-App, kein Geheimnis
const KOPF = {
	'X-BRING-API-KEY': 'cof4Nc6D8saplXjE3h3HXqHH8m7VU2i1Gs0g85Sp',
	'X-BRING-CLIENT': 'webApp',
	'X-BRING-CLIENT-SOURCE': 'webApp',
	'X-BRING-COUNTRY': 'DE'
};

export interface BringTokens {
	uuid: string;
	access: string;
	refresh: string;
	/** Ablauf des Zugriffs-Tokens, ms seit 1970 */
	bis: number;
}
export interface BringListe {
	listUuid: string;
	name: string;
}

/** Bring! nimmt die Anmeldung nicht (mehr) an: falsches Passwort oder Token abgelaufen. */
export class BringAbgelehnt extends Error {}

async function ruf(pfad: string, init: RequestInit): Promise<Response> {
	const r = await fetch(`${BASIS}/${pfad}`, { ...init, signal: AbortSignal.timeout(10_000), redirect: 'error' });
	if (r.status === 401 || r.status === 403) throw new BringAbgelehnt('Bring! lehnt die Anmeldung ab');
	return r;
}

const bisAus = (sekunden: unknown) => Date.now() + Math.max(60, (Number(sekunden) || 3600) - 300) * 1000;

export async function bringLogin(email: string, passwort: string): Promise<BringTokens> {
	const r = await ruf('bringauth', { method: 'POST', headers: KOPF, body: new URLSearchParams({ email, password: passwort }) });
	if (r.status === 400) throw new BringAbgelehnt('E-Mail oder Passwort falsch');
	if (!r.ok) throw new Error(`Bring! antwortet mit ${r.status}`);
	const d = await r.json();
	if (!d?.uuid || !d?.access_token || !d?.refresh_token) throw new Error('Unerwartete Antwort von Bring!');
	return { uuid: d.uuid, access: d.access_token, refresh: d.refresh_token, bis: bisAus(d.expires_in) };
}

export async function bringErneuern(t: BringTokens): Promise<BringTokens> {
	const r = await ruf('bringauth/token', {
		method: 'POST',
		headers: KOPF,
		body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh })
	});
	if (r.status === 400) throw new BringAbgelehnt('Bring!-Anmeldung abgelaufen');
	if (!r.ok) throw new Error(`Bring! antwortet mit ${r.status}`);
	const d = await r.json();
	if (!d?.access_token) throw new Error('Unerwartete Antwort von Bring!');
	return { uuid: t.uuid, access: d.access_token, refresh: d.refresh_token || t.refresh, bis: bisAus(d.expires_in) };
}

const angemeldet = (t: BringTokens) => ({ ...KOPF, 'X-BRING-USER-UUID': t.uuid, Authorization: `Bearer ${t.access}` });

export async function bringListen(t: BringTokens): Promise<BringListe[]> {
	const r = await ruf(`bringusers/${encodeURIComponent(t.uuid)}/lists`, { headers: angemeldet(t) });
	if (!r.ok) throw new Error(`Bring! antwortet mit ${r.status}`);
	const d = await r.json();
	return (Array.isArray(d?.lists) ? d.lists : []).map((l: BringListe) => ({ listUuid: String(l.listUuid), name: String(l.name ?? 'Liste') }));
}

export async function bringEintragen(t: BringTokens, listUuid: string, name: string, angabe: string): Promise<void> {
	const r = await ruf(`bringlists/${encodeURIComponent(listUuid)}`, {
		method: 'PUT',
		headers: angemeldet(t),
		body: new URLSearchParams({ purchase: name, recently: '', specification: angabe, remove: '', sender: 'null' })
	});
	if (!r.ok) throw new Error(`Bring! antwortet mit ${r.status}`);
}
