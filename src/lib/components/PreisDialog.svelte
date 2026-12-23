<script lang="ts">
	import { onMount } from 'svelte';
	import { formatPreis } from '$lib/pantry';
	import { formatProzent, monatKurz, type PreisArtikel } from '$lib/preise';
	import { datumMitTag, formatMenge, kaeufeZuPunkten, spanne, type Kauf } from '$lib/preisChart';
	import PreisChart from './PreisChart.svelte';

	let { itemKey, name, onclose }: { itemKey: string; name: string; onclose: () => void } = $props();

	let blatt = $state<HTMLDialogElement>();
	let daten = $state<{ artikel: PreisArtikel; kaeufe: Kauf[] } | null>(null);
	let fehler = $state(false);
	let tabelle = $state(false);

	const punkte = $derived(daten ? kaeufeZuPunkten(daten.kaeufe) : []);
	const extrem = $derived(punkte.length ? spanne(punkte) : null);

	onMount(() => {
		blatt?.showModal();
		fetch(`/api/prices/${encodeURIComponent(itemKey)}`)
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
			.then((d) => (daten = d))
			.catch(() => (fehler = true));
	});

	const feld = 'rounded-2xl bg-amber-50 dark:bg-stone-700 px-3 py-2 min-w-0';
	const beschriftung = 'text-xs text-stone-600 dark:text-stone-300';
	const wert = 'font-baloo font-extrabold text-lg tabular-nums';
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Escape schließt den Dialog ohnehin) -->
<dialog
	bind:this={blatt}
	aria-labelledby="preis-titel"
	{onclose}
	onclick={(e) => e.target === blatt && blatt?.close()}
	class="w-full max-w-full sm:max-w-2xl max-h-[92dvh] m-auto mb-0 sm:mb-auto p-0 rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 backdrop:bg-black/60"
>
	<div class="p-4 sm:p-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] space-y-4 font-nunito">
		<div class="flex items-start gap-3">
			<h2 id="preis-titel" class="flex-1 min-w-0 font-baloo font-extrabold text-xl leading-tight wrap-anywhere">{name}</h2>
			<button onclick={() => blatt?.close()} aria-label="Diagramm schließen" class="shrink-0 w-11 h-11 rounded-2xl bg-amber-50 dark:bg-stone-700 text-2xl leading-none cursor-pointer focus-visible:outline-3 focus-visible:outline-orange-500">×</button>
		</div>

		{#if fehler}
			<p role="alert">Der Verlauf konnte nicht geladen werden.</p>
		{:else if !daten || !extrem}
			<p role="status" class="min-h-96 text-stone-500 dark:text-stone-400">Lädt …</p>
		{:else}
			{@const a = daten.artikel}
			{@const je = a.unit === 'kg' ? 'je kg' : 'je Stück'}
			<dl class="grid grid-cols-2 sm:grid-cols-4 gap-2">
				<div class={feld}>
					<dt class={beschriftung}>Letzter Regalpreis</dt>
					<dd class={wert}>{formatPreis(a.letzterKauf.cent)}</dd>
					<dd class="{beschriftung} tabular-nums">{datumMitTag(a.letzterKauf.datum)}</dd>
				</div>
				<div class={feld}>
					<dt class={beschriftung}>Änderung</dt>
					<dd class="{wert} {a.richtung === 'teurer' ? 'text-red-700 dark:text-red-300' : a.richtung === 'billiger' ? 'text-emerald-700 dark:text-emerald-300' : ''}">{a.aenderung === null ? '–' : formatProzent(a.aenderung)}</dd>
					<dd class={beschriftung}>{a.aenderung === null ? 'erst ein Monat' : `seit ${monatKurz(a.erster.monat)}`}</dd>
				</div>
				<div class={feld}>
					<dt class={beschriftung}>Günstigster</dt>
					<dd class={wert}>{formatPreis(extrem.guenstigster.shelfUnitCents)}</dd>
					<dd class={beschriftung}>{monatKurz(extrem.guenstigster.datum.slice(0, 7))}</dd>
				</div>
				<div class={feld}>
					<dt class={beschriftung}>Teuerster</dt>
					<dd class={wert}>{formatPreis(extrem.teuerster.shelfUnitCents)}</dd>
					<dd class={beschriftung}>{monatKurz(extrem.teuerster.datum.slice(0, 7))}</dd>
				</div>
			</dl>

			{#if a.unsicher}
				<p class="text-sm rounded-2xl border border-amber-500 px-3 py-2">
					{a.ohneGewicht
						? 'Preise schwanken stark – vermutlich nach Gewicht verkauft, Gewicht steht nicht auf dem Bon'
						: 'Wohl andere Packung: Der Preissprung ist so groß, dass die Änderung nicht mitgezählt wird.'}
				</p>
			{/if}

			<div class="flex flex-wrap items-center justify-between gap-2">
				<p class="text-sm text-stone-600 dark:text-stone-300">{a.kaeufe} {a.kaeufe === 1 ? 'Einkauf' : 'Einkäufe'}, Preise {je}</p>
				<button onclick={() => (tabelle = !tabelle)} class="min-h-11 px-4 rounded-2xl border border-orange-200 dark:border-stone-600 font-baloo font-bold text-sm whitespace-nowrap cursor-pointer focus-visible:outline-3 focus-visible:outline-orange-500">
					{tabelle ? 'Diagramm zeigen' : 'Tabelle zeigen'}
				</button>
			</div>

			{#if !tabelle}
				<PreisChart {punkte} monate={a.monate} unit={a.unit} />
			{:else}
				<table class="w-full text-sm tabular-nums">
					<caption class="text-left font-bold pb-1">Einzelne Käufe</caption>
					<thead>
						<tr class="text-left text-stone-600 dark:text-stone-300">
							<th scope="col" class="py-1 font-semibold">Datum, Shop</th>
							<th scope="col" class="py-1 pl-2 text-right font-semibold">Regal</th>
							<th scope="col" class="py-1 pl-2 text-right font-semibold">Bezahlt</th>
							<th scope="col" class="py-1 pl-2 text-right font-semibold">Menge</th>
						</tr>
					</thead>
					<tbody>
						{#each punkte as p, i (i)}
							<tr class="border-t border-orange-100 dark:border-stone-700 align-top">
								<th scope="row" class="py-1.5 text-left font-normal">
									{p.datum.slice(8, 10)}.{p.datum.slice(5, 7)}.{p.datum.slice(2, 4)}
									<span class="block text-xs text-stone-500 dark:text-stone-400 wrap-anywhere">{p.shop}</span>
								</th>
								<td class="py-1.5 pl-2 text-right whitespace-nowrap">{formatPreis(p.shelfUnitCents)}</td>
								<td class="py-1.5 pl-2 text-right whitespace-nowrap">
									{formatPreis(p.paidUnitCents)}
									{#if p.promo}<span class="block text-xs text-stone-500 dark:text-stone-400">Aktion</span>{/if}
								</td>
								<td class="py-1.5 pl-2 text-right whitespace-nowrap">{formatMenge(p.qty, a.unit)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<table class="w-full text-sm tabular-nums">
					<caption class="text-left font-bold pb-1">Regalpreis je Monat (Median)</caption>
					<tbody>
						{#each a.monate as m (m.monat)}
							<tr class="border-t border-orange-100 dark:border-stone-700">
								<th scope="row" class="py-1.5 text-left font-normal">{monatKurz(m.monat)}</th>
								<td class="py-1.5 text-right">{formatPreis(m.cent)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		{/if}
	</div>
</dialog>
