/**
 * @module 책임: 지역 숫자 칸 하나를 그린다 — 값이면 글 그대로, `–`이면 줄표는 눈에만 두고 까닭은 숨은 글로 낭독기에 준다.
 */
import type { AreaFigureText } from '../utils/area-figure';

export function AreaFigure({ figure }: { readonly figure: AreaFigureText }) {
  if (figure.kind === 'value') return <>{figure.text}</>;
  return (
    <>
      <span aria-hidden title={figure.reason}>
        –
      </span>
      <span className='sr-only'>{figure.reason}</span>
    </>
  );
}
