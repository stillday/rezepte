#!/usr/bin/env node
// Mira-Werkzeug für die Rezepte-App (Bearer-Schlüssel, siehe src/lib/server/agentToken.ts).
// Schlüssel: ~/.config/rezepte/mira-token (Rechte 600). Ausgabe immer JSON.
//
//   node scripts/mira.mjs liste [suchwort]        Rezepte (Titel, id, Tags)
//   node scripts/mira.mjs zeige <id>              ein Rezept vollständig
//   node scripts/mira.mjs neu <datei.json>        Rezept anlegen (Felder wie in der App)
//   node scripts/mira.mjs import <url>            Rezept von einer Webseite lesen und anlegen
//   node scripts/mira.mjs plan                    Wochenplan (Tag 0 = Montag)
//   node scripts/mira.mjs plan-setzen <datei.json> Wochenplan ersetzen: {"slots":[{"day":0,"recipeId":"…"}]}
//   node scripts/mira.mjs einkauf                 Zutaten des Wochenplans an Bring! (Vorrat wird abgezogen)
//   node scripts/mira.mjs vorrat                  Vorrat lesen
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BASIS = process.env.REZEPTE_URL ?? 'https://rezepte.gilneas.at';
const DATEI = join(homedir(), '.config/rezepte/mira-token');

function schluessel() {
	const st = statSync(DATEI);
	if ((st.mode & 0o077) !== 0) throw new Error(`${DATEI} muss Rechte 600 haben`);
	return readFileSync(DATEI, 'utf8').trim();
}

async function api(methode, pfad, body) {
	const res = await fetch(BASIS + pfad, {
		method: methode,
		headers: { authorization: `Bearer ${schluessel()}`, ...(body ? { 'content-type': 'application/json' } : {}) },
		body: body ? JSON.stringify(body) : undefined,
		redirect: 'error'
	});
	const text = await res.text();
	if (!res.ok) throw new Error(`${methode} ${pfad}: ${res.status} ${text.slice(0, 200)}`);
	return text ? JSON.parse(text) : null;
}

const json = (pfad) => JSON.parse(readFileSync(pfad, 'utf8'));
const [befehl, arg] = process.argv.slice(2);
let aus;
switch (befehl) {
	case 'liste': {
		const r = await api('GET', '/api/recipes');
		const s = arg?.toLowerCase();
		aus = r
			.filter((x) => !s || JSON.stringify([x.title, x.tags, x.ingredients?.map((i) => i.name)]).toLowerCase().includes(s))
			.map((x) => ({ id: x.id, titel: x.title, tags: x.tags, portionen: x.servings, zeit: x.prepTime }));
		break;
	}
	case 'zeige': aus = await api('GET', `/api/recipes/${arg}`); break;
	case 'neu': aus = await api('POST', '/api/recipes', json(arg)); break;
	case 'import': {
		const roh = await api('POST', '/api/import/url', { url: arg });
		aus = await api('POST', '/api/recipes', roh);
		break;
	}
	case 'plan': aus = await api('GET', '/api/planner'); break;
	case 'plan-setzen': aus = await api('PUT', '/api/planner', json(arg)); break;
	case 'einkauf': aus = await api('POST', '/api/planner/shopping-list'); break;
	case 'vorrat': aus = await api('GET', '/api/pantry'); break;
	default:
		console.error('Befehle: liste [wort] | zeige <id> | neu <datei> | import <url> | plan | plan-setzen <datei> | einkauf | vorrat');
		process.exit(2);
}
console.log(JSON.stringify(aus, null, 2));
