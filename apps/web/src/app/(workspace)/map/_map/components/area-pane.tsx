/**
 * @module 책임: 칸 지도 오른쪽 판 — 고른 지역 이름·내 사업장 수, 지난 30일 낙찰 공고 수(답 숫자), 보통 참여·낙찰 값 가운데, 지난 6달 낙찰 많은
 * 업체(실명), 지역 상세로 가는 링크 — 을 그린다(확정 시안 A의 `.a-side`). 업체 표는 칸을 바꿀 때 브라우저가 다시 읽는다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import {
  aboveFloorAnswer,
  participantsText,
  tooFewReason,
  type AreaFigureText
} from '@/entities/area-figure/utils/area-figure';
import type { AreaTileFigures } from '@/api/analysis';
import { buildAreaDetailRoute } from '@/routing/analysis';
import { stateActionLabel } from '@/shared/lib/state-action';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAreaWinners, type AreaWinnersRead } from '../hooks/use-area-winners';
import type { TileView } from '../utils/present-tile-map';

/**
 * 낙찰 값 가운데를 `하한선보다 0.036%p 위`로 쓴다. 숫자만 두면(`+0.036%p`) 무엇과 견준 차이인지·단위가 무엇인지 소리 내 읽을 때 빠진다.
 */
function aboveFloorLine(figure: AreaTileFigures['aboveFloorPp']): AreaFigureText {
  if (figure.kind === 'too-few') return { kind: 'empty', reason: tooFewReason(figure.count) };
  const answer = aboveFloorAnswer(figure);
  return { kind: 'value', text: `하한선보다 ${answer.number}${answer.unit}` };
}

/** 판에 보이는 낙찰 많은 업체 수다(시안 여섯 줄). */
const WINNER_ROWS = 6;

export function AreaPane({
  tile,
  isSido,
  onOpenSido
}: {
  readonly tile: TileView;
  /** 전국 시도 칸을 골랐는가. 그러면 그 시도의 시군구 칸 지도로 가는 단추를 둔다. */
  readonly isSido: boolean;
  readonly onOpenSido: () => void;
}) {
  return (
    <aside aria-labelledby='map-pane-title' data-slot='map-pane' className='map-pane'>
      <div>
        <h3 id='map-pane-title' className='text-heading font-bold text-ink-1'>
          {tile.fullName}
        </h3>
        {/* 줄 자리는 늘 둔다 — 칸마다 있다 없다 하면 아래 판이 흔들린다. */}
        <p className='h-5 text-label text-ink-3'>
          {tile.myBusinessCount > 0 && !isSido
            ? `내 사업장 ${formatCount(tile.myBusinessCount, '곳')}이 넣는 지역이에요`
            : null}
        </p>
      </div>
      <div>
        <p className='text-label text-ink-3'>지난 30일 낙찰 공고</p>
        <p className='flex items-baseline gap-0.5 text-ink-1'>
          <span className='text-value font-bold tabular-nums'>{groupDigits(tile.count)}</span>
          <span className='text-heading font-semibold'>건</span>
        </p>
      </div>
      <dl className='map-pane-sum'>
        <div>
          <dt>공고당 보통 참여</dt>
          <dd>
            <AreaFigure figure={participantsText(tile.figures.participants)} />
          </dd>
        </div>
        <div>
          <dt>낙찰 값 가운데</dt>
          <dd>
            <AreaFigure figure={aboveFloorLine(tile.figures.aboveFloorPp)} />
          </dd>
        </div>
      </dl>
      <Winners areaId={tile.areaId} />
      <div className='flex flex-col items-start gap-2'>
        {isSido ? (
          <Button variant='secondary' size='sm' onClick={onOpenSido}>
            {tile.name} 시군구 보기
          </Button>
        ) : null}
        <Link
          href={buildAreaDetailRoute({ areaId: tile.areaId, period: '12m' })}
          className='text-label font-semibold text-brand-strong hover:underline'
        >
          {tile.name} 지역 상세 ›
        </Link>
      </div>
    </aside>
  );
}

function Winners({ areaId }: { readonly areaId: string }) {
  const read = useAreaWinners(areaId);
  return (
    <div>
      <p className='mb-1 text-label font-bold text-ink-1'>지난 6달 낙찰이 많은 업체</p>
      <WinnerRows read={read} />
    </div>
  );
}

function WinnerRows({ read }: { readonly read: AreaWinnersRead }) {
  switch (read.kind) {
    case 'pending':
      return (
        <div className='flex flex-col gap-2' aria-hidden>
          {Array.from({ length: WINNER_ROWS }, (_, index) => (
            <Skeleton key={index} className='h-8 w-full' />
          ))}
        </div>
      );
    case 'failed':
      return (
        <div className='flex items-center justify-between gap-2 text-label text-ink-3'>
          <span>{customerStateCopy('block.read-failed', { subject: '업체 목록' }).title}</span>
          <Button variant='secondary' size='sm' onClick={read.retry}>
            {stateActionLabel('block.read-failed', 'retry')}
          </Button>
        </div>
      );
    case 'winners': {
      const rows = read.rows.slice(0, WINNER_ROWS);
      if (rows.length === 0)
        return <p className='text-label text-ink-3'>지난 6달 동안 낙찰한 업체가 없어요</p>;
      return (
        <ol className='map-pane-winners'>
          {rows.map((row) => (
            <li key={row.supplierPartyId}>
              <span className='truncate font-bold text-ink-1'>{row.label ?? '이름 모름'}</span>
              <span className='shrink-0 text-ink-2 tabular-nums'>{formatCount(row.wonCount)}</span>
            </li>
          ))}
        </ol>
      );
    }
  }
}
