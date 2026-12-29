<script lang="ts">
	import { addToast } from '$lib/stores/toast.svelte';
	import { goto, invalidateAll } from '$app/navigation';

	let { data } = $props();
	const b = $derived(data.buch);
	const feld =
		'bg-white dark:bg-stone-800 border border-orange-100 dark:border-stone-700 rounded-2xl px-4 py-2.5 font-nunito text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-orange-300';

	let suche = $state('');
	let zeigeImport = $state(false);
	let rohtext = $state('');
	let arbeitet = $state(false);

	// Rezepte, die schon in der App sind (Titel klein geschrieben), damit das Verzeichnis sie markieren kann
	const schonDa = $derived(new Map(data.rezepte.map((r) => [r.title.toLowerCase(), r.id])));
	const treffer = $derived(
		b.index.filter((e) => {
			const q = suche.toLowerCase().trim();
			return !q || e.title.toLowerCase().includes(q) || e.chapter.toLowerCase().includes(q);
		})
	);
	const kapitel = $derived([...new Set(treffer.map((e) => e.chapter))]);

	async function uebernehmen(e: { title: string; page: number | null }) {
		arbeitet = true;
		try {
			const res = await fetch('/api/recipes', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ title: e.title, cookbookId: b.id, cookbookPage: e.page ?? undefined, tags: [] })
			});
			const d = await res.json();
			if (!res.ok || !d.id) throw new Error('Anlegen fehlgeschlagen');
			addToast('Als Rezept angelegt, Zutaten kannst du jetzt ergänzen', 'success');
			goto(`/recipes/${d.id}/edit`);
		} catch (err) {
			addToast(err instanceof Error ? err.message : 'Fehler', 'error');
		} finally {
			arbeitet = false;
		}
	}

	/** Eine Zeile je Rezept: „Titel ; Seite“ oder „Titel ; Seite ; Kapitel“. Wird an das Verzeichnis angehängt. */
	async function verzeichnisAnhaengen() {
		const neu = rohtext
			.split('\n')
			.map((z) => z.split(';').map((t) => t.trim()))
			.filter(([t]) => t)
			.map(([title, page, chapter]) => ({ title, page: page ? Number(page) : undefined, chapter: chapter || undefined }));
		if (!neu.length) return;
		arbeitet = true;
		try {
			const index = [...b.index.map((e) => ({ title: e.title, page: e.page ?? undefined, chapter: e.chapter || undefined })), ...neu];
			const res = await fetch(`/api/cookbooks/${b.id}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ index })
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
			addToast(`${neu.length} Einträge ergänzt`, 'success');
			rohtext = '';
			zeigeImport = false;
			await invalidateAll();
		} catch (err) {
			addToast(err instanceof Error ? err.message : 'Fehler', 'error');
		} finally {
			arbeitet = false;
		}
	}

	async function loeschen() {
		if (!confirm(`„${b.title}“ aus dem Regal nehmen? Rezepte bleiben erhalten, nur der Buchverweis geht weg.`)) return;
		const res = await fetch(`/api/cookbooks/${b.id}`, { method: 'DELETE' });
		if (res.ok) {
			addToast('Buch entfernt', 'success');
			goto('/kochbuecher');
		} else addToast('Fehler beim Entfernen', 'error');
	}
</script>

<svelte:head>
	<title>{b.title}</title>
</svelte:head>

<a href="/kochbuecher" class="inline-flex items-center gap-2 text-stone-500 hover:text-orange-700 dark:hover:text-orange-400 font-nunito text-sm mb-6 transition-colors dark:text-stone-400">
	← Regal
</a>

<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-6 mb-6">
	<div class="flex items-start justify-between gap-4">
		<div>
			<h1 class="font-baloo font-extrabold text-2xl sm:text-3xl text-stone-900 dark:text-stone-100">📖 {b.title}</h1>
			<p class="text-stone-500 dark:text-stone-400 font-nunito">{[b.author, b.publisher, b.category].filter(Boolean).join(' · ')}</p>
			{#if b.notes}<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito mt-2">{b.notes}</p>{/if}
		</div>
		<button onclick={loeschen} class="text-xs font-semibold text-red-700 hover:text-red-900 bg-red-50 dark:bg-stone-700 px-3 py-1.5 rounded-xl cursor-pointer dark:text-red-300 dark:hover:text-red-200" aria-label="Buch aus dem Regal nehmen">🗑️</button>
	</div>
</div>

{#if data.rezepte.length}
	<h2 class="font-baloo font-bold text-lg text-stone-800 dark:text-stone-200 mb-2">Schon in der App ({data.rezepte.length})</h2>
	<ul class="grid gap-2 sm:grid-cols-2 mb-6">
		{#each data.rezepte as r (r.id)}
			<li>
				<a href="/recipes/{r.id}" class="block bg-white dark:bg-stone-800 rounded-2xl shadow-sm hover:shadow-md p-3 font-nunito text-stone-800 dark:text-stone-100">
					🍽️ {r.title}{#if r.page}<span class="text-stone-500 dark:text-stone-400">{' · S. '}{r.page}</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
{/if}

<div class="flex items-center justify-between gap-4 mb-3">
	<h2 class="font-baloo font-bold text-lg text-stone-800 dark:text-stone-200">Rezeptverzeichnis ({b.index.length})</h2>
	<button onclick={() => (zeigeImport = !zeigeImport)} class="text-sm font-semibold text-orange-700 hover:text-orange-800 cursor-pointer dark:text-orange-400 dark:hover:text-orange-300">+ Einträge</button>
</div>

{#if zeigeImport}
	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 mb-4 grid gap-3">
		<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito">Eine Zeile je Rezept: <code>Titel ; Seite ; Kapitel</code> (Seite und Kapitel freiwillig).</p>
		<textarea bind:value={rohtext} rows="6" class="{feld} font-mono text-sm" placeholder="Ramen mit Miso ; 42 ; Suppen"></textarea>
		<button onclick={verzeichnisAnhaengen} disabled={arbeitet} class="justify-self-start bg-orange-700 hover:bg-orange-800 disabled:opacity-50 text-white font-baloo font-bold px-5 py-2 rounded-2xl cursor-pointer">Anhängen</button>
	</div>
{/if}

{#if b.index.length === 0}
	<p class="text-stone-500 dark:text-stone-400 font-nunito text-sm">Noch kein Verzeichnis. Mira sucht es, oder du trägst Rezepte selbst ein.</p>
{:else}
	<input bind:value={suche} type="search" placeholder="Im Verzeichnis suchen …" class="{feld} w-full mb-4" />
	{#each kapitel as k (k)}
		{#if k}<h3 class="font-baloo font-bold text-orange-700 dark:text-orange-400 mt-4 mb-1">{k}</h3>{/if}
		<ul class="divide-y divide-orange-50 dark:divide-stone-700 bg-white dark:bg-stone-800 rounded-2xl shadow-sm">
			{#each treffer.filter((e) => e.chapter === k) as e, i (i)}
				{@const id = schonDa.get(e.title.toLowerCase())}
				<li class="flex items-center justify-between gap-3 px-4 py-2.5 font-nunito">
					<span class="text-stone-800 dark:text-stone-100">{e.title}{#if e.page}<span class="text-stone-500 dark:text-stone-400">{' · S. '}{e.page}</span>{/if}</span>
					{#if id}
						<a href="/recipes/{id}" class="text-xs font-semibold text-green-700 shrink-0 dark:text-green-400">✓ in der App</a>
					{:else}
						<button onclick={() => uebernehmen(e)} disabled={arbeitet} class="text-xs font-semibold text-orange-700 hover:text-orange-800 bg-orange-50 dark:bg-stone-700 px-3 py-1.5 rounded-xl shrink-0 cursor-pointer disabled:opacity-50 dark:text-orange-300 dark:hover:text-orange-200">
							+ als Rezept
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/each}
{/if}
