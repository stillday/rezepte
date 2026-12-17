import { json, error, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import dnsp from 'node:dns/promises';
import dns from 'node:dns';
import net from 'node:net';
import { fetch as undiciFetch, Agent, buildConnector } from 'undici';
import { URL_PROMPT, parseRecipeJson } from '$lib/server/gemini';
import { kiFuer, kiText } from '$lib/server/ki';
import { connectMongoose } from '$lib/server/mongoose';
import { extractJsonLdRecipe } from '$lib/server/recipeJsonLd';
import { isPrivateIp } from '$lib/server/ssrf';

// Schneller Pre-Check: Protokoll/Port + offensichtlich interne Ziele mit klarer Fehlermeldung ablehnen.
async function validatePublicUrl(rawUrl: string): Promise<string> {
	let u: URL;
	try { u = new URL(rawUrl); } catch { throw error(400, 'Ungültige URL'); }
	if (!['http:', 'https:'].includes(u.protocol)) throw error(400, 'Nur HTTP(S) erlaubt');
	if (u.port && !['', '80', '443'].includes(u.port)) throw error(400, 'Port nicht erlaubt');

	try {
		const records = await dnsp.lookup(u.hostname, { all: true });
		if (records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
			throw error(400, 'Diese URL ist nicht erlaubt');
		}
	} catch (e) {
		if (isHttpError(e)) throw e;
		throw error(400, 'Domain konnte nicht aufgelöst werden');
	}
	return rawUrl;
}

// SSRF-sicherer Dispatcher für den Seitenabruf:
// - lookup() validiert die aufgelöste IP an der echten Connection → schützt vor DNS-Rebinding
//   und vor Redirects auf einen Host, der intern auflöst (greift auf JEDEM Hop von redirect:'follow').
// - der connect-Wrapper blockt zusätzlich literale interne IPs (für IP-Hosts wird lookup übersprungen),
//   also auch Redirects direkt auf z.B. http://169.254.169.254/.
const baseConnector = buildConnector({
	lookup(hostname, _options, callback) {
		dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
			if (err) return callback(err, []);
			const list = addresses as dns.LookupAddress[];
			if (list.length === 0 || list.some((a) => isPrivateIp(a.address))) {
				return callback(new Error('SSRF: nicht-öffentliche Adresse blockiert'), []);
			}
			callback(null, list);
		});
	}
});

const ssrfAgent = new Agent({
	connect(options, callback) {
		const host = (options.hostname ?? '').replace(/^\[|\]$/g, ''); // IPv6 steht in eckigen Klammern
		if (net.isIP(host) && isPrivateIp(host)) {
			return callback(new Error('SSRF: nicht-öffentliche IP blockiert'), null);
		}
		return baseConnector(options, callback);
	}
});

const MAX_HTML_BYTES = 8 * 1024 * 1024;

/** Liest höchstens `max` Bytes, damit eine riesige Antwort den Server nicht lahmlegt. */
async function textBegrenzt(res: { body: AsyncIterable<Uint8Array> | null }, max: number): Promise<string> {
	const teile: Uint8Array[] = [];
	let groesse = 0;
	for await (const teil of res.body ?? []) {
		groesse += teil.byteLength;
		if (groesse > max) throw new Error('Seite zu groß');
		teile.push(teil);
	}
	return Buffer.concat(teile).toString('utf8');
}

export const POST: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');

	const { url } = await event.request.json();
	if (!url) throw error(400, 'URL fehlt');

	const safeUrl = await validatePublicUrl(url);

	let html: string;
	try {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 10_000);
		try {
			// undici.fetch dekomprimiert gzip/br automatisch; redirect:'follow' ist sicher,
			// weil der ssrfAgent jeden (Redirect-)Connect IP-validiert.
			const res = await undiciFetch(safeUrl, {
				headers: { 'user-agent': 'Mozilla/5.0' },
				signal: controller.signal,
				redirect: 'follow',
				dispatcher: ssrfAgent
			});
			html = await textBegrenzt(res, MAX_HTML_BYTES);
		} finally {
			clearTimeout(timeout);
		}
	} catch (e) {
		if (isHttpError(e)) throw e; // z.B. SSRF-Block aus validatePublicUrl bei Redirect
		throw error(400, 'Seite konnte nicht geladen werden');
	}

	// 1. Schneller, kostenloser Weg: strukturierte Daten (schema.org/Recipe) — ohne KI.
	const structured = extractJsonLdRecipe(html);
	if (structured) {
		return json({ ...structured, sourceUrl: safeUrl });
	}

	// 2. Fallback: KI-Extraktion aus dem Seitentext, mit dem Schlüssel dieses Nutzers.
	await connectMongoose();
	const ki = await kiFuer({ id: session.user.id, email: session.user.email });
	const pageText = html
		.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
		.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 12000);

	try {
		const safeContent = pageText.replace(/<\/?\s*CONTENT\s*>/gi, '');
		const antwort = await kiText(ki, `${URL_PROMPT}\n\n<CONTENT>\n${safeContent}\n</CONTENT>`);
		const recipe = parseRecipeJson(antwort);
		recipe.sourceUrl = safeUrl;
		return json(recipe);
	} catch (e) {
		if (isHttpError(e)) throw e;
		throw error(502, 'KI-Analyse fehlgeschlagen — bitte erneut versuchen');
	}
};
