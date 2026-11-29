import { h, svg } from './ui';
import type { CopyKey } from './i18n';

/**
 * Brightness and glare checklist for the distance screen. Peek Acuity's protocol requires the phone screen at full
 * brightness (Bastawrous et al. 2015, JAMA Ophthalmol), and glare or a dark room changes how readable the E is.
 * Text only: no new spoken line, so the flow and its audio clips stay as they were.
 */
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  window: '<rect x="4" y="3.5" width="16" height="17" rx="1.5"/><path d="M12 3.5v17M4 12h16"/>',
  bulb: '<path d="M9 17.5h6M10 20.5h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
} as const;

const icon = (name: keyof typeof ICONS) =>
  svg(`<svg class="prep-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`);

export function prepChecklist(tx: (k: CopyKey) => string): HTMLElement {
  const row = (ic: keyof typeof ICONS, key: CopyKey, id: string) => h('li', { 'data-testid': `prep-${id}` }, icon(ic), h('span', {}, tx(key)));
  return h(
    'section',
    { class: 'prep', 'data-testid': 'prep' },
    h('p', { class: 'prep-title' }, tx('prep.title')),
    h('ul', {}, row('sun', 'prep.bright', 'bright'), row('window', 'prep.glare', 'glare'), row('bulb', 'prep.lights', 'lights')),
  );
}
