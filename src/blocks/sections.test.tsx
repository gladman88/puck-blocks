import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { StatCounters } from './StatCounters';
import { FeatureCards } from './FeatureCards';
import { TermsAccordion } from './TermsAccordion';
import { ReviewsCarousel } from './ReviewsCarousel';
import { AboutPromo } from './AboutPromo';

describe('StatCounters', () => {
  it('renders one card per item', () => {
    const { container } = render(
      <StatCounters items={[{ value: '40+', text: 'машин' }, { value: '35+', text: 'байков' }]} />,
    );
    expect(container.querySelectorAll('.sb-stat').length).toBe(2);
    expect(container.textContent).toContain('40+');
  });
});

describe('FeatureCards', () => {
  it('renders titles and drops a javascript: icon URL', () => {
    const { container } = render(
      <FeatureCards
        items={[
          { icon: 'javascript:alert(1)', title: 'Безопасно', text: 't' },
          { icon: 'https://cdn/x.svg', title: 'С иконкой', text: 't' },
        ]}
      />,
    );
    const imgs = container.querySelectorAll('img.sb-feature__icon');
    expect(imgs.length).toBe(1); // unsafe icon dropped, safe one kept
    expect(imgs[0].getAttribute('src')).toBe('https://cdn/x.svg');
    expect(container.querySelectorAll('.sb-feature').length).toBe(2);
  });
});

describe('TermsAccordion', () => {
  it('renders a <details> per item', () => {
    const { container } = render(
      <TermsAccordion items={[{ title: 'A', content: 'a' }, { title: 'B', content: 'b' }]} />,
    );
    expect(container.querySelectorAll('details.sb-term').length).toBe(2);
    expect(container.querySelector('summary')?.textContent).toBe('A');
  });
});

describe('ReviewsCarousel', () => {
  it('renders one text card per non-empty review', () => {
    const { container } = render(
      <ReviewsCarousel
        textReviews={[
          { name: 'Иван', rating: 5, text: 'Отлично' },
          { name: 'Пётр', text: 'Класс' },
          { name: '', text: '' }, // empty → dropped
        ]}
      />,
    );
    expect(container.querySelectorAll('.sb-rcard').length).toBe(2);
  });

  it('embeds a YouTube poster for a media review', () => {
    const { container } = render(
      <ReviewsCarousel mediaReviews={[{ videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }]} />,
    );
    const poster = container.querySelector('.sb-video__poster img') as HTMLImageElement | null;
    expect(poster?.src).toContain('img.youtube.com/vi/dQw4w9WgXcQ');
  });

  it('review media photo without caption gets descriptive alt', () => {
    const { container } = render(<ReviewsCarousel mediaReviews={[{ photo: 'https://cdn/a.png' }]} />);
    expect(container.querySelector('.sb-rmedia__photo')?.getAttribute('alt')).toBe('Фото из отзыва клиента Shiba Cars');
  });

  it('video preview has alt', () => {
    const { container } = render(
      <ReviewsCarousel mediaReviews={[{ videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }]} />,
    );
    expect(container.querySelector('.sb-video__poster img')?.getAttribute('alt')).toBe('Видео-отзыв');
  });

  it('shows «Читать полностью» when a review has a screenshot', () => {
    const { container, getByText } = render(
      <ReviewsCarousel textReviews={[{ name: 'A', text: 'ok', screenshot: 'https://cdn/a.png' }]} />,
    );
    expect(getByText('Читать полностью')).toBeTruthy();
    expect(container.querySelector('.sb-lightbox')).toBeNull(); // closed until clicked
  });

  it('renders text and media in two separate carousels', () => {
    const { container } = render(
      <ReviewsCarousel
        textReviews={[{ name: 'A', rating: 4, text: 'ok' }]}
        mediaReviews={[{ videoUrl: 'https://youtu.be/dQw4w9WgXcQ' }]}
      />,
    );
    expect(container.querySelectorAll('.sb-carousel').length).toBe(2);
    expect(container.querySelector('.sb-rcard__stars')?.getAttribute('aria-label')).toBe('4 из 5');
  });

  it('English page (puck metadata locale) gets English labels', () => {
    const { container } = render(
      <ReviewsCarousel
        puck={{ metadata: { locale: 'en' } }}
        textReviews={[{ name: 'A', rating: 5, text: 'ok', screenshot: 'https://cdn/a.png' }]}
        mediaReviews={[{ videoUrl: 'https://example.com/v.mp4' }]}
      />,
    );
    expect(container.querySelector('.sb-rcard__more')?.textContent).toBe('Read full review');
    expect(container.querySelector('.sb-video__link')?.textContent).toContain('Watch video');
    expect(container.querySelector('.sb-rcard__stars')?.getAttribute('aria-label')).toBe('5 out of 5');
    expect(container.querySelector('.sb-carousel__nav button')?.getAttribute('aria-label')).toBe('Previous');
  });
});

describe('AboutPromo', () => {
  it('renders without grid when there is no image', () => {
    const { container } = render(<AboutPromo heading="H" text="t" />);
    expect(container.querySelector('.sb-about__grid')).toBeNull();
    expect(container.querySelector('.sb-h2')?.textContent).toBe('H');
  });

  it('adds the reverse modifier when image is on the left', () => {
    const { container } = render(
      <AboutPromo heading="H" image="https://cdn/x.jpg" imagePosition="left" />,
    );
    expect(container.querySelector('section.sb-about--reverse')).not.toBeNull();
    expect(container.querySelector('img.sb-about__img')?.getAttribute('src')).toBe('https://cdn/x.jpg');
  });

  it('renders a video in the media column (no image needed)', () => {
    const { container } = render(
      <AboutPromo heading="H" videoUrl="https://youtu.be/dQw4w9WgXcQ" />,
    );
    expect(container.querySelector('.sb-about__grid')).not.toBeNull();
    expect(container.querySelector('.sb-video__poster')).not.toBeNull();
  });
});
