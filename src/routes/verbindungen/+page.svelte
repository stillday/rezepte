<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { addToast } from '$lib/stores/toast.svelte';
	import { KI_ANBIETER, type KiAnbieter } from '$lib/verbindungen';

	let { data } = $props();

	let email = $state('');
	let passwort = $state('');
	let anbieter = $state<KiAnbieter>('gemini');
	let schluessel = $state('');
	let laeuft = $state('');

	async function senden(ziel: 'bring' | 'ki', method: 'POST' | 'PUT' | 'DELETE', body: object | null, erfolg: string) {
		laeuft = ziel;
		try {
			const res = await fetch(`/api/verbindungen/${ziel}`, {
				method,
				headers: { 'Content-Type': 'application/json' },
				body: body ? JSON.stringify(body) : undefined
			});
			if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'Das hat nicht geklappt');
			passwort = '';
			schluessel = '';
			await invalidateAll();
			addToast(erfolg, 'success');
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Das hat nicht geklappt', 'error');
		} finally {
			laeuft = '';
		}
	}

	const feld = 'w-full px-4 py-3 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl text-base font-nunito focus:outline-none focus:ring-2 focus:ring-orange-400';
	const knopf = 'min-h-11 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl transition-all active:scale-95 cursor-pointer';
	const trennen = 'min-h-11 text-sm text-stone-500 hover:text-red-600 dark:text-stone-400 dark:hover:text-red-400 font-nunito font-semibold cursor-pointer disabled:opacity-50';
	const karte = 'bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-4 mb-5';
	const text = 'text-sm text-stone-600 dark:text-stone-300 font-nunito';
	const label = 'block text-sm font-semibold text-stone-700 dark:text-stone-200 font-nunito mb-1';
</script>

<svelte:head>
	<title>Verbindungen</title>
</svelte:head>

<h1 class="font-baloo font-extrabold text-2xl text-stone-900 dark:text-stone-100 mb-2">🔌 Verbindungen</h1>
<p class="{text} mb-6">Hier verbindest du deine eigenen Konten. Sie gelten nur für dich, auch nicht für andere in deinem Haushalt.</p>

<section class={karte} aria-labelledby="bring-titel">
	<h2 id="bring-titel" class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">🛒 Bring!-Einkaufsliste</h2>
	{#if data.bring}
		<p class={text}>✅ Verbunden als <strong>{data.bring.email}</strong></p>
		{#if data.bring.fehler}
			<p class="text-sm text-red-600 dark:text-red-400 font-nunito" role="alert">{data.bring.fehler}</p>
		{:else if data.bring.listen.length}
			<div>
				<label for="bring-liste" class={label}>Zutaten kommen auf diese Liste</label>
				<select
					id="bring-liste"
					class={feld}
					value={data.bring.listUuid}
					disabled={laeuft === 'bring'}
					onchange={(e) => senden('bring', 'PUT', { listUuid: e.currentTarget.value }, 'Liste gewählt')}
				>
					{#each data.bring.listen as l (l.listUuid)}<option value={l.listUuid}>{l.name}</option>{/each}
				</select>
			</div>
		{:else}
			<p class={text}>In deinem Bring!-Konto gibt es noch keine Liste.</p>
		{/if}
		<button class={trennen} disabled={laeuft === 'bring'} onclick={() => senden('bring', 'DELETE', null, 'Bring! getrennt')}>Bring! trennen</button>
	{:else}
		{#if data.serverBring}<p class={text}>✅ Für dich gilt das Bring!-Konto vom Server. Du kannst hier stattdessen ein anderes verbinden.</p>{/if}
		<form class="space-y-3" onsubmit={(e) => { e.preventDefault(); senden('bring', 'POST', { email, passwort }, 'Bring! verbunden 🛒'); }}>
			<div>
				<label for="bring-email" class={label}>E-Mail bei Bring!</label>
				<input id="bring-email" type="email" required maxlength="200" autocomplete="off" bind:value={email} class={feld} />
			</div>
			<div>
				<label for="bring-passwort" class={label}>Passwort bei Bring!</label>
				<input id="bring-passwort" type="password" required maxlength="200" autocomplete="off" bind:value={passwort} class={feld} />
			</div>
			<p class="text-xs text-stone-500 dark:text-stone-400 font-nunito">
				Dein Passwort wird nur für die Anmeldung benutzt und nicht gespeichert. Meldest du dich bei Bring! mit Google oder Apple an, lege zuerst in der Bring!-App ein Passwort fest.
			</p>
			<button class={knopf} disabled={laeuft === 'bring'}>{laeuft === 'bring' ? '⏳ Verbinde…' : 'Bring! verbinden'}</button>
		</form>
	{/if}
</section>

<section class={karte} aria-labelledby="ki-titel">
	<h2 id="ki-titel" class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">✨ KI für den Import</h2>
	{#if data.ki}
		<p class={text}>✅ {KI_ANBIETER[data.ki.anbieter].name}, Schlüssel endet auf <strong>{data.ki.endung}</strong></p>
		{#if data.ki.fehler}
			<p class="text-sm text-red-600 dark:text-red-400 font-nunito" role="alert">{data.ki.fehler}</p>
		{:else}
			<div>
				<label for="ki-modell" class={label}>Modell</label>
				<select
					id="ki-modell"
					class={feld}
					value={data.ki.modell}
					disabled={laeuft === 'ki'}
					onchange={(e) => senden('ki', 'PUT', { modell: e.currentTarget.value }, 'Modell gewählt')}
				>
					{#each data.ki.modelle as m (m)}<option value={m}>{m}</option>{/each}
				</select>
			</div>
		{/if}
		<button class={trennen} disabled={laeuft === 'ki'} onclick={() => senden('ki', 'DELETE', null, 'KI-Schlüssel gelöscht')}>Schlüssel löschen</button>
	{:else}
		{#if data.serverKi}
			<p class={text}>✅ Für dich gilt der Gemini-Schlüssel vom Server. Du kannst hier stattdessen einen anderen eintragen.</p>
		{:else}
			<p class={text}>Foto-Scan, Instagram und TikTok brauchen einen eigenen KI-Schlüssel. Viele Rezept-Webseiten und das Eintippen von Hand gehen auch ohne.</p>
		{/if}
		<form class="space-y-3" onsubmit={(e) => { e.preventDefault(); senden('ki', 'POST', { anbieter, schluessel }, 'KI-Schlüssel gespeichert ✨'); }}>
			<div>
				<label for="ki-anbieter" class={label}>Anbieter</label>
				<select id="ki-anbieter" bind:value={anbieter} class={feld}>
					{#each Object.entries(KI_ANBIETER) as [id, a] (id)}<option value={id}>{a.name}</option>{/each}
				</select>
			</div>
			<div>
				<label for="ki-schluessel" class={label}>API-Schlüssel</label>
				<input id="ki-schluessel" type="password" required minlength="20" maxlength="300" autocomplete="off" bind:value={schluessel} class={feld} />
			</div>
			<p class="text-xs text-stone-500 dark:text-stone-400 font-nunito">
				Den Schlüssel bekommst du <a class="underline" href={KI_ANBIETER[anbieter].schluesselLink} target="_blank" rel="noopener noreferrer">direkt bei {KI_ANBIETER[anbieter].name}</a>. Er wird verschlüsselt gespeichert und nicht mehr angezeigt. Kosten rechnet der Anbieter mit dir ab.
			</p>
			<button class={knopf} disabled={laeuft === 'ki'}>{laeuft === 'ki' ? '⏳ Prüfe…' : 'Schlüssel speichern'}</button>
		</form>
	{/if}
</section>
