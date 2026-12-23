/**
 * @module 책임: 이 화면이 창 크기 규칙(`styles/tokens/window-scale.css` — FHD보다 큰 창에서 글자와 간격을 함께 키움)을 쓴다는 표지를 단다. 서버 HTML부터
 * 달려 첫 그림이 맞고, 다른 화면으로 옮기면 숨은 사본에서 뗀다.
 */
'use client';

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react';

/**
 * Cache Components는 떠난 화면을 지우지 않고 숨겨 둔다(Activity). 표지가 남으면 옛 화면까지 커지므로 숨을 때 불리는 effect 정리에서 끈다. 숨긴 사본을
 * CSS가 `[style*=…]`로 가리게 두지 않는다 — `:has()`가 문서의 모든 인라인 style 바뀜마다 다시 계산된다.
 */
export function WindowScale(props: ComponentPropsWithoutRef<'div'>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    if (frame === null) return;
    frame.dataset.windowScale = 'on';
    return () => {
      frame.dataset.windowScale = 'off';
    };
  }, []);
  return <div {...props} ref={ref} data-window-scale='on' />;
}
