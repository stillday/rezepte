<script lang="ts">
	import { formatPreis } from '$lib/pantry';
	import { linienPunkte, monatKurz, type MonatsPreis } from '$lib/preise';

	let { monate, breite = 96, hoehe = 30 }: { monate: MonatsPreis[]; breite?: number; hoehe?: number } = $props();

	const punkte = $derived(linienPunkte(monate, breite, hoehe));
	const titel = $derived(monate.map((m) => `${monatKurz(m.monat)}: ${formatPreis(m.cent)}`).join(' · '));
</script>

<svg viewBox="0 0 {breite} {hoehe}" width={breite} height={hoehe} role="img" aria-label="Verlauf: {titel}" class="shrink-0 max-w-full text-orange-600 dark:text-orange-400">
	<title>{titel}</title>
	<polyline points={punkte.map((p) => p.join(',')).join(' ')} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
	{#each punkte as [x, y], i (i)}
		<circle cx={x} cy={y} r={i === punkte.length - 1 ? 3 : 2} fill="currentColor" />
	{/each}
</svg>
