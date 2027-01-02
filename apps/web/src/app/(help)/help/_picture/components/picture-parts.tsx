/**
 * @module 책임: 그림들이 함께 쓰는 조각 — 확장 아이콘, 회색 글줄, 누르기 전후의 겹, 누를 곳의 테와 커서 — 을 그린다(#1713).
 */
import type { ReactNode } from 'react';

import './picture-parts.css';

/** 크롬 주소창 옆에 뜨는 확장 아이콘이다. 사이트 로고와 모양이 다르다. */
export function ExtensionIcon() {
  return (
    <span data-slot='picture-e'>
      <svg viewBox='0 0 24 24'>
        <path d='M7 12.3h9.6a4.8 4.8 0 1 0-1.5 3.5' />
      </svg>
    </span>
  );
}

/** 읽을 필요 없는 글의 자리다. */
export function Line({ wide }: { readonly wide: 'short' | 'middle' | 'long' }) {
  return <i data-slot='picture-line' data-wide={wide} />;
}

/** 누르기 전에만 보이는 겹이다. `From`과 같은 자리에 겹쳐 선다. */
export function Until({ children }: { readonly children: ReactNode }) {
  return (
    <div data-slot='picture-layer' data-until=''>
      {children}
    </div>
  );
}

/** 누른 뒤에만 보이는 겹이다. */
export function From({ children }: { readonly children: ReactNode }) {
  return (
    <div data-slot='picture-layer' data-from=''>
      {children}
    </div>
  );
}

/**
 * 누를 곳이다. 테는 누르기 전까지 늘 보이고, 커서와 눌림은 움직이는 동안에만 보인다. 이미 눌러 둔 모습처럼 볼 곳만 가리키면 `still`을 켠다.
 */
export function Hit({
  place,
  still = false,
  children
}: {
  /** CSS가 자리와 테의 둥글기를 정하는 이름이다. */
  readonly place: string;
  readonly still?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <span data-slot='picture-hit' data-place={place}>
      {children}
      <i data-slot='hit-ring' data-until={still ? undefined : ''} />
      {still ? null : (
        <>
          <i data-slot='hit-press' />
          <svg data-slot='hit-cursor' viewBox='0 0 24 30'>
            <path d='M3 2v21.5l5.6-5 3.6 8.3 4-1.8-3.6-8.1h7.6z' />
          </svg>
        </>
      )}
    </span>
  );
}
