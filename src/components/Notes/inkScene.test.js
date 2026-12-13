import { describe, it, expect } from 'vitest';
import {
  pressureFactor, eventPressure, cleanStroke, parseInkScene, serializeInk, strokesFromExcalidraw, loadStrokes,
  appendPoint, strokeBounds, sceneBounds, strokeHit, drawStroke,
} from './inkScene';

const line = (c = '#000000', w = 6) => ({ c, w, p: [0, 0, 50, 100, 0, 50] });

describe('inkScene (own canvas, 13.12)', () => {
  it('pressure: 50 is normal width, pen only, junk -> normal', () => {
    expect(pressureFactor(50)).toBeCloseTo(1, 5);
    expect(pressureFactor(0)).toBeGreaterThan(0.3);
    expect(pressureFactor(100)).toBeLessThan(1.5);
    expect(pressureFactor(-5)).toBe(pressureFactor(0));
    expect(pressureFactor(500)).toBe(pressureFactor(100));
    expect(eventPressure('mouse', 0.5)).toBe(50);
    expect(eventPressure('touch', 1)).toBe(50);
    expect(eventPressure('pen', 0.8)).toBe(80);
    expect(eventPressure('pen', 0)).toBe(50);
    expect(eventPressure('pen', NaN)).toBe(50);
    expect(eventPressure('pen', 7)).toBe(100);
  });

  it('cleanStroke rejects bad colour, width, coordinates, pressure', () => {
    expect(cleanStroke(line('#ABCDEF'))).toEqual({ ...line('#abcdef') });
    expect(cleanStroke(line('red'))).toBeNull();
    expect(cleanStroke(line('#000000', 0))).toBeNull();
    expect(cleanStroke(line('#000000', -3))).toBeNull();
    expect(cleanStroke(line('#000000', 1e9))).toBeNull();
    expect(cleanStroke({ c: '#000000', w: 6, p: [] })).toBeNull();
    expect(cleanStroke({ c: '#000000', w: 6, p: [1, 2] })).toBeNull();
    expect(cleanStroke({ c: '#000000', w: 6, p: [1, Infinity, 50] })).toBeNull();
    expect(cleanStroke({ c: '#000000', w: 6, p: [1e12, 0, 50] })).toBeNull();
    expect(cleanStroke({ c: '#000000', w: 6, p: [1, 1, -1] })).toBeNull();
    expect(cleanStroke(null)).toBeNull();
    expect(cleanStroke([1])).toBeNull();
  });

  it('serialize -> parse round trip; extra fields (bounds) are not stored', () => {
    const strokes = [{ ...line(), b: { minX: 0 } }, { c: '#e03131', w: 1.5, p: [5.5, 6.5, 80] }];
    const { count, json } = serializeInk(strokes);
    expect(count).toBe(2);
    expect(typeof json).toBe('string');
    expect(json).not.toContain('minX');
    expect(parseInkScene(json).strokes).toEqual([line(), { c: '#e03131', w: 1.5, p: [5.5, 6.5, 80] }]);
    expect(serializeInk([]).count).toBe(0);
    expect(parseInkScene(serializeInk([]).json).strokes).toEqual([]);
  });

  it('parseInkScene: only own format', () => {
    expect(parseInkScene(undefined)).toBeNull();
    expect(parseInkScene('')).toBeNull();
    expect(parseInkScene('{broken')).toBeNull();
    expect(parseInkScene('{"type":"nuri-excalidraw","elements":[]}')).toBeNull();
    expect(parseInkScene('{"type":"nuri-ink","strokes":"x"}')).toBeNull();
    expect(parseInkScene(JSON.stringify({ type: 'nuri-ink', strokes: [line(), { c: 'x' }] })).strokes).toEqual([line()]);
  });

  it('old Excalidraw drawing: pen strokes move over at the same visible width, shapes and text are dropped', () => {
    const scene = JSON.stringify({
      type: 'nuri-excalidraw', version: 1,
      elements: [
        { id: 'a', type: 'freedraw', x: 10, y: 20, points: [[0, 0], [5, 5]], pressures: [0.5, 1], simulatePressure: false, strokeColor: '#e03131', strokeWidth: 2 },
        { id: 'b', type: 'freedraw', x: 0, y: 0, points: [[0, 0], [1, 1]], pressures: [], simulatePressure: true, strokeColor: 'transparent', strokeWidth: 1 },
        { id: 'c', type: 'freedraw', x: 0, y: 0, points: [[0, 0]], isDeleted: true, strokeColor: '#000000', strokeWidth: 1 },
        { id: 'd', type: 'rectangle', x: 0, y: 0, width: 10, height: 10 },
        { id: 'e', type: 'text', text: 'hi' },
        { id: 'f', type: 'freedraw', x: 0, y: 0, points: [['x', 0], [3, 4]], strokeColor: '#000000', strokeWidth: 0.25 },
        null,
      ],
    });
    const strokes = strokesFromExcalidraw(scene);
    expect(strokes).toEqual([
      { c: '#e03131', w: 12, p: [10, 20, 50, 15, 25, 100] },
      { c: '#1e1e1e', w: 6, p: [0, 0, 50, 1, 1, 50] },
      { c: '#000000', w: 1.5, p: [3, 4, 50] },
    ]);
    expect(strokesFromExcalidraw('{broken')).toEqual([]);
    expect(strokesFromExcalidraw(undefined)).toEqual([]);
  });

  it('loadStrokes prefers the new format, falls back to Excalidraw, else empty', () => {
    const ink = serializeInk([line()]).json;
    const exc = JSON.stringify({ elements: [{ type: 'freedraw', x: 0, y: 0, points: [[0, 0]], strokeColor: '#000000', strokeWidth: 1 }] });
    expect(loadStrokes({ inkScene: ink, excalidrawScene: exc })).toEqual([line()]);
    expect(loadStrokes({ inkScene: serializeInk([]).json, excalidrawScene: exc })).toEqual([]);
    expect(loadStrokes({ excalidrawScene: exc })).toHaveLength(1);
    expect(loadStrokes({ inkScene: '{broken', excalidrawScene: exc })).toHaveLength(1);
    expect(loadStrokes({})).toEqual([]);
  });

  it('appendPoint rounds to 0.1, skips points closer than minDist but keeps the strongest pressure', () => {
    const p = [];
    expect(appendPoint(p, 1.234, 5.678, 40)).toBe(true);
    expect(p).toEqual([1.2, 5.7, 40]);
    expect(appendPoint(p, 1.3, 5.8, 70)).toBe(false);
    expect(p).toEqual([1.2, 5.7, 70]);
    expect(appendPoint(p, 3, 5.7, 20)).toBe(true);
    expect(p).toHaveLength(6);
    // 1000 одинаковых точек (перо стоит на месте) - одна точка в штрихе
    const still = [];
    for (let i = 0; i < 1000; i += 1) appendPoint(still, 50, 50, 50);
    expect(still).toHaveLength(3);
  });

  it('bounds and eraser hit test, including thin and single-point strokes', () => {
    const s = line();
    const b = strokeBounds(s);
    expect(b.minX).toBeLessThan(0);
    expect(b.maxX).toBeGreaterThan(100);
    expect(strokeHit(s, 50, 0, 1)).toBe(true);
    expect(strokeHit(s, 50, 7.9, 5)).toBe(true); // радиус ластика 5 + половина ширины 3
    expect(strokeHit(s, 50, 8.1, 5)).toBe(false);
    expect(strokeHit(s, 50, 30, 5)).toBe(false);
    expect(strokeHit(s, 200, 0, 5)).toBe(false);
    const dot = { c: '#000000', w: 2, p: [10, 10, 50] };
    expect(strokeHit(dot, 13, 10, 2.5)).toBe(true);
    expect(strokeHit(dot, 20, 10, 2.5)).toBe(false);
    expect(sceneBounds([])).toBeNull();
    const sb = sceneBounds([s, dot]);
    expect(sb.minY).toBeLessThan(0);
    expect(sb.maxX).toBeGreaterThan(100);
  });

  it('drawStroke batches segments of equal width into one path; draws a dot for one point', () => {
    const calls = [];
    const ctx = {};
    for (const k of ['beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill']) ctx[k] = (...args) => calls.push([k, ...args]);
    const flat = { c: '#000000', w: 6, p: [0, 0, 50, 10, 0, 50, 20, 0, 50, 30, 0, 50] };
    drawStroke(ctx, flat);
    expect(calls.filter(c => c[0] === 'stroke')).toHaveLength(1);
    expect(calls.filter(c => c[0] === 'lineTo')).toHaveLength(3);
    calls.length = 0;
    drawStroke(ctx, flat, 2);
    expect(calls.filter(c => c[0] === 'lineTo')).toHaveLength(2);
    calls.length = 0;
    drawStroke(ctx, { c: '#000000', w: 6, p: [5, 5, 50] });
    expect(calls.filter(c => c[0] === 'arc')).toHaveLength(1);
    expect(calls.filter(c => c[0] === 'fill')).toHaveLength(1);
  });
});
