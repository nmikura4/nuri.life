import { describe, it, expect } from 'vitest';
import { strokeWidthForSize, parseScene, serializeScene, planDrawingSave } from './drawingScene';

describe('drawingScene (Veyvo №945)', () => {
  it('maps pen size 1-5 to stroke width and clamps junk', () => {
    expect(['1', '2', '3', '4', '5'].map(strokeWidthForSize)).toEqual([1, 2, 4, 6, 8]);
    expect(strokeWidthForSize('0')).toBe(1);
    expect(strokeWidthForSize('-7')).toBe(1);
    expect(strokeWidthForSize('99999')).toBe(8);
    expect(strokeWidthForSize('abc')).toBe(2);
    expect(strokeWidthForSize(undefined)).toBe(2);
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
