/**
 * @module 책임: 화면이 들어오는 본문 자리를 그리고, Cache Components가 숨겨 보관하는 옛 화면(Activity)의 표지를 끈다. 셸 CSS는 `data-shown='on'`인
 * 표지(화면 틀의 꼴, 위 머리에 끼운 조각)만 보고 바닥글과 머리의 폭을 정한다.
 */
'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** 화면 틀과 머리 조각의 표지만 고른다. 표와 막대가 고른 줄에 쓰는 `data-shown`은 값이 다르다. */
const MARK = "[data-shown='on'], [data-shown='off']";

const isHidden = (element: HTMLElement) => element.style.display === 'none';

function isUnderHidden(mark: HTMLElement, page: HTMLElement) {
  for (let at: HTMLElement | null = mark; at !== null && at !== page; at = at.parentElement) {
    if (isHidden(at)) return true;
  }
  return false;
}

function markShown(element: HTMLElement, page: HTMLElement) {
  const inside = element.querySelectorAll<HTMLElement>(MARK);
  for (const mark of element.matches(MARK) ? [element, ...inside] : inside) {
    mark.dataset.shown = isUnderHidden(mark, page) ? 'off' : 'on';
  }
}

/**
 * React는 화면을 숨길 때 그 화면 맨 위 요소의 인라인 style에 `display: none`을 쓴다. 맨 위에 늦게 도착한 요소에도 같은 style을 쓰지만, 이미 숨은 요소의
 * 안쪽에 늦게 도착한 것에는 쓰지 않으므로 새로 든 요소도 본다. 숨김이 바뀌지 않은 style 변화(움직이는 칸의 자리 값)와 보이는 화면에 든 요소는 바로 지나친다.
 */
function followHiding(page: HTMLElement) {
  const hidden = new WeakSet<HTMLElement>();
  const observer = new MutationObserver((records) => {
    for (const { type, target } of records) {
      if (!(target instanceof HTMLElement)) continue;
      if (type === 'childList') {
        if (isUnderHidden(target, page)) markShown(target, page);
        continue;
      }
      if (isHidden(target) === hidden.has(target)) continue;
      if (isHidden(target)) hidden.add(target);
      else hidden.delete(target);
      markShown(target, page);
    }
  });
  observer.observe(page, { subtree: true, childList: true, attributeFilter: ['style'] });
  return () => observer.disconnect();
}

/**
 * 표지를 끄는 일을 화면 틀이 아니라 여기서 한다. 틀이 스스로 끄려면 client 부품이어야 하는데, 틀은 모든 화면의 뼈대가 쓰므로 메뉴를 미리 받을 때 그
 * 화면들의 JS까지 따라왔다(38KiB, #1289). CSS가 숨김을 `[style*='display: none']`으로 직접 알아보게 두지도 않는다 — `:has()` 안에 있으면
 * 인라인 style이 바뀔 때마다 문서 전체의 스타일을 다시 셈한다.
 */
export function WorkspacePage({ children }: { readonly children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (page.current === null ? undefined : followHiding(page.current)), []);
  return (
    <div ref={page} data-slot='workspace-page'>
      {children}
    </div>
  );
}
