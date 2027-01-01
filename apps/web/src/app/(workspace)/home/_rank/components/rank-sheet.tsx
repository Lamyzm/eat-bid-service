/** @module 책임: 고른 달까지의 순위 판 — 상위 업체 막대와 고른 업체의 상세 링크 — 을 그린다. 내 사업장 순위는 `own-ranks-below.tsx`가 그 아래에 잇는다. */
'use client';

import Link from 'next/link';

import { buildFirmRoute } from '@/routing/firm';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { SETTLE_CURVE } from '@/shared/lib/settle-curve';
import { Button, buttonVariants } from '@/shared/ui/button';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';
import { RowFill } from '@/shared/ui/grow-bar';
import { Icons } from '@/shared/ui/icons';
import { m, type Transition } from '@/shared/ui/motion';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { OwnRanks, RaceBar } from '../utils/present-race';
import { OwnRanksBelow } from './own-ranks-below';

/** 달을 넘기면 앞지른 업체가 제자리로 올라간다. */
const MOVE: Transition = { layout: { type: 'tween', duration: 0.62, ease: SETTLE_CURVE } };

export function RankSheet({
  month,
  bars,
  picked,
  onPick,
  own
}: {
  readonly month: string;
  readonly bars: readonly RaceBar[];
  readonly picked: string | null;
  readonly onPick: (supplierPartyId: string) => void;
  readonly own: OwnRanks;
}) {
  // 열 곳 아래의 내 사업장도 접은 칸에서 골라 올 수 있다.
  const chosen = [...bars, ...own.first, ...own.rest].find(
    ({ supplierPartyId }) => supplierPartyId === picked
  );
  return (
    <TileSheet
      title={<FlowText roll='digits'>{`${monthTitle(month)}까지 누적`}</FlowText>}
      description={
        <div className='flex min-h-10 items-center gap-3'>
          <p className='min-w-28 text-balance short:hidden'>업체를 누르면 선이 굵게 표시돼요</p>
          {chosen === undefined ? null : <FirmLink supplierPartyId={picked} name={chosen.name} />}
        </div>
      }
    >
      <OwnRanksBelow
        own={own}
        picked={picked}
        isPickedBelow={!bars.some(({ supplierPartyId }) => supplierPartyId === picked)}
      >
        {bars.length === 0 ? (
          <p className='py-6 text-control text-ink-3'>아직 낙찰된 공고가 없어요</p>
        ) : (
          <ol
            data-tile-tone='amber'
            className='grid flex-1 grid-rows-[repeat(10,minmax(2rem,1fr))] max-lg:grid-rows-[repeat(10,minmax(2.75rem,1fr))]'
          >
            {bars.map((bar) => (
              <m.li
                key={bar.supplierPartyId}
                layout='position'
                layoutDependency={month}
                transition={MOVE}
                className='flex min-h-0 items-center'
              >
                <RankLine bar={bar} picked={bar.supplierPartyId === picked} onPick={onPick} />
              </m.li>
            ))}
          </ol>
        )}
      </OwnRanksBelow>
    </TileSheet>
  );
}

/** 고른 업체의 상세로 가는 단추다. 업체 화면이 닫혀 있거나 그 달의 순위 판에 없으면 나오지 않고, 설명 줄은 단추 높이를 지켜 아래 줄이 뛰지 않는다. */
function FirmLink({
  supplierPartyId,
  name
}: {
  readonly supplierPartyId: string | null;
  readonly name: string;
}) {
  const { firmPages } = useHomeScope();
  if (!firmPages || supplierPartyId === null) return null;
  return (
    <Link
      href={buildFirmRoute({ supplierPartyId })}
      className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'min-w-0 max-lg:h-11')}
    >
      <span className='flex min-w-0 whitespace-pre'>
        <span className='max-w-40 truncate'>{name}</span> 보기
      </span>
      <Icons.chevronRight aria-hidden />
    </Link>
  );
}

function RankLine({
  bar: { supplierPartyId, rank, name, count, share, mine },
  picked,
  onPick
}: {
  readonly bar: RaceBar;
  readonly picked: boolean;
  readonly onPick: (supplierPartyId: string) => void;
}) {
  return (
    // 누르는 자리는 48px까지 줄 높이를 다 쓰고, 이웃 막대와의 틈은 그 안에서 낸다. 틈을 줄 사이에 두면 낮은 판에서 누를 자리가 32px보다 낮아진다.
    <Button
      variant='ghost'
      interaction='quiet'
      aria-pressed={picked}
      className='flex h-full max-h-12 w-full justify-start gap-2.5 rounded-row p-0 text-label font-bold text-ink-1 hover:bg-transparent'
      onClick={() => onPick(supplierPartyId)}
    >
      <span className='w-7 shrink-0 text-center font-semibold text-ink-3 tabular-nums'>
        <FlowText>{String(rank)}</FlowText>
        <span className='sr-only'>위</span>
      </span>
      <span
        data-tile-tone={mine ? 'sky' : undefined}
        className={cn(
          'relative isolate flex h-[calc(100%-0.375rem)] min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-row bg-tile-ground/45 px-3 text-tile-ink',
          picked && 'outline-2 -outline-offset-2 outline-tile-ink'
        )}
      >
        <RowFill
          share={share}
          className={cn('-z-1 rounded-row', mine ? 'bg-tile-track' : 'bg-tile-mark')}
        />
        <span className='truncate'>{name}</span>
        {mine ? <span className='shrink-0 font-medium'>내 사업장</span> : null}
      </span>
      <span className='w-9 shrink-0 text-right text-subhead tabular-nums'>
        <FlowText>{groupDigits(count)}</FlowText>
        <span className='sr-only'>건</span>
      </span>
    </Button>
  );
}
