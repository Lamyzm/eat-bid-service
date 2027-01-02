/**
 * @module 책임: 한 화면의 바깥 틀(폭 종류·여백)과 머리(제목·기준 시각)를 소유한다. 화면과 그 뼈대(loading)가 같은
 * 틀을 써야 불러오는 동안과 다 불러온 뒤의 칸이 같은 자리에 선다(#240). 화면은 폭·가운데 정렬을 손으로 고르지 않고 꼴 셋
 * 중 하나만 고른다(#569, #971).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

/**
 * 화면의 꼴이다(screen-system §4 꼴 문법). `narrow`는 읽는 글·짧은 폼(672), `flow`는 위에서 아래로 읽는 목록·표(1360),
 * `panels`는 요약·그림·표 판이 폭을 나눠 쓰는 작업면(틀 전부)이다. 숫자는 eatbid.css 토큰이 소유하고 화면 유형이 꼴을 정한다.
 * 꼴을 늘리면 넓은 창에서 화면을 옮길 때 내용 폭이 그만큼 여러 갈래로 튀므로 셋에서 멈춘다.
 */
export type PageWidth = 'narrow' | 'flow' | 'panels';

type PageFrameProps = {
  /** 화면 제목(`PageHeader`의 `id`)을 가리킨다. 틀이 그 제목으로 읽힌다. */
  readonly labelledBy: string;
  /** 기본값을 두지 않는다 — 새 화면이 유형을 고르지 않고 지나가면 폭이 말없이 한 갈래로 몰린다. */
  readonly width: PageWidth;
  /**
   * `flow` 화면의 목록이 넓은 창에서 줄기로 나뉠 줄 알면 켠다. 켜면 줄기 둘이 들어가는 창부터 틀이 셸 칸 전부를 쓴다. 목록이
   * 나뉘지 않는 화면이 켜면 한 줄이 끝까지 늘어나므로 기본은 꺼짐이다.
   */
  readonly streams?: boolean;
  readonly children: ReactNode;
  /** 화면을 가르는 data-slot 이름이다. e2e와 화면 대조가 이 이름으로 화면을 찾는다. */
  readonly slot?: string;
  readonly className?: string;
};

/**
 * 틀은 늘 셸 칸 전부를 차지하고 위 머리와 같은 좌우 여백을 둔다. 틀 안의 머리 줄과 내용은 꼴의 상한에서 함께 멈추고 가운데에
 * 선다 — 화면 제목과 내용은 늘 한 덩이이고, 위 머리 안쪽이 보이는 틀의 꼴을 따라 로고와도 한 세로줄이다. 상한·정렬·좌우 여백은
 * `data-page-frame`을 읽는 shell CSS가 건다(workspace-layout.css). 바닥글처럼 틀 밖에 있는 것은 보이는 화면의 틀만 따라야 하므로 `data-shown`을 함께
 * 그리고, 화면이 숨으면 셸의 본문 자리(`WorkspacePage`)가 끈다. 틀은 client 부품으로 만들지 않는다 — 모든 화면의 뼈대가 쓰므로 메뉴를 미리 받을 때 그
 * 화면의 JS까지 따라온다.
 */
export function PageFrame({
  labelledBy,
  width,
  streams = false,
  children,
  slot,
  className
}: PageFrameProps) {
  return (
    <section
      data-slot={slot ?? 'page-frame'}
      data-page-frame={width}
      data-page-streams={streams ? '' : undefined}
      data-shown='on'
      aria-labelledby={labelledBy}
      className={cn('grid w-full min-w-0 content-start gap-8 pt-8 pb-16 lg:pt-9', className)}
    >
      {children}
    </section>
  );
}

type PageHeaderProps = {
  readonly id: string;
  readonly title: ReactNode;
  /** 제목 바로 옆의 주소 탭이다. 탭마다 제목이 같은 화면(업체의 `전화할 곳`·`업체 찾기`)이 쓴다. */
  readonly tabs?: ReactNode;
  /** 제목 오른쪽의 짧은 보조 글(기준 시각 등)이다. 불러오는 동안에는 같은 자리에 뼈대를 넣는다. */
  readonly aside?: ReactNode;
};

export function PageHeader({ id, title, tabs, aside }: PageHeaderProps) {
  const heading = (
    <h1 id={id} className='text-title font-extrabold tracking-tight'>
      {title}
    </h1>
  );
  return (
    <div
      data-slot='page-header'
      className={cn(
        'flex flex-wrap justify-between gap-x-4',
        tabs === undefined ? 'items-baseline gap-y-1' : 'items-center gap-y-2'
      )}
    >
      {tabs === undefined ? (
        heading
      ) : (
        <div className='flex min-w-0 items-center gap-3'>
          {heading}
          {tabs}
        </div>
      )}
      {aside === undefined || aside === null ? null : (
        <div className='text-label font-semibold text-ink-3 tabular-nums'>{aside}</div>
      )}
    </div>
  );
}
