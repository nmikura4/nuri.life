// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { useState } from 'react';
import { useChangedDuringRender } from './useChangedDuringRender';

// Форма, которая переносит prop в состояние при его смене — как модалки приложения
function Form({ value }) {
  const [text, setText] = useState('');
  if (useChangedDuringRender([value])) setText(`из props: ${value}`);
  return <span>{text}</span>;
}

describe('useChangedDuringRender', () => {
  it('синхронизирует состояние при первом рендере и при смене props, без лишних обновлений', () => {
    const { container, rerender } = render(<Form value="a" />);
    expect(container.textContent).toBe('из props: a');

    rerender(<Form value="a" />);
    expect(container.textContent).toBe('из props: a');

    rerender(<Form value="b" />);
    expect(container.textContent).toBe('из props: b');
  });
});
