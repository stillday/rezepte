<script lang="ts">
	import { addToast } from '$lib/stores/toast.svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';

	let { data } = $props();

	let regenerating = $state(false);

	// „Wer isst mit?“ — Entwurf lokal, gespeichert wird mit einem Klick
	let entwurf = $state<{ id?: string; name: string }[]>([]);
	$effect.pre(() => {
		entwurf = data.personen.map((p) => ({ ...p }));
	});
	let neuerName = $state('');
	let speichertPersonen = $state(false);
	const geaendert = $derived(
		JSON.stringify(entwurf.map((p) => [p.id ?? null, p.name.trim()])) !==
			JSON.stringify(data.personen.map((p) => [p.id, p.name]))
	);

	function personHinzufuegen(e: SubmitEvent) {
		e.preventDefault();
		const name = neuerName.trim();
		if (!name || entwurf.length >= 20) return;
		entwurf = [...entwurf, { name }];
		neuerName = '';
	}

	function personEntfernen(i: number) {
		const p = entwurf[i];
		if (p.id && !confirm(`${p.name} entfernen? Die Bewertungen von ${p.name} werden dabei gelöscht.`)) return;
		entwurf = entwurf.filter((_, j) => j !== i);
	}

	async function personenSpeichern() {
		const personen = entwurf.map((p) => ({ ...(p.id ? { id: p.id } : {}), name: p.name.trim() })).filter((p) => p.name);
		speichertPersonen = true;
		try {
			const res = await fetch('/api/household/personen', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ personen })
			});
			if (!res.ok) throw new Error();
			await invalidateAll();
			addToast('Gespeichert', 'success');
		} catch {
			addToast('Speichern hat nicht geklappt', 'error');
		} finally {
			speichertPersonen = false;
		}
	}
	const inviteUrl = $derived(`${$page.url.origin}/household/join/${data.household.inviteCode}`);

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(inviteUrl);
			addToast('Link kopiert 📋', 'success');
		} catch {
			addToast('Kopieren nicht möglich — Link manuell markieren', 'error');
		}
	}

	async function regenerateCode() {
		if (!confirm('Neuen Einladungslink erzeugen? Der alte Link funktioniert danach nicht mehr.')) return;
		regenerating = true;
		try {
			const res = await fetch('/api/household/invite', { method: 'POST' });
			if (!res.ok) throw new Error();
			await invalidateAll();
			addToast('Neuer Einladungslink erzeugt', 'success');
		} catch {
			addToast('Fehler beim Erzeugen', 'error');
		} finally {
			regenerating = false;
		}
	}
</script>

<svelte:head>
	<title>Haushalt</title>
</svelte:head>

<h1 class="font-baloo font-extrabold text-2xl text-stone-900 dark:text-stone-100 mb-6">🏠 {data.household.name}</h1>

<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3 mb-5">
	<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">Mitglieder</h2>
	<ul class="space-y-2">
		{#each data.members as member}
			<li class="flex items-center gap-3">
				{#if member.image}
					<img src={member.image} alt="" class="w-8 h-8 rounded-full" />
				{:else}
					<div class="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-900/40 flex items-center justify-center text-sm">👤</div>
				{/if}
				<div>
					<p class="font-nunito font-semibold text-sm text-stone-800 dark:text-stone-200">{member.name}</p>
					{#if member.email}
						<p class="font-nunito text-xs text-stone-500 dark:text-stone-400">{member.email}</p>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</div>

<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3 mb-5">
	<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">😋 Wer isst mit?</h2>
	<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito">
		Für diese Personen hältst du bei jedem Rezept fest, ob es geschmeckt hat. Sie brauchen kein eigenes Konto.
	</p>
	{#if entwurf.length > 0}
		<ul class="space-y-2">
			{#each entwurf as person, i (person.id ?? `neu-${i}`)}
				<li class="flex items-center gap-2">
					<input
						bind:value={person.name}
						maxlength="40"
						aria-label="Name"
						class="flex-1 min-w-0 min-h-11 px-4 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500"
					/>
					<button
						onclick={() => personEntfernen(i)}
						aria-label="{person.name} entfernen"
						class="w-11 h-11 shrink-0 rounded-2xl text-stone-500 hover:text-red-700 bg-stone-50 dark:bg-stone-700 hover:bg-red-50 dark:hover:bg-stone-600 transition-colors cursor-pointer dark:text-stone-300 dark:hover:text-red-300"
					>
						✕
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<form onsubmit={personHinzufuegen} class="flex gap-2">
		<input
			bind:value={neuerName}
			maxlength="40"
			placeholder="Name, z. B. Tristan"
			aria-label="Neue Person"
			class="flex-1 min-w-0 min-h-11 px-4 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-2xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500"
		/>
		<button
			type="submit"
			disabled={!neuerName.trim() || entwurf.length >= 20}
			class="min-h-11 px-4 shrink-0 bg-amber-50 dark:bg-stone-700 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-stone-600 font-baloo font-bold rounded-2xl transition-all active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
		>
			+ Dazu
		</button>
	</form>
	{#if geaendert}
		<button
			onclick={personenSpeichern}
			disabled={speichertPersonen}
			class="w-full sm:w-auto min-h-11 bg-orange-700 hover:bg-orange-800 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl transition-all active:scale-95 cursor-pointer disabled:opacity-50"
		>
			{speichertPersonen ? 'Speichert …' : 'Speichern'}
		</button>
	{/if}
</div>

<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
	<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">Familie einladen</h2>
	<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito">
		Wer diesen Link öffnet und sich mit Google anmeldet, sieht danach dieselben Rezepte und denselben Vorrat wie du.
	</p>
	<div class="flex flex-wrap gap-2">
		<input
			readonly
			value={inviteUrl}
			onclick={(e) => (e.target as HTMLInputElement).select()}
			class="flex-1 min-w-0 px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl text-sm font-nunito"
		/>
		<button
			onclick={copyLink}
			class="bg-orange-700 hover:bg-orange-800 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl transition-all active:scale-95 cursor-pointer"
		>
			📋 Kopieren
		</button>
	</div>
	<button
		onclick={regenerateCode}
		disabled={regenerating}
		class="text-sm text-stone-500 hover:text-red-700 dark:hover:text-red-300 font-nunito cursor-pointer transition-colors disabled:opacity-50 dark:text-stone-400"
	>
		Link zurückziehen &amp; neuen erzeugen
	</button>
</div>
