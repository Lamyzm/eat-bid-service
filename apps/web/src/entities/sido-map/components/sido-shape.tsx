/**
 * @module 책임: 시도 도형 하나와 도형이 놓이는 좌표판을 그린다. 도형은 SVG 파일 하나를 `<use>`로 불러 쓴다 — 좌표 글이 커서(압축 17KB) JS나 HTML에
 * 실으면 처음 화면이 늦고, 파일은 이름에 해시가 붙어 한 번 받으면 다시 받지 않는다.
 */
import type { ReactNode, SVGProps } from 'react';

import sheet from './sido-shapes.svg';

const SHEET_URL = (sheet as { readonly src: string }).src;

/** 도형 파일의 좌표판 크기다. 이름표를 지도 위에 놓는 쪽이 같은 값으로 자리를 셈한다. */
export const SIDO_MAP_SIZE = Object.freeze({ width: 452, height: 631 });

export function SidoCanvas({
  children,
  ...props
}: { readonly children: ReactNode } & Omit<SVGProps<SVGSVGElement>, 'viewBox'>) {
  return (
    <svg viewBox={`0 0 ${SIDO_MAP_SIZE.width} ${SIDO_MAP_SIZE.height}`} {...props}>
      {children}
    </svg>
  );
}

/** 칠과 선은 `className`이 정한다. 도형 파일은 색을 갖지 않아 부르는 쪽의 값을 물려받는다. */
export function SidoShape({
  shapeKey,
  className
}: {
  readonly shapeKey: string;
  readonly className?: string;
}) {
  return <use href={`${SHEET_URL}#${shapeKey}`} className={className} />;
}
