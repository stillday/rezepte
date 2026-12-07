<script lang="ts">
	import { addToast } from '$lib/stores/toast.svelte';
	import { invalidateAll } from '$app/navigation';

	let { data } = $props();
	const feld =
		'bg-white dark:bg-stone-800 border border-orange-100 dark:border-stone-700 rounded-2xl px-4 py-2.5 font-nunito text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-orange-300';

	let suche = $state('');
	let zeigeNeu = $state(false);
	let title = $state('');
	let author = $state('');
	let publisher = $state('');
	let category = $state('');
	let speichert = $state(false);

	const kategorien = $derived([...new Set(data.buecher.map((b) => b.category))]);
	const gefiltert = $derived(
		data.buecher.filter((b) => {
			const q = suche.toLowerCase().trim();
			return !q || [b.title, b.author, b.publisher, b.category].some((t) => t.toLowerCase().includes(q));
		})
	);
	const gruppen = $derived(
		kategorien
			.map((k) => ({ k, buecher: gefiltert.filter((b) => b.category === k) }))
			.filter((g) => g.buecher.length > 0)
	);

	async function anlegen(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim()) return;
		speichert = true;
		try {
			const res = await fetch('/api/cookbooks', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ title, author, publisher, category })
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
			addToast('Kochbuch eingeräumt 📚', 'success');
			title = author = publisher = '';
			zeigeNeu = false;
			await invalidateAll();
		} catch (err) {
			addToast(err instanceof Error ? err.message : 'Fehler', 'error');
		} finally {
			speichert = false;
		}
	}
</script>

<svelte:head>
	<title>Kochbücher</title>
</svelte:head>

<div class="flex items-center justify-between gap-4 mb-6">
	<div>
		<h1 class="font-baloo font-extrabold text-3xl text-stone-900 dark:text-stone-100">Kochbücher</h1>
		<p class="text-stone-400 dark:text-stone-500 font-nunito text-sm">{data.buecher.length} Bücher im Regal</p>
	</div>
	<button
		onclick={() => (zeigeNeu = !zeigeNeu)}
		class="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl shadow-md active:scale-95 transition-all cursor-pointer"
	>
		<span class="text-lg">+</span><span>Buch</span>
	</button>
</div>

{#if zeigeNeu}
	<form onsubmit={anlegen} class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 mb-6 grid gap-3 sm:grid-cols-2">
		<input bind:value={title} required maxlength="200" placeholder="Titel" class="{feld} sm:col-span-2" />
		<input bind:value={author} maxlength="200" placeholder="Autor:in" class={feld} />
		<input bind:value={publisher} maxlength="200" placeholder="Verlag" class={feld} />
		<input bind:value={category} maxlength="200" placeholder="Kategorie (z. B. Asien, Brot)" list="kategorien" class={feld} />
		<datalist id="kategorien">{#each kategorien as k (k)}<option value={k}></option>{/each}</datalist>
		<button disabled={speichert} class="bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl cursor-pointer">
			Ins Regal stellen
		</button>
	</form>
{/if}

<input
	bind:value={suche}
	type="search"
	placeholder="Buch, Autor:in oder Kategorie suchen …"
	class="{feld} w-full mb-6"
/>

{#if data.buecher.length === 0}
	<div class="text-center py-16">
		<div class="text-6xl mb-4">📚</div>
		<p class="font-baloo font-bold text-xl text-stone-400 dark:text-stone-500">Noch keine Kochbücher im Regal</p>
	</div>
{:else}
	{#each gruppen as g (g.k)}
		<h2 class="font-baloo font-bold text-lg text-orange-600 dark:text-orange-400 mt-6 mb-2">{g.k}</h2>
		<ul class="grid gap-2 sm:grid-cols-2">
			{#each g.buecher as b (b.id)}
				<li>
					<a
						href="/kochbuecher/{b.id}"
						class="block bg-white dark:bg-stone-800 rounded-2xl shadow-sm hover:shadow-md p-4 transition-shadow"
					>
						<div class="font-baloo font-bold text-stone-900 dark:text-stone-100">📖 {b.title}</div>
						<div class="text-sm text-stone-500 dark:text-stone-400 font-nunito">
							{[b.author, b.publisher].filter(Boolean).join(' · ') || '—'}
						</div>
						<div class="text-xs text-stone-400 dark:text-stone-500 font-nunito mt-1">
							{b.eintraege ? `${b.eintraege} Rezepte im Verzeichnis` : 'Verzeichnis fehlt noch'}{b.rezepte ? ` · ${b.rezepte} in der App` : ''}
						</div>
					</a>
				</li>
			{/each}
		</ul>
	{/each}
{/if}
