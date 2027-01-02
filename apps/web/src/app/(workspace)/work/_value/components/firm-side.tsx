/** @module 책임: 사업장별 목록의 왼쪽 — 돌아가기, 사업장마다의 막대와 수, 고른 사업장의 날짜별 마감 막대 — 을 그린다. 사업장의 줄을 누르면 오른쪽 목록이 그 사업장으로 바뀐다. */
'use client';

import type { CSSProperties, ReactNode } from 'react';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { TileList } from '@/shared/ui/expand-board/tile-face';
import { TileSide } from '@/shared/ui/expand-board/tile-full';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import { MarkLegend } from '@/app/(workspace)/work/_components/mark-legend';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import { countedNote } from '@/app/(workspace)/work/_utils/counted-part';
import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import type { DayTally, FirmCounts } from '../utils/present-firms';
import { MarkStack } from './mark-stack';
import './firm-side.css';

const LEGEND = [
  ['entered', '넣음'],
  ['offer', RECOMMENDED_NAME],
  ['none', '값 없음']
] as const;

/** 사업장이 이보다 많으면 왼쪽이 사업장 줄로 찬다. 날짜별 막대는 자리가 남을 때만 선다. */
const WITH_DAYS = 3;

export function FirmSide({
  firms,
  counts,
  failure,
  businessId,
  days,
  back,
  names,
  onPick,
  onBack
}: {
  readonly firms: readonly NoticeBusiness[];
  /** 읽는 동안과 읽지 못했을 때 0이라고 말하지 않는다. */
  readonly counts: ReadState<FirmCounts>;
  /** 공고는 읽었는데 수만 못 읽었을 때 범례 자리에 선다. */
  readonly failure: ReactNode;
  readonly businessId: string;
  /** 고른 사업장의 날마다의 수다. 셀 수 없으면 비어 있다. */
  readonly days: readonly DayTally[];
  readonly back: 'table' | 'list';
  /** 사업장 단추가 모인 곳이다. */
  readonly names: (element: HTMLElement | null) => void;
  readonly onPick: (businessId: string) => void;
  readonly onBack: () => void;
}) {
  const shown = firms.find((firm) => firm.businessId === businessId);
  const partial = counts.kind === 'ready' ? counts.value.partial : null;
  return (
    <TileSide>
      <Button variant='ghost' interaction='quiet' data-slot='firm-back' onClick={onBack}>
        <Icons.chevronLeft aria-hidden className='size-4' />
        {back === 'table' ? '표로 돌아가기' : '목록으로 돌아가기'}
      </Button>
      <div data-slot='firm-side-note'>{failure ?? <MarkLegend marks={LEGEND} />}</div>
      <ul
        ref={names}
        data-slot='firm-rows'
        data-few={firms.length <= WITH_DAYS || undefined}
        aria-label='사업장'
        style={{ '--firms': firms.length } as CSSProperties}
      >
        {firms.map(({ businessId: id, name, shortName }) => (
          <li key={id}>
            <Button
              variant='ghost'
              interaction='quiet'
              data-firm={id}
              aria-pressed={id === businessId}
              onClick={() => onPick(id)}
            >
              <b title={name}>{shortName}</b>
              <RowCounts counts={counts} businessId={id} />
            </Button>
          </li>
        ))}
      </ul>
      {firms.length <= WITH_DAYS && shown !== undefined && days.length > 0 ? (
        <section data-slot='firm-days' aria-label={`${shown.shortName} 날짜별 마감 건수`}>
          <h4>{shown.shortName} 날짜별 마감 건수</h4>
          <TileList>
            {days.map(({ key, name, counts: marks, total, ratio }) => (
              <li key={key}>
                <span>{name}</span>
                <MarkStack counts={marks} ratio={ratio} />
                <b>{formatCount(total)}</b>
              </li>
            ))}
          </TileList>
        </section>
      ) : null}
      {partial === null ? null : <p data-slot='firm-basis'>{countedNote(partial)}</p>}
    </TileSide>
  );
}

function RowCounts({
  counts,
  businessId
}: {
  readonly counts: ReadState<FirmCounts>;
  readonly businessId: string;
}) {
  switch (counts.kind) {
    case 'pending':
      return <Skeleton data-slot='firm-counting' />;
    case 'failed':
      return null;
    case 'ready': {
      const marks = counts.value.firms.find((firm) => firm.businessId === businessId)?.counts;
      return marks === undefined ? null : (
        <>
          <MarkStack counts={marks} />
          <span>
            추천 <strong>{groupDigits(marks.offer)}</strong>건
          </span>
          <span>넣음 {formatCount(marks.entered)}</span>
        </>
      );
    }
  }
}
