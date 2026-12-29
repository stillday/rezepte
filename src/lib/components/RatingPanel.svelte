<script lang="ts">
	import { URTEILE, URTEIL_INFO, urteilVon, type Bewertung, type Person, type Urteil } from '$lib/bewertung';
	import { addToast } from '$lib/stores/toast.svelte';

	interface Props {
		recipeId: string;
		personen: Person[];
		favorite: boolean;
		ratings: Bewertung[];
	}

	const props: Props = $props();

	// Lokaler Stand für sofortige Rückmeldung; bei Fehler zurück auf den letzten gespeicherten Stand
	let favorite = $state(false);
	let ratings = $state<Bewertung[]>([]);
	$effect.pre(() => {
		favorite = props.favorite;
		ratings = props.ratings;
	});
	let speichert = $state(false);

	const aktivKlasse: Record<Urteil, string> = {
		gut: 'bg-green-100 dark:bg-green-900/50 ring-2 ring-green-400 dark:ring-green-500',
		geht: 'bg-amber-100 dark:bg-amber-900/50 ring-2 ring-amber-400 dark:ring-amber-500',
		nicht: 'bg-red-100 dark:bg-red-900/50 ring-2 ring-red-300 dark:ring-red-500'
	};

	async function senden(body: object, vorher: { favorite: boolean; ratings: Bewertung[] }) {
		speichert = true;
		try {
			const res = await fetch(`/api/recipes/${props.recipeId}/bewertung`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) throw new Error();
			const d = await res.json();
			favorite = d.favorite;
			ratings = d.ratings;
		} catch {
			favorite = vorher.favorite;
			ratings = vorher.ratings;
			addToast('Speichern hat nicht geklappt', 'error');
		} finally {
			speichert = false;
		}
	}

	function favoritUmschalten() {
		const vorher = { favorite, ratings };
		favorite = !favorite;
		senden({ favorite }, vorher);
	}

	function bewerten(personId: string, urteil: Urteil) {
		const vorher = { favorite, ratings };
		// Nochmal tippen nimmt die Bewertung zurück
		const neu = urteilVon(ratings, personId) === urteil ? null : urteil;
		ratings = neu
			? [...ratings.filter((r) => r.personId !== personId), { personId, urteil: neu }]
			: ratings.filter((r) => r.personId !== personId);
		senden({ ratings: { [personId]: neu } }, vorher);
	}
</script>

<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 sm:p-6 animate-fade-up">
	<div class="flex items-center justify-between gap-3 mb-4">
		<h2 class="font-baloo font-bold text-xl text-stone-900 dark:text-stone-100">😋 Wem schmeckt's?</h2>
		<button
			onclick={favoritUmschalten}
			aria-pressed={favorite}
			class="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-2xl font-baloo font-bold text-sm transition-all active:scale-95 cursor-pointer
			{favorite
				? 'bg-amber-400 text-stone-900 shadow-sm'
				: 'bg-amber-50 dark:bg-stone-700 text-stone-500 dark:text-stone-300 border border-orange-100 dark:border-stone-600 hover:bg-orange-100 dark:hover:bg-stone-600'}"
		>
			<span class="text-lg leading-none {favorite ? '' : 'grayscale opacity-60'}">⭐</span>
			{favorite ? 'Favorit' : 'Als Favorit'}
		</button>
	</div>

	{#if props.personen.length === 0}
		<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito">
			Lege unter <a href="/household" class="text-orange-700 dark:text-orange-400 font-semibold hover:underline">Haushalt</a> fest, wer mitisst (z. B. Jan, Tristan, Finn) – dann kannst du hier für jeden festhalten, ob es geschmeckt hat.
		</p>
	{:else}
		<ul class="divide-y divide-stone-100 dark:divide-stone-700">
			{#each props.personen as person (person.id)}
				{@const aktuell = urteilVon(ratings, person.id)}
				<li class="flex items-center justify-between gap-3 py-2">
					<div class="min-w-0">
						<p class="font-baloo font-bold text-stone-800 dark:text-stone-200 truncate">{person.name}</p>
						<p class="text-xs font-nunito text-stone-500 dark:text-stone-400">
							{aktuell ? URTEIL_INFO[aktuell].label : 'noch nicht probiert'}
						</p>
					</div>
					<div class="flex gap-2 shrink-0" role="group" aria-label="Wie schmeckt es {person.name}?">
						{#each URTEILE as urteil}
							<button
								onclick={() => bewerten(person.id, urteil)}
								disabled={speichert}
								aria-pressed={aktuell === urteil}
								aria-label="{person.name}: {URTEIL_INFO[urteil].label}"
								title={URTEIL_INFO[urteil].label}
								class="w-12 h-12 rounded-2xl text-2xl flex items-center justify-center transition-all active:scale-90 cursor-pointer disabled:cursor-wait
								{aktuell === urteil
									? aktivKlasse[urteil]
									: 'bg-stone-50 dark:bg-stone-700 grayscale opacity-50 hover:opacity-100 hover:grayscale-0'}"
							>
								{URTEIL_INFO[urteil].emoji}
							</button>
						{/each}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
