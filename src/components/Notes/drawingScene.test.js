import { describe, it, expect } from 'vitest';
import { strokeWidthForSize, initialPenSize, parseScene, serializeScene, planDrawingSave } from './drawingScene';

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

  it('parses only valid scenes', () => {
    expect(parseScene(undefined)).toBeNull();
    expect(parseScene('')).toBeNull();
    expect(parseScene('{broken')).toBeNull();
    expect(parseScene('{"elements":"x"}')).toBeNull();
    expect(parseScene('{"elements":[],"files":[1]}')).toEqual({ elements: [], files: {} });
  });

  it('keeps only live elements and files they use; nested point arrays survive as a string', () => {
    const elements = [
      { id: 'a', type: 'freedraw', points: [[0, 0], [5, 5]] },
      { id: 'b', type: 'rectangle', isDeleted: true },
      { id: 'c', type: 'image', fileId: 'f1' },
    ];
    const files = { f1: { id: 'f1', dataURL: 'data:image/png;base64,AA' }, f2: { id: 'f2', dataURL: 'data:image/png;base64,BB' } };
    const { count, json } = serializeScene(elements, files);
    expect(typeof json).toBe('string');
    expect(count).toBe(2);
    const back = parseScene(json);
    expect(back.elements.map(e => e.id)).toEqual(['a', 'c']);
    expect(back.elements[0].points).toEqual([[0, 0], [5, 5]]);
    expect(Object.keys(back.files)).toEqual(['f1']);
  });

  it('empty canvas on an old tldraw note keeps its preview and writes no scene', () => {
    expect(planDrawingSave({ count: 0, json: 'J', hadScene: false, oldImage: 'data:old', newImage: undefined }))
      .toEqual({ excalidrawScene: undefined, canvasImage: 'data:old' });
    expect(planDrawingSave({ count: 0, json: 'J', hadScene: false, oldImage: undefined }))
      .toEqual({ excalidrawScene: undefined, canvasImage: null });
  });

  it('cleared Excalidraw drawing drops the preview; new drawing replaces it; failed export keeps the old one', () => {
    expect(planDrawingSave({ count: 0, json: 'J', hadScene: true, oldImage: 'data:old' })).toEqual({ excalidrawScene: 'J', canvasImage: null });
    expect(planDrawingSave({ count: 3, json: 'J', hadScene: false, oldImage: 'data:old', newImage: 'data:new' })).toEqual({ excalidrawScene: 'J', canvasImage: 'data:new' });
    expect(planDrawingSave({ count: 3, json: 'J', hadScene: true, oldImage: 'data:old', newImage: undefined })).toEqual({ excalidrawScene: 'J', canvasImage: 'data:old' });
  });
});
