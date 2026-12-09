import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { SiteHeader } from './SiteHeader';
import { Footer } from './Footer';
import { LeadForm } from './LeadForm';
import { LanguageSwitcher } from '../components/LanguageSwitcher';

// The drawer portals to document.body — unmount between tests so open drawers
// from one test can't leak into another's document-scoped queries.
afterEach(cleanup);

describe('SiteHeader', () => {
  it('turns solid (is-scrolled) once the page is scrolled, transparent at the top', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
    const { container } = render(<SiteHeader logoText="SHIBA" links={[]} />);
    const header = container.querySelector('header.sb-header')!;
    expect(header.classList.contains('is-scrolled')).toBe(false);
    (window as unknown as { scrollY: number }).scrollY = 120;
    fireEvent.scroll(window);
    expect(header.classList.contains('is-scrolled')).toBe(true);
    (window as unknown as { scrollY: number }).scrollY = 0;
    fireEvent.scroll(window);
    expect(header.classList.contains('is-scrolled')).toBe(false);
  });
  it('renders safe nav links and drops javascript: links', () => {
    const { container } = render(
      <SiteHeader
        logoText="SHIBA"
        links={[
          { label: 'Авто', href: '#car' },
          { label: 'Зло', href: 'javascript:alert(1)' },
        ]}
        whatsapp="https://wa.me/1"
      />,
    );
    const navLinks = container.querySelectorAll('.sb-header__nav a');
    expect(navLinks.length).toBe(1);
    expect(navLinks[0].textContent).toBe('Авто');
    expect(container.querySelector('.sb-header__contacts .sb-icon-link')).not.toBeNull();
  });

  it('normalizes a bare phone number to a tel: link (rendered as text)', () => {
    const { container } = render(<SiteHeader logoText="X" links={[]} phone="+66 95 965 7805" />);
    expect(container.querySelector('a.sb-header__phone')?.getAttribute('href')).toBe('tel:+66959657805');
  });

  it('adds a channel class to header social links for brand styling', () => {
    const { container } = render(
      <SiteHeader
        logoText="X"
        links={[]}
        instagram="https://instagram.com/x"
        whatsapp="https://wa.me/1"
        telegram="https://t.me/x"
      />,
    );
    expect(container.querySelector('.sb-header__contacts .sb-icon-link--instagram')).not.toBeNull();
    expect(container.querySelector('.sb-header__contacts .sb-icon-link--whatsapp')).not.toBeNull();
    expect(container.querySelector('.sb-header__contacts .sb-icon-link--telegram')).not.toBeNull();
  });

  it('uses a clean Instagram outline and Telegram plane without nested circles', () => {
    const { container } = render(
      <SiteHeader
        logoText="X"
        links={[]}
        instagram="https://instagram.com/x"
        telegram="https://t.me/x"
      />,
    );
    const instagram = container.querySelector('.sb-icon-link--instagram svg');
    const telegramPath = container.querySelector('.sb-icon-link--telegram svg path');

    expect(instagram?.classList.contains('sb-ico--instagram')).toBe(true);
    expect(telegramPath?.getAttribute('d')).not.toContain('A12 12');
    expect(telegramPath?.getAttribute('transform')).toBe('translate(-9 -9) scale(1.75)');
  });

  it('renders a call icon (tel:) for the mobile bar alongside the desktop text phone', () => {
    const { container } = render(<SiteHeader logoText="X" links={[]} phone="+66 95 965 7805" locale="en" />);
    const iconPhone = container.querySelector('.sb-header__contacts .sb-icon-link.sb-only-mobile');
    expect(iconPhone?.getAttribute('href')).toBe('tel:+66959657805');
  });

  it('opens a full-screen drawer (portaled) with nav + language flags and closes on link click', () => {
    const { container } = render(
      <SiteHeader
        logoText="SHIBA CARS"
        links={[{ label: 'Авто', href: '#car' }]}
        phone="+66959657805"
        whatsapp="https://wa.me/1"
        locale="ru"
      />,
    );
    const burger = container.querySelector('.sb-header__burger') as HTMLButtonElement;
    // Drawer is portaled to <body>, so it is NOT under `container`.
    expect(document.body.querySelector('.sb-drawer')).toBeNull();
    expect(burger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(burger);
    expect(document.body.querySelector('.sb-drawer')).not.toBeNull();
    expect(burger.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.sb-drawer__nav a')?.textContent).toBe('Авто');
    expect(document.querySelector('.sb-drawer .sb-lang--drawer')).not.toBeNull();

    fireEvent.click(document.querySelector('.sb-drawer__nav a') as Element);
    expect(document.body.querySelector('.sb-drawer')).toBeNull();
    expect(burger.getAttribute('aria-expanded')).toBe('false');
  });

  it('locks body scroll while open and restores it on Esc close', () => {
    const { container } = render(
      <SiteHeader logoText="X" links={[{ label: 'Авто', href: '#car' }]} locale="ru" />,
    );
    expect(document.body.style.overflow).toBe('');
    fireEvent.click(container.querySelector('.sb-header__burger') as Element);
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.body.querySelector('.sb-drawer')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('SiteHeader — linkBase', () => {
  const links = [
    { label: 'Авто', href: '#car' },
    { label: 'Блог', href: '/ru/blog' },
  ];
  it('no linkBase: anchors and the logo link stay as they are (default)', () => {
    const { container } = render(<SiteHeader logoText="X" links={links} locale="ru" />);
    expect(container.querySelector('.sb-header__brand')?.getAttribute('href')).toBe('/');
    expect([...container.querySelectorAll('.sb-header__nav a, nav a')].map((a) => a.getAttribute('href'))).toContain('#car');
  });
  it("linkBase='/ru': #car → /ru#car (bar and drawer), other links unchanged, logo → /ru", () => {
    const { container } = render(<SiteHeader logoText="X" links={links} locale="ru" linkBase="/ru" />);
    expect(container.querySelector('.sb-header__brand')?.getAttribute('href')).toBe('/ru');
    const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/ru#car');
    expect(hrefs).toContain('/ru/blog');
    expect(hrefs).not.toContain('#car');
    fireEvent.click(container.querySelector('.sb-header__burger') as Element);
    expect([...document.querySelectorAll('.sb-drawer__nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/ru#car',
      '/ru/blog',
    ]);
  });
});

describe('LanguageSwitcher', () => {
  it('renders both flags and marks the current locale active', () => {
    const { container } = render(<LanguageSwitcher current="ru" />);
    expect(container.querySelectorAll('.sb-lang__flag').length).toBe(2);
    expect(container.querySelector('.sb-lang__flag.is-active')?.getAttribute('hreflang')).toBe('ru');
  });

  it('swaps only the locale prefix, preserving subpath + hash', () => {
    window.history.pushState({}, '', '/ru/terms#contacts');
    const { container } = render(<LanguageSwitcher current="ru" />);
    const en = Array.from(container.querySelectorAll('.sb-lang__flag')).find(
      (a) => a.getAttribute('hreflang') === 'en',
    );
    expect(en?.getAttribute('href')).toBe('/en/terms#contacts');
    window.history.pushState({}, '', '/');
  });

  it('falls back to the locale root when the path has no known locale prefix', () => {
    window.history.pushState({}, '', '/terms');
    const { container } = render(<LanguageSwitcher current="ru" />);
    const en = Array.from(container.querySelectorAll('.sb-lang__flag')).find(
      (a) => a.getAttribute('hreflang') === 'en',
    );
    expect(en?.getAttribute('href')).toBe('/en');
    window.history.pushState({}, '', '/');
  });

  it('onSelect: renders buttons (no links) and reports only the inactive pick', () => {
    const onSelect = vi.fn();
    const { container } = render(<LanguageSwitcher current="ru" onSelect={onSelect} />);
    expect(container.querySelectorAll('a').length).toBe(0);
    const flags = container.querySelectorAll('button.sb-lang__flag');
    expect(flags.length).toBe(2);
    const [ru, en] = Array.from(flags);
    expect(ru.getAttribute('aria-pressed')).toBe('true');
    expect(ru.classList.contains('is-active')).toBe(true);
    expect(en.getAttribute('type')).toBe('button');

    fireEvent.click(ru);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(en);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('en');
  });
});

describe('Footer', () => {
  it('renders contacts (mailto/tel) and social icons', () => {
    const { container, getByText } = render(
      <Footer
        phone="+66959657805"
        email="a@b.com"
        whatsapp="https://wa.me/1"
        columns={[{ title: 'Авто', titleHref: '#car', links: [] }]}
      />,
    );
    expect(getByText('a@b.com')).toBeTruthy();
    expect(container.querySelector('a[href="mailto:a@b.com"]')).not.toBeNull();
    expect(container.querySelector('.sb-footer__socials .sb-icon-link')).not.toBeNull();
  });
});

describe('Footer — linkBase', () => {
  const columns = [{ title: 'Отзывы', titleHref: '#reviews', links: [{ label: 'Авто', href: '#car' }, { label: 'Блог', href: '/ru/blog' }] }];
  it('no linkBase: column anchors unchanged (default)', () => {
    const { container } = render(<Footer columns={columns} />);
    expect([...container.querySelectorAll('.sb-footer__col a')].map((a) => a.getAttribute('href'))).toEqual([
      '#reviews',
      '#car',
      '/ru/blog',
    ]);
  });
  it("linkBase='/en': anchors get the page prefix, other links unchanged", () => {
    const { container } = render(<Footer columns={columns} linkBase="/en" />);
    expect([...container.querySelectorAll('.sb-footer__col a')].map((a) => a.getAttribute('href'))).toEqual([
      '/en#reviews',
      '/en#car',
      '/ru/blog',
    ]);
  });
});

describe('Footer auto categories', () => {
  const cat = (i: number, section: 'cars' | 'bikes' = 'cars') => ({
    id: String(i),
    section,
    slug: `s${i}`,
    name: `Имя${i}`,
    name_en: `Name${i}`,
  });
  const col = [{ title: 'Авто', titleHref: '#car', autoCategories: 'cars' as const, links: [{ label: 'Ручная', href: '#x' }] }];
  const hrefs = (c: HTMLElement) => [...c.querySelectorAll('.sb-footer__col a')].map((a) => a.getAttribute('href'));
  const meta = (n: number, locale: 'ru' | 'en' = 'ru') => ({
    metadata: { siteNav: { locale, categories: Array.from({ length: n }, (_, i) => cat(i + 1)) } },
  });
  it('renders section categories from siteNav', () => {
    const { container } = render(<Footer columns={col} puck={meta(2)} />);
    expect(hrefs(container)).toEqual(['/ru/cars', '/ru/cars/s1', '/ru/cars/s2']);
  });
  it('falls back to manual links without siteNav', () => {
    const { container } = render(<Footer columns={col} />);
    expect(hrefs(container)).toEqual(['#car', '#x']);
  });
  it('uses English names on en', () => {
    const { getByText } = render(<Footer columns={col} puck={meta(2, 'en')} />);
    expect(getByText('Name1')).toBeTruthy();
  });
  it('two columns above 6 links', () => {
    const { container } = render(<Footer columns={col} puck={meta(7)} />);
    expect(container.querySelector('.sb-footer__links--two')).not.toBeNull();
  });
  it('two-column footer rule outranks the base list rule', () => {
    const css = readFileSync(resolve(__dirname, '../../styles.css'), 'utf8');
    expect(css).toMatch(/\.sb-footer__list\.sb-footer__links--two\s*\{[^}]*display:\s*grid/);
  });
  it('six links stay one column', () => {
    const { container } = render(<Footer columns={col} puck={meta(6)} />);
    expect(container.querySelector('.sb-footer__links--two')).toBeNull();
  });
});

describe('LeadForm', () => {
  it('Telegram is the first option and preselected (owner 2026-11-10)', () => {
    const { container } = render(<LeadForm heading="H" />);
    const select = container.querySelector('select') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['telegram', 'whatsapp', 'phone']);
    expect(select.value).toBe('telegram');
  });
  it('sends the preselected Telegram when the visitor does not touch the select', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}', { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<LeadForm heading="H" endpoint="/api/lead" />);
    fireEvent.change(container.querySelector('input[type="tel"]') as HTMLInputElement, { target: { value: '+660000000' } });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ contact_method: 'telegram' });
    vi.unstubAllGlobals();
  });

  it('requires a phone and shows the success message on submit (no endpoint)', () => {
    const { container, getByText, queryByText } = render(
      <LeadForm heading="H" successMessage="Готово!" />,
    );
    expect(queryByText('Готово!')).toBeNull();
    const phone = container.querySelector('input[type="tel"]') as HTMLInputElement;
    expect(phone.required).toBe(true);
    fireEvent.change(phone, { target: { value: '+660000000' } });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(getByText('Готово!')).toBeTruthy();
  });
});
