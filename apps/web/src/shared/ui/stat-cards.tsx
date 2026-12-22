/**
 * @module 책임: 홈 머리(숫자 셋을 흰 카드 한 장에 세로 구분선으로)와 공고 상세(색조 카드 넷)가 함께 쓰는 숫자 카드 — 3D 그림·이름표·큰 숫자·보조
 * 글·사업장별 숫자 팁 — 와 그 읽는 중·실패 꼴을 같은 높이로 그린다(PDR-0035 결정 2, #1177). 도메인 말(eatbid 표지·기간)은 화면이 이름표로 넘긴다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { Card } from '@/shared/ui/card';
import { ReadFailure } from '@/shared/ui/empty-state';

import { JoinedCell, Tile } from './stat-card-cells';
import type { StatItem } from './stat-card-parts';

export type { StatBreakdownRow, StatItem, StatMeaning, StatValue } from './stat-card-parts';

interface StatCardsProps {
  /** `joined`는 홈 머리의 흰 카드 한 장(칸 사이 세로 구분선), `tiles`는 공고 상세의 색조 카드 줄이다. */
  readonly layout: 'joined' | 'tiles';
  readonly items: readonly StatItem[];
  /**
   * 숫자를 읽지 못했을 때다. 읽는 중 칸을 보이지 않게 그대로 깔아 높이를 잡고, 그 위 가운데에 읽기 실패 한 덩이를 둔다(문장은 상태 사전) — 읽는 중에서
   * 실패로 바뀌어도 카드 높이가 1px도 바뀌지 않는다(CLS 0). 그래서 실패여도 `items`의 이름표·그림 자리는 넘긴다.
   */
  readonly failure?: { readonly subject: string; readonly onRetry?: () => void };
  readonly className?: string;
  /**
   * 칸마다 붙는 클래스다. 색조 카드의 높이는 놓는 자리가 여기서 정한다. 최소 높이(`min-h-34` = 136, `min-h-37.5` = 150)를 주면 같은 줄 카드가
   * 가장 긴 카드에 맞춰 함께 늘어나 넘치거나 잘리지 않는다. 읽는 중과 다 읽음의 높이를 맞추려면 그 최소 높이가 가장 긴 내용(이름표 두 줄·이름 값
   * 두 줄)을 담아야 한다. 고정 높이(`h-*`)를 주면 넘친 아래가 잘린다. 주지 않으면 내용만큼이다.
   */
  readonly cellClassName?: string;
}

/** 실패 때 높이만 잡는 보이지 않는 칸이다. 값을 읽는 중으로 두고 링크·팁을 떼어, 숨은 칸에 초점이 가거나 화면 읽기가 읽을 것이 없다. */
function ghostOf(item: StatItem): StatItem {
  return { ...item, value: { kind: 'loading' }, href: undefined, breakdown: undefined };
}

/**
 * 실패 덩이다. 숫자 카드 높이(색조 카드는 자리가 정하는 136~150, 홈 약 175)에는 그림 있는 가운데 덩이(약 186)가 들지 않아 그림 없는 덩이(제목·
 * `다시 시도`)를 카드 가운데에 둔다.
 */
function FailureOverlay({ failure }: { readonly failure: NonNullable<StatCardsProps['failure']> }) {
  return (
    <div className='absolute inset-0 grid place-items-center'>
      <ReadFailure subject={failure.subject} onRetry={failure.onRetry} />
    </div>
  );
}

export function StatCards({ layout, items, failure, className, cellClassName }: StatCardsProps) {
  if (layout === 'tiles')
    return (
      <div
        data-slot='stat-cards'
        data-layout='tiles'
        className={cn('relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}
      >
        {failure === undefined ? (
          items.map((item) => <Tile key={item.key} item={item} className={cellClassName} />)
        ) : (
          <>
            {items.map((item) => (
              <Tile key={item.key} item={ghostOf(item)} ghost className={cellClassName} />
            ))}
            <Card variant='kit' className='absolute inset-0 gap-0 rounded-summary p-0'>
              <FailureOverlay failure={failure} />
            </Card>
          </>
        )}
      </div>
    );
  return (
    <Card
      variant='kit'
      data-slot='stat-cards'
      data-layout='joined'
      className={cn(
        // 부품판 판(`Card variant='kit'`) 위에 칸을 격자로 놓는다. 넓은 폭은 칸마다 세 줄을 함께 쓴다(subgrid).
        'relative grid gap-y-1 rounded-summary px-2 py-5 md:auto-cols-fr md:grid-flow-col md:grid-rows-[auto_auto_auto]',
        className
      )}
    >
      {failure === undefined ? (
        items.map((item, index) => (
          <JoinedCell key={item.key} item={item} index={index} className={cellClassName} />
        ))
      ) : (
        <>
          {items.map((item, index) => (
            <JoinedCell
              key={item.key}
              item={ghostOf(item)}
              index={index}
              ghost
              className={cellClassName}
            />
          ))}
          <FailureOverlay failure={failure} />
        </>
      )}
    </Card>
  );
}
