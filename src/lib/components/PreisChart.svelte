<script lang="ts">
	import { formatPreis } from '$lib/pantry';
	import { monatAus, monatKurz, monatsZahl, type MonatsPreis } from '$lib/preise';
	import { datumMitTag, formatMenge, linienStuecke, monatsAnfang, monatsEnde, preisTicks, tagZahl, type Kauf } from '$lib/preisChart';

	let { punkte, monate, unit }: { punkte: Kauf[]; monate: MonatsPreis[]; unit: string } = $props();

	const HOEHE = 260;
	const RAND = { links: 54, rechts: 14, oben: 28, unten: 28 };
	/** Halbe Trefferfläche: 44 px um jeden Punkt. */
	const TREFFER = 22;

	let breite = $state(320);
	let auswahl = $state<{ punkt: number } | { monat: string } | null>(null);
	let fokus = $state(0);
	let svg = $state<SVGSVGElement>();

	const je = $derived(unit === 'kg' ? 'je kg' : 'je Stück');
	const vonTag = $derived(monatsAnfang(monate[0].monat));
	const bisTag = $derived(monatsEnde(monate[monate.length - 1].monat));
	const ticks = $derived.by(() => {
		const werte = [...punkte.map((p) => p.paidUnitCents), ...punkte.map((p) => p.shelfUnitCents), ...monate.map((m) => m.cent)];
		return preisTicks(Math.min(...werte), Math.max(...werte));
	});

	const x = (tag: number) => RAND.links + 8 + ((tag - vonTag) / Math.max(1, bisTag - vonTag)) * (breite - RAND.links - RAND.rechts - 16);
	const y = (cent: number) => HOEHE - RAND.unten - ((cent - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (HOEHE - RAND.oben - RAND.unten);
	const monatsMitte = (monat: string) => x((monatsAnfang(monat) + monatsEnde(monat)) / 2);

	const orte = $derived(punkte.map((p) => ({ x: x(tagZahl(p.datum)), y: y(p.paidUnitCents) })));

	// Monatsbeschriftung: nur so viele, wie nebeneinander Platz haben.
	const monatsTicks = $derived.by(() => {
		const erster = monatsZahl(monate[0].monat);
		const anzahl = monatsZahl(monate[monate.length - 1].monat) - erster + 1;
		const platz = Math.max(1, Math.floor((breite - RAND.links - RAND.rechts) / 62));
		const schritt = Math.max(1, Math.ceil(anzahl / platz));
		return Array.from({ length: Math.ceil(anzahl / schritt) }, (_, i) => monatAus(erster + i * schritt));
	});

	const linien = $derived(
		linienStuecke(monate).map((stueck) =>
			stueck.length > 1
				? stueck.map((m) => `${monatsMitte(m.monat)},${y(m.cent)}`).join(' ')
				: `${x(monatsAnfang(stueck[0].monat))},${y(stueck[0].cent)} ${x(monatsEnde(stueck[0].monat))},${y(stueck[0].cent)}`
		)
	);

	// Lücken, die breit genug sind, werden auch benannt.
	const luecken = $derived.by(() => {
		const s = linienStuecke(monate);
		return s.slice(1).flatMap((stueck, i) => {
			const a = x(monatsEnde(s[i][s[i].length - 1].monat));
			const b = x(monatsAnfang(stueck[0].monat));
			return b - a > 80 ? [(a + b) / 2] : [];
		});
	});

	const gewaehlt = $derived(auswahl && 'punkt' in auswahl ? punkte[auswahl.punkt] : null);
	const gewaehlterMonat = $derived(auswahl && 'monat' in auswahl ? auswahl.monat : null);
	const monatsWert = $derived(monate.find((m) => m.monat === gewaehlterMonat));
	const fadenX = $derived(auswahl ? ('punkt' in auswahl ? orte[auswahl.punkt]?.x : monatsMitte(auswahl.monat)) : null);

	function zeige(e: PointerEvent) {
		const r = svg!.getBoundingClientRect();
		const px = e.clientX - r.left;
		const py = e.clientY - r.top;
		let naechster = -1;
		let abstand = TREFFER;
		orte.forEach((o, i) => {
			const d = Math.hypot(o.x - px, o.y - py);
			if (d <= abstand) {
				naechster = i;
				abstand = d;
			}
		});
		if (naechster >= 0) {
			auswahl = { punkt: naechster };
			fokus = naechster;
			return;
		}
		const anteil = (px - x(vonTag)) / Math.max(1, x(bisTag) - x(vonTag));
		const tag = vonTag + Math.min(1, Math.max(0, anteil)) * (bisTag - vonTag);
		auswahl = { monat: new Date(Math.round(tag) * 86_400_000).toISOString().slice(0, 7) };
	}

	function waehle(i: number) {
		auswahl = { punkt: i };
		fokus = i;
	}

	function taste(e: KeyboardEvent, i: number) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			waehle(i);
			return;
		}
		const ziel =
			e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? punkte.length - 1 : null;
		if (ziel === null) return;
		e.preventDefault();
		const n = Math.min(punkte.length - 1, Math.max(0, ziel));
		svg?.querySelector<SVGGElement>(`[data-punkt="${n}"]`)?.focus();
	}

	const punktName = (p: Kauf) => `${datumMitTag(p.datum)}: ${formatPreis(p.paidUnitCents)} ${je} bezahlt${p.promo ? ', Aktion' : ''}`;
	const raute = (cx: number, cy: number, r: number) => `M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`;
</script>

<div class="chart" bind:clientWidth={breite}>
	<svg bind:this={svg} width={breite} height={HOEHE} role="group" aria-label="Preisdiagramm in Euro {je}. Pfeiltasten wechseln zwischen den Käufen." onpointerdown={zeige} onpointermove={zeige}>
		<text class="achse" x="4" y="14">€ {je}</text>
		{#each ticks as t (t)}
			<line class="raster" x1={RAND.links} x2={breite - RAND.rechts} y1={y(t)} y2={y(t)} />
			<text class="achse" x={RAND.links - 6} y={y(t) + 4} text-anchor="end">{formatPreis(t).replace(' €', '')}</text>
		{/each}
		{#each monatsTicks as m, i (m)}
			<text class="achse" x={Math.min(breite - 24, Math.max(RAND.links + 18, monatsMitte(m)))} y={HOEHE - 8} text-anchor="middle">{monatKurz(m)}</text>
		{/each}
		{#each luecken as lx, i (i)}
			<text class="achse" x={lx} y={HOEHE - RAND.unten - 6} text-anchor="middle">keine Bons</text>
		{/each}

		{#if fadenX !== null}
			<line class="faden" x1={fadenX} x2={fadenX} y1={RAND.oben - 6} y2={HOEHE - RAND.unten} />
		{/if}

		{#each linien as l, i (i)}
			<polyline class="linie" points={l} />
		{/each}

		{#each punkte as p, i (i)}
			{@const o = orte[i]}
			<g
				class="punkt"
				data-punkt={i}
				role="button"
				tabindex={i === Math.min(fokus, punkte.length - 1) ? 0 : -1}
				aria-label={punktName(p)}
				onfocus={(e) => {
					// Nur Tastatur-Fokus wählt aus: beim Antippen entscheidet der nächstgelegene Punkt, nicht der oberste.
					if (e.currentTarget.matches(':focus-visible')) waehle(i);
				}}
				onclick={(e) => e.detail === 0 && waehle(i)}
				onkeydown={(e) => taste(e, i)}
			>
				{#if auswahl && 'punkt' in auswahl && auswahl.punkt === i}
					<circle class="ring" cx={o.x} cy={o.y} r="10" />
				{/if}
				{#if p.promo}
					<path class="marke" d={raute(o.x, o.y, 7)} />
				{:else}
					<circle class="marke" cx={o.x} cy={o.y} r="5" />
				{/if}
			</g>
		{/each}
	</svg>

	<ul class="legende" aria-label="Legende">
		<li><svg width="18" height="12" aria-hidden="true"><line class="linie" x1="1" x2="17" y1="6" y2="6" /></svg>Regalpreis (Monats-Median)</li>
		<li><svg width="14" height="14" aria-hidden="true"><circle class="marke" cx="7" cy="7" r="5" /></svg>bezahlt</li>
		{#if punkte.some((p) => p.promo)}
			<li><svg width="16" height="16" aria-hidden="true"><path class="marke" d={raute(8, 8, 7)} /></svg>Aktion (bezahlt)</li>
		{/if}
	</ul>

	<div class="info" aria-live="polite">
		{#if gewaehlt}
			<p class="titel">{datumMitTag(gewaehlt.datum)}</p>
			<dl>
				<dt>Bezahlt</dt>
				<dd class="stark">{formatPreis(gewaehlt.paidUnitCents)} {je}</dd>
				<dt>Regalpreis</dt>
				<dd>{formatPreis(gewaehlt.shelfUnitCents)} {je}</dd>
				{#if gewaehlt.shelfUnitCents > gewaehlt.paidUnitCents}
					<dt>Gespart{gewaehlt.promo ? ' (Aktion)' : ''}</dt>
					<dd>{formatPreis(Math.round((gewaehlt.shelfUnitCents - gewaehlt.paidUnitCents) * gewaehlt.qty))}</dd>
				{/if}
				<dt>Menge</dt>
				<dd>{formatMenge(gewaehlt.qty, unit)}</dd>
				<dt>Shop</dt>
				<dd>{gewaehlt.shop || 'unbekannt'}</dd>
			</dl>
		{:else if gewaehlterMonat}
			<p class="titel">{monatKurz(gewaehlterMonat)}</p>
			<p>{monatsWert ? `Regalpreis im Monat (Median): ${formatPreis(monatsWert.cent)} ${je}` : 'In diesem Monat keine Bons mit diesem Artikel.'}</p>
		{:else}
			<p>Tippe auf einen Punkt für Datum, Preis, Menge und Shop.</p>
		{/if}
	</div>
</div>

<style>
	.chart {
		--flaeche: #ffffff;
		--reihe-linie: #ea580c;
		--reihe-punkt: #2563eb;
		--raster: #ece7e1;
		--achse: #6b625c;
		--text: #1c1917;
		min-width: 0;
		font-variant-numeric: tabular-nums;
	}
	:global(.dark) .chart {
		--flaeche: #292524;
		--reihe-linie: #ea6a1f;
		--reihe-punkt: #3b82f6;
		--raster: #44403c;
		--achse: #b7afa8;
		--text: #f5f5f4;
	}
	svg {
		display: block;
		overflow: visible;
	}
	.chart > svg {
		touch-action: pan-y;
		cursor: crosshair;
	}
	.achse {
		fill: var(--achse);
		font-size: 12px;
		font-weight: 500;
	}
	.raster,
	.faden {
		stroke: var(--raster);
		stroke-width: 1;
	}
	.faden {
		stroke: var(--achse);
	}
	.linie {
		fill: none;
		stroke: var(--reihe-linie);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.marke {
		fill: var(--reihe-punkt);
		stroke: var(--flaeche);
		stroke-width: 2;
		paint-order: stroke;
	}
	.punkt {
		cursor: pointer;
		outline: none;
	}
	.ring {
		fill: none;
		stroke: var(--text);
		stroke-width: 2;
	}
	.punkt:focus-visible .ring {
		stroke-width: 3;
	}
	.legende {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin-top: 8px;
		font-size: 13px;
		color: var(--achse);
	}
	.legende li {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.info {
		margin-top: 12px;
		min-height: 9.5rem;
		padding: 12px 14px;
		border: 1px solid var(--raster);
		border-radius: 16px;
		font-size: 14px;
		color: var(--text);
	}
	.info .titel {
		font-weight: 700;
		margin-bottom: 4px;
	}
	.info dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 2px 16px;
	}
	.info dt {
		color: var(--achse);
	}
	.info dd {
		text-align: right;
		overflow-wrap: anywhere;
	}
	.info .stark {
		font-weight: 700;
	}
</style>
