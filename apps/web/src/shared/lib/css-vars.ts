/**
 * @module 책임: 칸마다 다른 CSS 사용자 정의 속성(`--o`·`--dx` 같은 늦춤·자리 값)을 React `style`에 싣는 꼴 하나를 둔다.
 * React의 `CSSProperties`는 사용자 정의 속성 이름을 모르므로 이 한 곳에서만 넓힌다.
 */
import type { CSSProperties } from 'react';

export function cssVars(values: Readonly<Record<string, string>>): CSSProperties {
  return values as CSSProperties;
}
