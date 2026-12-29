<script lang="ts">
	import { addToast } from '$lib/stores/toast.svelte';
	import { untrack } from 'svelte';
	import { formatDatum, formatPreis, type StoreType } from '$lib/pantry';

	let { data } = $props();

	interface Shop {
		id: string;
		name: string;
		type: StoreType;
		note: string;
	}
	interface Quelle {
		id: string;
		itemName: string;
		storeId: string;
		product: string;
		brand: string;
		priceCents: number | null;
		unit: string;
		seenAt: string;
		available: boolean;
		shelf: string;
	}

	let shops = $state<Shop[]>(untrack(() => [...data.shops] as Shop[]));
	let quellen = $state<Quelle[]>(untrack(() => [...data.quellen] as Quelle[]));

	let neuName = $state('');
	let neuType = $state<StoreType>('markt');
	let neuNote = $state('');
	let offen = $state<string | null>(null);
	let suche = $state('');

	// Formular „Artikel bei diesem Shop“
	let qName = $state('');
	let qProdukt = $state('');
	let qPreis = $state('');
	let qEinheit = $state('');
	let qDa = $state(true);

	const typeConfig: Record<StoreType, { label: string; icon: string }> = {
		markt: { label: 'Markt', icon: '🏪' },
		lieferdienst: { label: 'Lieferdienst', icon: '🚚' },
		versand: { label: 'Versand', icon: '📦' }
	};

	const input = 'w-full min-h-11 px-4 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500';

	async function api(methode: string, pfad: string, body?: unknown) {
		const res = await fetch(pfad, {
			method: methode,
			headers: body ? { 'Content-Type': 'application/json' } : undefined,
			body: body ? JSON.stringify(body) : undefined
		});
		if (!res.ok) {
			const text = await res.text();
			let msg = 'Fehler';
			try {
				msg = JSON.parse(text).message ?? msg;
			} catch {
				/* kein JSON */
			}
			throw new Error(msg);
		}
		return res.json();
	}

	async function shopAnlegen() {
		if (!neuName.trim()) return;
		try {
			const s = await api('POST', '/api/stores', { name: neuName, type: neuType, note: neuNote });
			shops = [...shops, s];
			neuName = '';
			neuNote = '';
			addToast('Shop gespeichert ✅', 'success');
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	async function notizSpeichern(shop: Shop, note: string) {
		if (note.trim() === shop.note) return;
		try {
			await api('PUT', `/api/stores/${shop.id}`, { note });
			shops = shops.map((s) => (s.id === shop.id ? { ...s, note: note.trim() } : s));
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	async function shopLoeschen(shop: Shop) {
		const n = quellen.filter((q) => q.storeId === shop.id).length;
		if (!confirm(`„${shop.name}“ löschen${n ? ` (samt ${n} Bezugsquellen)` : ''}?`)) return;
		try {
			await api('DELETE', `/api/stores/${shop.id}`);
			shops = shops.filter((s) => s.id !== shop.id);
			quellen = quellen.filter((q) => q.storeId !== shop.id);
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	function preisZuCent(text: string): number | null | 'fehler' {
		const t = text.trim().replace(',', '.').replace(/\s*€$/, '');
		if (!t) return null;
		const n = Number(t);
		return Number.isFinite(n) && n >= 0 && n <= 10000 ? Math.round(n * 100) : 'fehler';
	}

	async function quelleSpeichern(shop: Shop) {
		if (!qName.trim()) return;
		const cent = qDa ? preisZuCent(qPreis) : null;
		if (cent === 'fehler') {
			addToast('Preis bitte als Zahl, z. B. 2,99', 'error');
			return;
		}
		try {
			await api('POST', '/api/sources', {
				itemName: qName,
				storeId: shop.id,
				product: qProdukt,
				unit: qEinheit,
				available: qDa,
				seenAt: new Date().toISOString(),
				...(cent !== null ? { priceCents: cent } : {})
			});
			// Stand neu holen (Upsert je Artikel und Shop)
			quellen = await api('GET', '/api/sources');
			qName = qProdukt = qPreis = qEinheit = '';
			qDa = true;
			addToast('Bezugsquelle gespeichert ✅', 'success');
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	async function quelleLoeschen(q: Quelle) {
		try {
			await api('DELETE', `/api/sources/${q.id}`);
			quellen = quellen.filter((x) => x.id !== q.id);
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	function quellenVon(shop: Shop) {
		const s = suche.trim().toLowerCase();
		return quellen
			.filter((q) => q.storeId === shop.id && (!s || `${q.itemName} ${q.product} ${q.brand}`.toLowerCase().includes(s)))
			.sort((a, b) => a.itemName.localeCompare(b.itemName, 'de'));
	}
</script>

<svelte:head>
	<title>Bezugsquellen</title>
</svelte:head>

<div class="space-y-5 pb-10">
	<div>
		<h1 class="font-baloo font-extrabold text-3xl text-stone-900 dark:text-stone-100">Bezugsquellen</h1>
		<p class="text-stone-500 dark:text-stone-400 font-nunito text-sm">
			Wo es was gibt. Preise sind Richtwerte, immer mit dem Datum, an dem sie gesehen wurden.
		</p>
	</div>

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">Shop hinzufügen</h2>
		<div class="flex flex-wrap gap-2">
			<input bind:value={neuName} type="text" placeholder="Spar Seestadt, gurkerl, Amazon, …" maxlength="80" class="{input} flex-1 min-w-40" onkeydown={(e) => e.key === 'Enter' && shopAnlegen()} />
			<select bind:value={neuType} class="{input} w-auto">
				{#each Object.entries(typeConfig) as [id, c]}
					<option value={id}>{c.icon} {c.label}</option>
				{/each}
			</select>
		</div>
		<input bind:value={neuNote} type="text" placeholder="Notiz (Mindestbestellwert, Lieferzeit, …)" maxlength="500" class={input} />
		<button onclick={shopAnlegen} class="min-h-11 bg-orange-700 hover:bg-orange-800 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl transition-all active:scale-95 cursor-pointer">
			+ Shop speichern
		</button>
	</div>

	{#if shops.length > 0}
		<input bind:value={suche} type="search" placeholder="Artikel in den Shops suchen …" class={input} />
	{/if}

	<div class="space-y-3">
		{#each shops as shop (shop.id)}
			{@const liste = quellenVon(shop)}
			<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-4 space-y-3">
				<div class="flex items-start justify-between gap-2">
					<button class="min-w-0 text-left cursor-pointer" onclick={() => (offen = offen === shop.id ? null : shop.id)} aria-expanded={offen === shop.id}>
						<span class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">{typeConfig[shop.type]?.icon} {shop.name}</span>
						<span class="block text-xs font-nunito text-stone-500 dark:text-stone-400">
							{typeConfig[shop.type]?.label} · {quellen.filter((q) => q.storeId === shop.id).length} Artikel bekannt {offen === shop.id ? '▲' : '▼'}
						</span>
					</button>
					<button onclick={() => shopLoeschen(shop)} class="shrink-0 w-11 h-11 flex items-center justify-center rounded-2xl text-stone-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-stone-700 cursor-pointer dark:text-stone-400 dark:hover:text-red-300" aria-label="{shop.name} löschen">×</button>
				</div>

				{#if offen === shop.id || suche.trim()}
					<input type="text" value={shop.note} maxlength="500" placeholder="Notiz (Mindestbestellwert, Lieferzeit, …)" onchange={(e) => notizSpeichern(shop, e.currentTarget.value)} class={input} />

					<div class="space-y-1.5">
						{#each liste as q (q.id)}
							<div class="flex items-center justify-between gap-2 rounded-2xl bg-amber-50 dark:bg-stone-700 px-3 py-2">
								<div class="min-w-0 text-sm font-nunito">
									<p class="font-semibold text-stone-800 dark:text-stone-100 break-words">
										{q.available ? '✅' : '🚫'} {q.itemName}
										{#if q.product}<span class="font-normal text-stone-500 dark:text-stone-400"> · {q.product}</span>{/if}
									</p>
									<p class="text-xs text-stone-500 dark:text-stone-400">
										{#if q.available}
											{#if q.priceCents !== null}{formatPreis(q.priceCents)}{q.unit ? ` / ${q.unit}` : ''} · {/if}
										{:else}
											gibt es dort nicht ·
										{/if}
										gesehen {formatDatum(q.seenAt)}
									</p>
								</div>
								<button onclick={() => quelleLoeschen(q)} class="shrink-0 w-11 h-11 flex items-center justify-center rounded-2xl text-stone-500 hover:text-red-700 cursor-pointer dark:text-stone-400 dark:hover:text-red-300" aria-label="{q.itemName} entfernen">×</button>
							</div>
						{:else}
							<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito">{suche.trim() ? 'Nichts gefunden.' : 'Noch keine Artikel bekannt.'}</p>
						{/each}
					</div>

					<div class="space-y-2 border-t border-orange-100 dark:border-stone-700 pt-3">
						<p class="font-baloo font-bold text-sm text-stone-700 dark:text-stone-200">Artikel bei {shop.name}</p>
						<input bind:value={qName} type="text" placeholder="Artikel (z. B. Paprika geräuchert)" maxlength="100" class={input} />
						<input bind:value={qProdukt} type="text" placeholder="Produkt/Marke (optional)" maxlength="150" class={input} />
						<div class="flex gap-2">
							<input bind:value={qPreis} type="text" inputmode="decimal" placeholder="Preis in € (optional)" class="{input} flex-1" disabled={!qDa} />
							<input bind:value={qEinheit} type="text" placeholder="Packung (75 g)" maxlength="60" class="{input} flex-1" />
						</div>
						<label class="flex items-center gap-2 min-h-11 font-nunito text-sm text-stone-600 dark:text-stone-300">
							<input type="checkbox" bind:checked={qDa} class="w-5 h-5 accent-orange-500" />
							Gibt es dort (ausschalten = „gibt es dort nicht“)
						</label>
						<button onclick={() => quelleSpeichern(shop)} class="min-h-11 bg-orange-700 hover:bg-orange-800 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl transition-all active:scale-95 cursor-pointer">
							💾 Speichern
						</button>
					</div>
				{/if}
			</div>
		{/each}
		{#if shops.length === 0}
			<p class="text-center text-stone-500 dark:text-stone-400 font-nunito py-6">Noch keine Shops. Leg oben den ersten an.</p>
		{/if}
	</div>
</div>
