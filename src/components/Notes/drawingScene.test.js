import { describe, it, expect } from 'vitest';
import { strokeWidthForSize, initialPenSize, planDrawingSave } from './drawingScene';

describe('drawingScene (Veyvo №945)', () => {
  it('maps pen size 0-10 to stroke width and clamps junk', () => {
    const sizes = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
    const widths = sizes.map(strokeWidthForSize);
    expect(widths.slice(6)).toEqual([1, 2, 4, 6, 8]);
    expect(widths.slice(0, 6).every(w => w > 0 && w < 1)).toBe(true);
    for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1]);
    expect(strokeWidthForSize('-7')).toBe(0.25);
    expect(strokeWidthForSize('99999')).toBe(8);
    expect(strokeWidthForSize('abc')).toBe(2);
    expect(strokeWidthForSize(undefined)).toBe(2);
    expect(strokeWidthForSize('')).toBe(2);
  });

  it('keeps the saved pen thickness when moving from the old 1-5 scale', () => {
    const store = (obj) => (key) => (key in obj ? obj[key] : null);
    expect(initialPenSize(store({}))).toBe('7');
    expect(initialPenSize(store({ drawing_pen_size: '1' }))).toBe('6');
    expect(initialPenSize(store({ drawing_pen_size: '5' }))).toBe('10');
    expect(initialPenSize(store({ tldraw_pen_size: '3' }))).toBe('8');
    expect(initialPenSize(store({ drawing_pen_size: '9', tldraw_pen_size: '1' }))).toBe('10');
    expect(initialPenSize(store({ drawing_pen_size: 'abc', tldraw_pen_size: '2' }))).toBe('7');
    expect(initialPenSize(store({ drawing_pen_size_v2: '0', drawing_pen_size: '5' }))).toBe('0');
    expect(initialPenSize(store({ drawing_pen_size_v2: '42' }))).toBe('10');
    expect(initialPenSize(store({ drawing_pen_size_v2: 'junk', drawing_pen_size: '1' }))).toBe('6');
    for (const old of ['1', '2', '3', '4', '5']) {
      expect(strokeWidthForSize(initialPenSize(store({ drawing_pen_size: old })))).toBe([1, 2, 4, 6, 8][Number(old) - 1]);
    }
  });

  it('empty canvas on an old tldraw note keeps its preview and writes no scene', () => {
    expect(planDrawingSave({ count: 0, json: 'J', hadScene: false, oldImage: 'data:old', newImage: undefined }))
      .toEqual({ inkScene: undefined, canvasImage: 'data:old' });
    expect(planDrawingSave({ count: 0, json: 'J', hadScene: false, oldImage: undefined }))
      .toEqual({ inkScene: undefined, canvasImage: null });
  });

  it('cleared drawing drops the preview; new drawing replaces it; failed export keeps the old one', () => {
    expect(planDrawingSave({ count: 0, json: 'J', hadScene: true, oldImage: 'data:old' })).toEqual({ inkScene: 'J', canvasImage: null });
    expect(planDrawingSave({ count: 3, json: 'J', hadScene: false, oldImage: 'data:old', newImage: 'data:new' })).toEqual({ inkScene: 'J', canvasImage: 'data:new' });
    expect(planDrawingSave({ count: 3, json: 'J', hadScene: true, oldImage: 'data:old', newImage: undefined })).toEqual({ inkScene: 'J', canvasImage: 'data:old' });
  });
});
