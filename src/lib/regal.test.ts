import { describe, it, expect } from 'vitest';
import { etikett, fachVon, glasFarbe, istAbgelaufen, setzeAbgelaufen } from './regal';

const jetzt = new Date(2026, 11, 16, 12);

describe('Regal: Fach', () => {
	it('teilt Gewürze nach Namen auf', () => {
		const f = (name: string) => fachVon({ name, category: 'spice' });
		expect(f('Szechuanpfeffer')).toBe('Salz & Pfeffer');
		expect(f('Lamm-Gewürzsalz')).toBe('Salz & Pfeffer');
		expect(f('Italienische Kräuter')).toBe('Kräuter');
		expect(f('Magic Dust BBQ Rub')).toBe('Mischungen & Rubs');
		expect(f('Thai-Curry rot')).toBe('Mischungen & Rubs');
		expect(f('Kreuzkümmel')).toBe('Gewürze');
	});
	it('andere Kategorien bleiben in ihrem Fach', () => {
		expect(fachVon({ name: 'Pfeffersauce', category: 'sauce' })).toBe('Saucen');
		expect(fachVon({ name: 'Olivenöl', category: 'oil' })).toBe('Öle & Fette');
	});
	it('hat für jeden Artikel eine Farbe', () => {
		expect(glasFarbe({ name: 'Paprikapulver', category: 'spice' })).toBe('#c2331a');
		expect(glasFarbe({ name: 'Irgendwas', category: 'drink' })).toMatch(/^#[0-9a-f]{6}$/);
	});
});

describe('Regal: Haltbarkeit aus der Notiz', () => {
	it('erkennt abgelaufene Angaben', () => {
		for (const n of ['MHD abgelaufen', 'Foto 12.12., MHD 2016', 'MHD 15.12.2026', 'MHD 11/2026', 'ganz, Kalami MHD abgelaufen']) {
			expect(istAbgelaufen(n, jetzt), n).toBe(true);
		}
	});
	it('lässt Haltbares in Ruhe', () => {
		for (const n of ['', 'Foto 12.12., 50 g', 'MHD 17.03.2029, neu', 'MHD 16.12.2026', 'MHD 12/2026', 'MHD 2026']) {
			expect(istAbgelaufen(n, jetzt), n).toBe(false);
		}
	});
	it('setzt und entfernt den Vermerk, ohne den Rest der Notiz zu verlieren', () => {
		expect(setzeAbgelaufen('', true, jetzt)).toBe('MHD abgelaufen');
		expect(setzeAbgelaufen('50 g', true, jetzt)).toBe('50 g, MHD abgelaufen');
		expect(setzeAbgelaufen('50 g, MHD abgelaufen', false, jetzt)).toBe('50 g');
		expect(setzeAbgelaufen('MHD 2016, Glas', false, jetzt)).toBe('Glas');
		expect(setzeAbgelaufen('MHD 2016, MHD 03/2029', false, jetzt)).toBe('MHD 03/2029');
		expect(setzeAbgelaufen('x'.repeat(200), true, jetzt)).toHaveLength(200);
	});
});

it('Etikett bekommt weiche Trennstellen', () => {
	expect(etikett('Bockshornklee')).toBe('Bockshorn­klee');
	expect(etikett('Salz')).toBe('Salz');
});
