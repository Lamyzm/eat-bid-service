/**
 * @module 책임: 시도 도형 하나와 도형이 놓이는 좌표판을 그린다. 도형은 SVG 파일 하나를 `<use>`로 불러 쓴다 — 좌표 글이 커서(압축 17KB) JS나 HTML에
 * 실으면 처음 화면이 늦고, 파일은 이름에 해시가 붙어 한 번 받으면 다시 받지 않는다.
 */
import type { ReactNode, SVGProps } from 'react';

import { cn } from '@/shared/lib/cn';

import { SIDO_MAP_SIZE } from '../utils/sido-map-size';
import './sido-map.css';
import sheet from './sido-shapes.svg';

const SHEET_URL = (sheet as { readonly src: string }).src;

/** 시도 사이 선과 처음 크기는 이 판이 갖는다(`sido-map.css`). 크기를 바꾸는 화면은 `.sido-map`을 고른다. */
export function SidoCanvas({
  children,
  className,
  ...props
}: { readonly children: ReactNode } & Omit<SVGProps<SVGSVGElement>, 'viewBox'>) {
  return (
    <svg
      viewBox={`0 0 ${SIDO_MAP_SIZE.width} ${SIDO_MAP_SIZE.height}`}
      className={cn('sido-map', className)}
      {...props}
    >
      {children}
    </svg>
  );
}

/** 칠과 선은 `className`이 정한다. 도형 파일은 색을 갖지 않아 부르는 쪽의 값을 물려받는다. */
export function SidoShape({
  shapeKey,
  className,
  fillOpacity
}: {
  readonly shapeKey: string;
  readonly className?: string;
  /** 칠의 짙기(0~1)다. 건수에 따라 이어지는 짙기를 쓰는 지도가 준다. */
  readonly fillOpacity?: number;
}) {
  return <use href={`${SHEET_URL}#${shapeKey}`} className={className} fillOpacity={fillOpacity} />;
}
