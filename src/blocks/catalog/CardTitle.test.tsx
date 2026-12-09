import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { CardTitle } from './CardPriceOverlay';

describe('CardTitle', () => {
  it('links the name to the model page when href is given (vehicle window on the site)', () => {
    const html = renderToStaticMarkup(<CardTitle name="Jaecoo J6" year={2026} categoryName="Электрокары" href="/ru/cars/jaecoo-j6" />);
    expect(html).toContain('<a class="sb-vcard__name-link" href="/ru/cars/jaecoo-j6">Jaecoo J6</a>');
  });

  it('plain name without href (standalone catalog, FMS)', () => {
    const html = renderToStaticMarkup(<CardTitle name="Jaecoo J6" year={2026} categoryName={null} />);
    expect(html).not.toContain('<a');
    expect(html).toContain('Jaecoo J6');
  });
});
