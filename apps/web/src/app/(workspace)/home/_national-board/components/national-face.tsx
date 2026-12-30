/** @module 책임: 접힌 전국 현황판 — 새 공고와 결과의 전국 건수, 시도마다 소식이 많을수록 짙은 지도, 읽지 못한 소식의 마지막 수집 시각 — 을 그린다. */
import type { CSSProperties, ReactNode } from 'react';

import type { IntakeRegionsV1Response } from '@/api/intake';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';
import { TileBeside, TileFacts, TileFigure } from '@/shared/ui/expand-board/tile-face';
import { Skeleton } from '@/shared/ui/skeleton';

import { CollectedAt } from '@/app/(workspace)/home/_components/collected-at';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import type { LastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { NEWS_NAME, newsCountText, newsDigits } from '../utils/news';
import { sidoViews } from '../utils/present-regions';
import { SidoPicture } from './sido-picture';

const FACE_KINDS = ['notices', 'results'] as const;

export function NationalFace({
  regions,
  unreadLanes,
  unreadSince
}: {
  readonly regions: IntakeRegionsV1Response;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
  /** 읽지 못한 갈래를 언제까지 수집했는지다. */
  readonly unreadSince: readonly LastCollected[];
}) {
  const digits = FACE_KINDS.map((kind) => newsDigits(regions.totals[kind], kind, unreadLanes));
  return (
    <TileBeside
      figure={
        <TileFigure>
          <SidoPicture sidos={sidoViews(regions, { kind: 'all', unreadLanes })} counted='all' />
        </TileFigure>
      }
    >
      <Totals digits={digits.join('').length}>
        {(kind) => (
          <>
            <span className='sr-only'>
              {newsCountText(regions.totals[kind], kind, unreadLanes)}
            </span>
            <span aria-hidden>
              <EntryNumber followed={false}>
                {newsDigits(regions.totals[kind], kind, unreadLanes)}
              </EntryNumber>
            </span>
          </>
        )}
      </Totals>
      {unreadSince.length === 0 ? null : (
        <p data-slot='national-unread'>
          {unreadSince.map((time) => (
            <span key={time.noun}>
              <CollectedAt {...time} />
            </span>
          ))}
        </p>
      )}
    </TileBeside>
  );
}

/** 읽는 동안의 뼈대다. 옆으로 밀려나도 남는 두 건수의 자리를 그대로 차지한다. 막대의 폭은 `national.css`가 정한다. */
export function NationalFaceSkeleton() {
  return (
    <TileBeside figure={null}>
      <div aria-hidden>
        <Totals>
          {() => (
            <span className='flex min-h-lh items-center'>
              <Skeleton className='h-[0.8em] bg-tile-line' />
            </span>
          )}
        </Totals>
      </div>
    </TileBeside>
  );
}

/** 두 건수가 보통 세 자리라 뼈대도 여섯 자리로 센다. */
const USUAL_DIGITS = 6;

function Totals({
  digits = USUAL_DIGITS,
  children
}: {
  /** 두 건수를 이은 글자 수다. 휴대폰에서는 이만큼이 한 줄에 드는 크기로 쓴다. */
  readonly digits?: number;
  readonly children: (kind: (typeof FACE_KINDS)[number]) => ReactNode;
}) {
  return (
    <div data-slot='national-counts' style={{ '--count-digits': digits } as CSSProperties}>
      <TileFacts
        facts={FACE_KINDS.map((kind) => ({
          key: kind,
          name: NEWS_NAME[kind],
          value: children(kind)
        }))}
      />
    </div>
  );
}
