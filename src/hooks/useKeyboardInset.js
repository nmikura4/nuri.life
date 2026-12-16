import { useEffect } from 'react';

/**
 * Экранная клавиатура телефона закрывает низ страницы, но саму страницу может не уменьшать: окно во весь экран
 * остаётся прежней высоты, и его нижние кнопки уходят под клавиатуру. Пока видимая область (visualViewport) меньше
 * страницы, окно ref занимает ровно её, а высота доступна в CSS как --visible-h (N66).
 */
export function useKeyboardInset(ref, active) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return undefined;
    let shown = 0;
    const reset = (el) => ['top', 'bottom', 'height', '--visible-h'].forEach(p => el.style.removeProperty(p));
    const update = () => {
      const el = ref.current;
      if (!el) return;
      // увеличение страницы пальцами тоже уменьшает видимую область - это не клавиатура
      const covered = vv.scale > 1.01 ? 0 : window.innerHeight - vv.height;
      if (covered < 80) {
        shown = 0;
        reset(el);
        return;
      }
      el.style.setProperty('top', `${vv.offsetTop}px`);
      el.style.setProperty('bottom', 'auto');
      el.style.setProperty('height', `${vv.height}px`);
      el.style.setProperty('--visible-h', `${vv.height}px`);
      // окно уменьшилось - поле, в котором печатают, должно остаться на виду
      if (shown !== vv.height && el.contains(document.activeElement)) document.activeElement.scrollIntoView?.({ block: 'nearest' });
      shown = vv.height;
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [ref, active]);
}
