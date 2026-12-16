// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { useRef } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { useKeyboardInset } from './useKeyboardInset';

const Box = () => { const ref = useRef(null); useKeyboardInset(ref, true); return <div ref={ref} data-testid="box" />; };

describe('useKeyboardInset (N66)', () => {
  afterEach(() => { cleanup(); delete window.visualViewport; });

  it('клавиатура открыта - окно занимает видимую область; закрыта или страницу увеличили - как обычно', () => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 });
    window.visualViewport = vv;
    const { getByTestId } = render(<Box />);
    const box = getByTestId('box');
    const change = (patch) => act(() => { Object.assign(vv, patch); vv.dispatchEvent(new Event('resize')); });
    expect(box.style.height).toBe('');
    change({ height: window.innerHeight - 300, offsetTop: 40 });
    expect(box.style.height).toBe(`${window.innerHeight - 300}px`);
    expect(box.style.top).toBe('40px');
    expect(box.style.getPropertyValue('--visible-h')).toBe(`${window.innerHeight - 300}px`);
    change({ scale: 2 });
    expect(box.style.height).toBe('');
    change({ scale: 1, height: window.innerHeight, offsetTop: 0 });
    expect(box.style.cssText).toBe('');
  });

  it('браузер без visualViewport - ничего не делает', () => {
    expect(render(<Box />).getByTestId('box').style.cssText).toBe('');
  });
});
