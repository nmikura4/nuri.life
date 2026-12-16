import { useEffect, useRef } from 'react';

const FIELD = 'input, textarea, select, [contenteditable="true"]';

/**
 * Оболочка окна или формы: при открытии фокус получает она сама, а не первое поле (N72) - ничего не выделено и
 * клавиатура телефона не выезжает, но Tab начинается с этого окна, а чтение с экрана объявляет его название.
 * При закрытии фокус возвращается туда, где был; в поле ввода не возвращается (клавиатура выехала бы снова) -
 * тогда его получает окно, в котором это поле стоит.
 */
const FocusBox = ({ ref, style, children, ...props }) => {
  const own = useRef(null);
  const box = ref || own;

  useEffect(() => {
    const el = box.current;
    const before = document.activeElement;
    el?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (now && now !== document.body && !el?.contains(now)) return; // фокус уже ушёл в другое место
      const back = before?.matches?.(FIELD) ? before.closest('[data-focus-box]') : before;
      if (back && back !== document.body && document.contains(back)) back.focus?.({ preventScroll: true });
    };
  }, [box]);

  return <div {...props} ref={box} tabIndex={-1} data-focus-box="" style={{ ...style, outline: 'none' }}>{children}</div>;
};

export default FocusBox;
