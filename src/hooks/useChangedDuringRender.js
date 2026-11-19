import { useState } from 'react';

/**
 * Возвращает true в том рендере, когда изменилось хотя бы одно значение из deps (и в первом рендере).
 * Замена для useEffect, который только переносит props в состояние: состояние обновляется
 * прямо во время рендера, без лишнего рендера со старыми данными.
 * https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export function useChangedDuringRender(deps) {
  const [prev, setPrev] = useState(null);
  const changed = prev === null || prev.length !== deps.length || deps.some((d, i) => !Object.is(d, prev[i]));
  if (changed) setPrev(deps);
  return changed;
}
