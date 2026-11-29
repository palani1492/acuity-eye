/** Chart-type setting (tumbling E by default; letters and pictures are previews). Mounted on home and on screener setup. */
import type { CopyKey } from './i18n';
import { getSettings, setSettings } from './store';
import { CHART_TYPES, isCappedChart, validChart } from './optotypes';
import { h } from './ui';

export function chartPicker(tx: (key: CopyKey) => string, onChange?: () => void): HTMLElement {
  const s = getSettings();
  const chip = h('p', { class: 'preview-chip', 'data-testid': 'chart-preview', hidden: s.chart !== 'pictures' }, tx('opt.preview'));
  const sel = h(
    'select',
    {
      'aria-label': tx('opt.chart'),
      'data-testid': 'chart-select',
      onchange: (e: Event) => {
        const v = (e.target as HTMLSelectElement).value;
        setSettings({ chart: validChart(v) ? v : 'e' });
        chip.hidden = !isCappedChart(validChart(v) ? v : 'e');
        onChange?.();
      },
    },
    ...CHART_TYPES.map((c) => h('option', { value: c, selected: c === s.chart }, tx(`opt.chart.${c}` as CopyKey))),
  );
  return h(
    'details',
    { class: 'chart-pick', open: s.chart === 'pictures', 'data-testid': 'chart-pick' },
    h('summary', {}, tx('opt.chart')),
    sel,
    chip,
  );
}
