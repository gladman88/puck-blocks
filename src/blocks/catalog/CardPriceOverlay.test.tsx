import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { CardPriceOverlay, CardTitle, type CardPriceOverlayProps } from './CardPriceOverlay';
import { STRINGS, type CardPrices } from '../VehicleCatalog';

afterEach(cleanup);

const NB = '\u00a0';
const prices: CardPrices = {
  per_day_min: '1666.01',
  per_day_max: '2200.00',
  day_price: '2200.00',
  quotes: [
    { days: 7, total: '12600.00', discount_pct: 18 },
    { days: 14, total: '23800.40', discount_pct: 23 },
    { days: 30, total: '126000.00', discount_pct: 35 },
  ],
  month_discount_pct: 35,
};

function renderOverlay(over: Partial<CardPriceOverlayProps> = {}) {
  return render(
    <CardPriceOverlay
      statusText="Свободна сейчас"
      statusTone="available"
      prices={prices}
      strings={STRINGS.ru}
      {...over}
    />,
  );
}

describe('CardPriceOverlay', () => {
  it('status, one 1-day price (no range) and the sums rounded up', () => {
    const { container } = renderOverlay();
    expect(container.querySelector('.sb-vcard__status--available')?.textContent).toBe('Свободна сейчас');
    const range = container.querySelector('.sb-vcard__range')!;
    expect(range.querySelector('small')?.textContent).toBe('в сутки');
    expect(range.querySelector('b')?.textContent).toBe(`2${NB}200${NB}฿`);
    expect(range.textContent).not.toContain('–');
    expect(Array.from(container.querySelectorAll('.sb-vcard__tile-sum')).map((n) => n.textContent)).toEqual([
      `12${NB}600${NB}฿`,
      `23${NB}801${NB}฿`,
      `126${NB}000${NB}฿`,
    ]);
    expect(container.querySelector('.sb-vcard__tiles')?.classList.contains('sb-vcard__tiles--xl')).toBe(true);
    expect(container.querySelector('[class*="--fraction"]')).toBeNull();
  });

  it('a badge on every term with a discount; the last tile is the highlighted one', () => {
    const { container } = renderOverlay();
    const tiles = Array.from(container.querySelectorAll('.sb-vcard__tile'));
    expect(tiles.map((t) => t.querySelector('.sb-vcard__flag')?.textContent)).toEqual(['−18%', '−23%', '−35%']);
    expect(tiles.map((t) => t.classList.contains('sb-vcard__tile--best'))).toEqual([false, false, true]);
  });

  it('terms [3, 7, 14]: badges 8 / 17 / 24, the 14-day one highlighted; discount 0 — no badge', () => {
    const { container } = renderOverlay({
      prices: {
        per_day_min: '9000.00',
        per_day_max: '12000.00',
        day_price: '12000.00',
        month_discount_pct: 24,
        quotes: [
          { days: 3, total: '33000.00', discount_pct: 8 },
          { days: 7, total: '70000.00', discount_pct: 17 },
          { days: 14, total: '128000.00', discount_pct: 24 },
        ],
      },
    });
    expect(Array.from(container.querySelectorAll('.sb-vcard__flag')).map((f) => f.textContent)).toEqual([
      '−8%',
      '−17%',
      '−24%',
    ]);
    expect(container.querySelector('.sb-vcard__tile--best .sb-vcard__tile-days')?.textContent).toBe('14 дней');
    cleanup();
    const zero = renderOverlay({
      prices: { ...prices, quotes: [{ days: 3, total: '6000.00', discount_pct: 0 }, { days: 7, total: '12600.00', discount_pct: 5 }] },
    });
    expect(Array.from(zero.container.querySelectorAll('.sb-vcard__flag')).map((f) => f.textContent)).toEqual(['−5%']);
  });

  it('older backend: price is per_day_max, only the last term has a badge (month_discount_pct)', () => {
    const { container } = renderOverlay({
      prices: {
        per_day_min: '1666.01',
        per_day_max: '2200.00',
        month_discount_pct: 34.6,
        quotes: [{ days: 7, total: '12600.00' }, { days: 30, total: '126000.00' }],
      },
    });
    expect(container.querySelector('.sb-vcard__range b')?.textContent).toBe(`2${NB}200${NB}฿`);
    expect(Array.from(container.querySelectorAll('.sb-vcard__flag')).map((f) => f.textContent)).toEqual(['−35%']);
  });

  it('day_price wins over per_day_max', () => {
    const { container } = renderOverlay({ prices: { ...prices, day_price: '2000.00' } });
    expect(container.querySelector('.sb-vcard__range b')?.textContent).toBe(`2${NB}000${NB}฿`);
  });

  it('tones: free is amber, busy is plain', () => {
    const free = renderOverlay({ statusTone: 'free', statusText: 'Освободится 14 октября' });
    expect(free.container.querySelector('.sb-vcard__status--free')?.textContent).toBe('Освободится 14 октября');
    cleanup();
    const busy = renderOverlay({ statusTone: 'busy', statusText: 'Занята' });
    const status = busy.container.querySelector('.sb-vcard__status')!;
    expect(status.className).toBe('sb-vcard__status');
  });

  it('no prices: «по запросу» / «on request», no from-price, no tiles', () => {
    const ru = renderOverlay({ prices: null });
    expect(ru.container.querySelector('.sb-vcard__range')?.textContent).toBe('по запросу');
    expect(ru.container.querySelector('.sb-vcard__tiles')).toBeNull();
    cleanup();
    const en = renderOverlay({ prices: null, strings: STRINGS.en });
    expect(en.container.querySelector('.sb-vcard__range')?.textContent).toBe('on request');
  });

  it('en: «per day» caption and «N days» tiles', () => {
    const { container } = renderOverlay({ strings: STRINGS.en });
    expect(container.querySelector('.sb-vcard__range small')?.textContent).toBe('per day');
    expect(Array.from(container.querySelectorAll('.sb-vcard__tile-days')).map((n) => n.textContent)).toEqual([
      '7 days',
      '14 days',
      '30 days',
    ]);
  });

  it('dimmed row and the status slot', () => {
    const { container } = renderOverlay({ dimmed: true, statusSlot: <span className="slot">x</span> });
    expect(container.querySelector('.sb-vcard__st.is-copied .slot')).not.toBeNull();
  });
});

describe('CardTitle', () => {
  it('name, year and category with a dot between', () => {
    const { container, getByRole } = render(<CardTitle name="BYD Seal 308" year={2024} categoryName="EVs" />);
    expect(getByRole('heading', { name: 'BYD Seal 308' })).toBeTruthy();
    expect(container.querySelector('.sb-vcard__sub')?.textContent).toBe('2024EVs');
    expect(container.querySelector('.sb-vcard__sub i')).not.toBeNull();
  });

  it('no year and no category → no sub line', () => {
    const { container } = render(<CardTitle name="X" year={null} categoryName={null} />);
    expect(container.querySelector('.sb-vcard__sub')).toBeNull();
  });
});
