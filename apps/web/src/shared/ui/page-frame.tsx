/**
 * @module 책임: 한 화면의 바깥 틀(폭 종류·여백)과 머리(제목·기준 시각)를 소유한다. 화면과 그 뼈대(loading)가 같은
 * 틀을 써야 불러오는 동안과 다 불러온 뒤의 칸이 같은 자리에 선다(#240). 화면은 폭·가운데 정렬을 손으로 고르지 않고 폭 종류 셋
 * 중 하나만 고른다(#569).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

/**
 * 내용 덩이의 폭 종류다. `narrow`는 폼·설정·약관, `wide`는 목록·비교 표·성적, `fill`은 차트·큰 표를 펼치는 작업면이다.
 * 숫자는 eatbid.css 토큰이 소유하고 화면 유형이 종류를 정한다(screen-system §4). 종류를 늘리면 넓은 창에서 화면을 옮길 때
 * 내용 폭이 그만큼 여러 갈래로 튀므로 셋에서 멈춘다.
 */
export type PageWidth = 'narrow' | 'wide' | 'fill';

type PageFrameProps = {
  /** 화면 제목(`PageHeader`의 `id`)을 가리킨다. 틀이 그 제목으로 읽힌다. */
  readonly labelledBy: string;
  /** 기본값을 두지 않는다 — 새 화면이 유형을 고르지 않고 지나가면 폭이 말없이 한 갈래로 몰린다. */
  readonly width: PageWidth;
  readonly children: ReactNode;
  /** 화면을 가르는 data-slot 이름이다. e2e와 화면 대조가 이 이름으로 화면을 찾는다. */
  readonly slot?: string;
  readonly className?: string;
};

/**
 * 틀은 늘 셸 칸 전부를 차지하고 위 머리와 같은 좌우 여백을 둔다. 그래서 화면 제목의 왼쪽 끝은 어느 화면에서나 로고와 한
 * 세로줄이다. 상한과 가운데 정렬은 제목 줄 아래 내용에만 `data-page-frame`을 읽는 shell CSS가 건다(workspace-layout.css).
 * 첫 자식이 머리 줄(`PageHeader`, 또는 제목을 빵부스러기·도구와 함께 묶은 줄)이고 그 줄만 상한 밖에 남는다.
 */
export function PageFrame({ labelledBy, width, children, slot, className }: PageFrameProps) {
  return (
    <section
      data-slot={slot ?? 'page-frame'}
      data-page-frame={width}
      aria-labelledby={labelledBy}
      className={cn(
        'grid w-full min-w-0 content-start gap-8 px-4 pt-8 pb-16 sm:px-8 lg:pt-9',
        className
      )}
    >
      {children}
    </section>
  );
}

type PageHeaderProps = {
  readonly id: string;
  readonly title: ReactNode;
  /** 제목 오른쪽의 짧은 보조 글(기준 시각 등)이다. 불러오는 동안에는 같은 자리에 뼈대를 넣는다. */
  readonly aside?: ReactNode;
};

export function PageHeader({ id, title, aside }: PageHeaderProps) {
  return (
    <div
      data-slot='page-header'
      className='flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1'
    >
      <h1 id={id} className='text-title font-extrabold tracking-tight'>
        {title}
      </h1>
      {aside === undefined || aside === null ? null : (
        <div className='text-label font-semibold text-ink-3 tabular-nums'>{aside}</div>
      )}
    </div>
  );
}
