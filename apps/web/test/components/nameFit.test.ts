import { describe, expect, it, vi } from 'vitest';
import { measureIn, nameWidth, namesLeast } from '../../src/presentation/components/game/nameFit';

describe('a name’s width', () => {
  const measure = (text: string): number => text.length * 10;

  it('is the narrowest its words break into on the lines given', () => {
    expect(nameWidth('Saint Vincent och Grenadinerna', 2, measure)).toBe(160);
    expect(nameWidth('Saint Vincent och Grenadinerna', 1, measure)).toBe(300);
    expect(nameWidth('Saint Vincent och Grenadinerna', 4, measure)).toBe(120);
  });

  it('breaks a word at its soft hyphens, which show as a hyphen at a line’s end and else as nothing', () => {
    const central = 'Central\u00ADafri\u00ADkanska repu\u00ADbliken';
    expect(nameWidth(central, 3, measure)).toBe(100);
    expect(nameWidth(central, 2, measure)).toBe(170);
    expect(nameWidth(central, 1, measure)).toBe(280);
  });

  it('breaks a word after its hyphen, which stays', () => {
    expect(nameWidth('Guinea-Bissau', 2, measure)).toBe(70);
    expect(nameWidth('Guinea-Bissau', 1, measure)).toBe(130);
  });

  it('never breaks a word elsewhere', () => {
    expect(nameWidth('Centralafrikanska republiken', 3, measure)).toBe(170);
    expect(nameWidth('Liechtenstein', 2, measure)).toBe(130);
  });

  it('is measured in the element’s own type, and as nothing where there is no canvas to measure it', () => {
    const sample = document.createElement('span');
    Object.assign(sample.style, { fontWeight: '600', fontSize: '16px', fontFamily: 'Inter' });
    document.body.append(sample);
    const context = { font: '', measureText: (text: string) => ({ width: text.length * 9.5 }) };
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    const measure = measureIn(sample);
    expect(context.font).toBe('600 16px Inter');
    expect(measure('Chad')).toBe(38);
    expect(measure('Peru')).toBe(38);
    expect(measure('Mali.')).toBe(48);
    getContext.mockReturnValue(null);
    expect(measureIn(sample)('Sweden')).toBe(0);
    getContext.mockRestore();
    sample.remove();
  });

  it('makes room for the padding and the lines', () => {
    const sample = document.createElement('span');
    sample.style.lineHeight = '24px';
    document.body.append(sample);
    const least = namesLeast(sample, ['Sweden', 'Norway'], 3, 8);
    expect(least.height).toBe(88);
    expect(least.width).toBeGreaterThanOrEqual(18);
    sample.remove();
  });
});
