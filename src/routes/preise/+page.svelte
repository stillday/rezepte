<script lang="ts">
	import { untrack } from 'svelte';
	import { formatDatum, formatPreis } from '$lib/pantry';
	import { formatProzent, monatKurz, sucheArtikel, type PreisArtikel, type Richtung } from '$lib/preise';
	import Verlaufslinie from '$lib/components/Verlaufslinie.svelte';
	import PreisDialog from '$lib/components/PreisDialog.svelte';

	let { data } = $props();

	const ERSTE = 20;
	let suche = $state(untrack(() => data.suchwort));
	let offen = $state<PreisArtikel | null>(null);
	let ganz = $state<Partial<Record<string, boolean>>>({});

	const summe = $derived(data.summe);
	const korb = $derived(summe.korbIndex);
	const treffer = $derived(sucheArtikel(data.artikel as PreisArtikel[], suche));

	function liste(richtungen: Richtung[], sortierung: (a: PreisArtikel, b: PreisArtikel) => number) {
		return treffer.filter((a) => richtungen.includes(a.richtung)).sort(sortierung);
	}
	const nachName = (a: PreisArtikel, b: PreisArtikel) => a.itemName.localeCompare(b.itemName, 'de');

	const gruppen = $derived(
		[
			{ id: 'teurer', titel: 'Teurer geworden', artikel: liste(['teurer'], (a, b) => b.aenderung! - a.aenderung!) },
			{ id: 'billiger', titel: 'Billiger geworden', artikel: liste(['billiger'], (a, b) => a.aenderung! - b.aenderung!) },
			{ id: 'unsicher', titel: 'Wohl andere Packung oder ohne Gewicht', artikel: liste(['unsicher'], nachName) },
			// Ohne Änderung oder erst ein Monat: nur beim Suchen, damit man jeden Artikel findet
			{ id: 'rest', titel: 'Gleich oder erst ein Monat', artikel: suche.trim() ? liste(['gleich', 'offen'], nachName) : [] }
		].filter((g) => g.artikel.length > 0)
	);

	// Die eine Aussage ganz oben: Korb-Index und der größte Preissprung nach oben (unabhängig von der Suche).
	const aussage = $derived(
		!korb
			? 'Noch kein Vergleich möglich'
			: korb.prozent === 0
				? 'Dein Einkauf ist gleich teuer geblieben'
				: `Dein Einkauf ist ${Math.abs(korb.prozent).toFixed(1).replace('.', ',')}\u00a0% ${korb.prozent > 0 ? 'teurer' : 'billiger'} geworden`
	);
	const sprung = $derived(
		(data.artikel as PreisArtikel[]).filter((a) => a.richtung === 'teurer').sort((a, b) => b.aenderung! - a.aenderung!)[0]
	);

	const zeitraum = (z: { von: string; bis: string }) => (z.von === z.bis ? monatKurz(z.von) : `${monatKurz(z.von)} bis ${monatKurz(z.bis)}`);

	const karte = 'bg-white dark:bg-stone-800 rounded-3xl shadow-md';
	const ruhig = 'rounded-2xl border border-orange-100 dark:border-stone-700 px-3 py-2 min-w-0';
	const ring = 'focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-orange-500';
</script>

<svelte:head>
	<title>Preise</title>
</svelte:head>

<div class="space-y-5 pb-10 font-nunito">
	<div>
		<h1 class="font-baloo font-extrabold text-3xl text-stone-900 dark:text-stone-100">Preise</h1>
		<p class="text-stone-500 dark:text-stone-400 text-sm">Was teurer und billiger geworden ist, aus deinen Kassabons.</p>
	</div>

	{#if data.artikel.length === 0}
		<div class="{karte} p-5 text-center text-stone-500 dark:text-stone-400">Noch keine Kassabons eingespielt.</div>
	{:else}
		<section aria-labelledby="aussage" class="rounded-3xl bg-orange-700 text-white shadow-md p-5">
			<h2 id="aussage" class="font-baloo font-extrabold text-3xl sm:text-4xl leading-tight text-balance">{aussage}</h2>
			{#if korb}
				<p class="mt-2 text-sm">Korb aus {korb.artikel} Artikeln, {zeitraum(korb.letzt)} gegen {zeitraum(korb.erst)}</p>
			{/if}
			{#if sprung}
				<button type="button" onclick={() => (offen = sprung)} aria-haspopup="dialog" class="mt-4 w-full min-h-14 flex items-center justify-between gap-3 text-left rounded-2xl bg-white text-stone-900 px-4 py-2 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white">
					<span class="min-w-0">
						<span class="block text-sm text-stone-600">Größter Sprung</span>
						<span class="block font-bold wrap-anywhere">{sprung.itemName}</span>
					</span>
					<span class="shrink-0 font-baloo font-extrabold text-xl tabular-nums text-orange-700">{formatProzent(sprung.aenderung!)}</span>
				</button>
			{/if}
		</section>

		<dl class="grid grid-cols-3 gap-2">
			<div class={ruhig}>
				<dt class="text-xs text-stone-600 dark:text-stone-300">Einkäufe</dt>
				<dd class="font-baloo font-bold text-lg tabular-nums text-stone-900 dark:text-stone-100">{summe.einkaeufe}</dd>
				<dd class="text-xs tabular-nums text-stone-600 dark:text-stone-300">{data.artikel.length} Artikel</dd>
			</div>
			<div class={ruhig}>
				<dt class="text-xs text-stone-600 dark:text-stone-300">Zeitraum seit</dt>
				<dd class="font-baloo font-bold text-lg whitespace-nowrap tabular-nums text-stone-900 dark:text-stone-100">{monatKurz(summe.von!.slice(0, 7))}</dd>
				<dd class="text-xs tabular-nums text-stone-600 dark:text-stone-300">bis {formatDatum(summe.bis!)}</dd>
			</div>
			<div class={ruhig}>
				<dt class="text-xs text-stone-600 dark:text-stone-300">Teurer / billiger</dt>
				<dd class="font-baloo font-bold text-lg whitespace-nowrap tabular-nums text-stone-900 dark:text-stone-100">{summe.teurer} / {summe.billiger}</dd>
				<dd class="text-xs text-stone-600 dark:text-stone-300">Artikel</dd>
			</div>
		</dl>

		<p class="text-sm text-stone-600 dark:text-stone-300">
			Verglichen wird der Regalpreis ohne Aktion (Monats-Median), Pfand ist nicht enthalten. Die Namen stehen so wie auf dem Bon; gleiche Namen können verschiedene Packungen meinen.
		</p>

		<input
			bind:value={suche}
			type="search"
			maxlength="80"
			autocomplete="off"
			placeholder="Artikel suchen"
			aria-label="Artikel im Preisverlauf suchen"
			class="w-full min-h-12 px-4 bg-white dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-400 border border-orange-200 dark:border-stone-600 rounded-2xl text-base focus:outline-none focus:ring-2 focus:ring-orange-400"
		/>
		<p class="sr-only" role="status">{suche.trim() ? `${treffer.length} Artikel gefunden` : ''}</p>

		{#each gruppen as g (g.id)}
			<section aria-labelledby="gruppe-{g.id}">
				<h2 id="gruppe-{g.id}" class="flex items-baseline justify-between px-1 mb-2 font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">
					{g.titel}<span class="font-nunito font-semibold text-sm tabular-nums text-stone-500 dark:text-stone-400">{g.artikel.length}</span>
				</h2>
				<ul class="{karte} overflow-hidden divide-y divide-orange-100 dark:divide-stone-700">
					{#each ganz[g.id] ? g.artikel : g.artikel.slice(0, ERSTE) as a (a.itemKey)}
						<li>
							<button type="button" onclick={() => (offen = a)} aria-haspopup="dialog" class="w-full text-left grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_6rem_6rem] items-center gap-x-3 gap-y-1 px-4 py-3 cursor-pointer {ring}">
								<span class="min-w-0">
									<span class="block font-bold text-stone-900 dark:text-stone-100 wrap-anywhere">{a.itemName}</span>
									<span class="block text-sm tabular-nums text-stone-600 dark:text-stone-300">
										{#if a.aenderung !== null}
											<span class="whitespace-nowrap">{formatPreis(a.erster.cent)} <span class="text-xs text-stone-500 dark:text-stone-400">{monatKurz(a.erster.monat)}</span></span>
											<span aria-hidden="true">→</span><span class="sr-only">danach</span>
										{/if}
										<span class="whitespace-nowrap">{formatPreis(a.letzter.cent)} <span class="text-xs text-stone-500 dark:text-stone-400">{monatKurz(a.letzter.monat)}</span>{#if a.unit === 'kg'}<span class="ml-1 text-xs">je kg</span>{/if}</span>
									</span>
								</span>
								<span class="hidden sm:block"><Verlaufslinie monate={a.monate} /></span>
								<span class="justify-self-end text-right">
									<span class="block font-baloo font-bold tabular-nums whitespace-nowrap {a.richtung === 'teurer' ? 'text-red-700 dark:text-red-300' : a.richtung === 'billiger' ? 'text-emerald-700 dark:text-emerald-300' : 'text-stone-600 dark:text-stone-300'}">
										{a.aenderung === null ? '1 Monat' : formatProzent(a.aenderung)}
									</span>
									<span class="block sm:hidden"><Verlaufslinie monate={a.monate} breite={72} hoehe={24} /></span>
								</span>
							</button>
						</li>
					{/each}
				</ul>
				{#if !ganz[g.id] && g.artikel.length > ERSTE}
					<button onclick={() => (ganz[g.id] = true)} class="mt-2 min-h-11 px-4 rounded-2xl border border-orange-200 dark:border-stone-600 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 font-baloo font-bold text-sm whitespace-nowrap cursor-pointer {ring}">
						Alle {g.artikel.length} anzeigen
					</button>
				{/if}
			</section>
		{/each}

		{#if gruppen.length === 0}
			<p class="text-stone-500 dark:text-stone-400 py-4">{suche.trim() ? 'Nichts gefunden.' : 'Noch keine Preisänderungen: jeder Artikel kommt erst in einem Monat vor oder ist gleich geblieben.'}</p>
		{/if}
	{/if}
</div>

{#if offen}
	<PreisDialog itemKey={offen.itemKey} name={offen.itemName} onclose={() => (offen = null)} />
{/if}
