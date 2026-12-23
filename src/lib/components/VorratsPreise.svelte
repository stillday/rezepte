<script lang="ts">
	import { formatDatum, formatPreis } from '$lib/pantry';
	import Verlaufslinie from './Verlaufslinie.svelte';
	import type { VorratsPreis } from '$lib/server/preise';

	let { preise }: { preise: VorratsPreis[] } = $props();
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
				<Verlaufslinie monate={p.monate} />
			</div>
		{/each}
		<p class="text-stone-500 dark:text-stone-400">Regalpreis ohne Aktion, vom angegebenen Tag.</p>
	</div>
{/if}
