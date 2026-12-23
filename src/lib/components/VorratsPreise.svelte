<script lang="ts">
	import { formatDatum, formatPreis } from '$lib/pantry';
	import Verlaufslinie from './Verlaufslinie.svelte';
	import PreisDialog from './PreisDialog.svelte';
	import type { VorratsPreis } from '$lib/server/preise';

	let { preise }: { preise: VorratsPreis[] } = $props();

	let offen = $state<VorratsPreis | null>(null);
</script>

{#if preise.length > 0}
	<div class="space-y-2 text-sm text-stone-600 dark:text-stone-300">
		<p class="font-bold text-stone-900 dark:text-stone-100">Preis laut Kassabon</p>
		{#each preise as p (p.itemKey)}
			<div class="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 dark:bg-stone-700 px-3 py-2">
				<div class="min-w-0">
					<p class="break-words">{p.itemName}</p>
					<p class="tabular-nums">
						<strong class="text-stone-900 dark:text-stone-100">{formatPreis(p.letzterKauf.cent)}</strong>{p.unit === 'kg' ? ' / kg' : ''}
						· {formatDatum(p.letzterKauf.datum)}
					</p>
					<a href="/preise?q={encodeURIComponent(p.itemName)}" class="inline-flex items-center min-h-11 font-bold text-orange-700 dark:text-orange-300 underline rounded-lg focus-visible:outline-2 focus-visible:outline-orange-500">Zum Preisverlauf</a>
				</div>
				<button type="button" onclick={() => (offen = p)} aria-haspopup="dialog" aria-label="Diagramm zu {p.itemName} öffnen" class="shrink-0 flex flex-col items-center justify-center gap-1 min-w-24 min-h-11 px-2 py-2 rounded-2xl border border-orange-200 dark:border-stone-600 bg-white dark:bg-stone-800 cursor-pointer focus-visible:outline-3 focus-visible:outline-orange-500">
					<Verlaufslinie monate={p.monate} breite={80} />
					<span class="text-xs font-bold">Diagramm</span>
				</button>
			</div>
		{/each}
		<p class="text-stone-500 dark:text-stone-400">Regalpreis ohne Aktion, vom angegebenen Tag.</p>
	</div>
{/if}

{#if offen}
	<PreisDialog itemKey={offen.itemKey} name={offen.itemName} onclose={() => (offen = null)} />
{/if}
