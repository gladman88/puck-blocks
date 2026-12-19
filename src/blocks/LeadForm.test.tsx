import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LeadForm } from './LeadForm';

describe('LeadForm', () => {
  it('names its fields in the page language', () => {
    const { unmount } = render(<LeadForm contactLabel="" puck={{ metadata: { locale: 'en' } }} />);
    expect(screen.getByPlaceholderText('Your name')).toBeTruthy();
    expect(screen.getByPlaceholderText('Phone')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Phone' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('Телефон');
    unmount();
    render(<LeadForm />);
    expect(screen.getByPlaceholderText('Ваше имя')).toBeTruthy();
    expect(screen.getByPlaceholderText('Телефон')).toBeTruthy();
  });
});
