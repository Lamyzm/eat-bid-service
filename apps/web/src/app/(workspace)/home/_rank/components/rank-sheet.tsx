/** @module 책임: 고른 달까지의 순위 판 — 상위 업체 막대, 고른 업체의 상세 링크, 순위 밖 내 사업장 — 을 그린다. */
'use client';

import Link from 'next/link';
import { useState } from 'react';

import { buildFirmRoute } from '@/routing/firm';
import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button, buttonVariants } from '@/shared/ui/button';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { Icons } from '@/shared/ui/icons';
import { m, type Transition } from '@/shared/ui/motion';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { OwnRank, OwnRanks, RaceBar } from '../utils/present-race';

/** 달을 넘기면 앞지른 업체가 제자리로 올라간다. */
const MOVE: Transition = { layout: { type: 'tween', duration: 0.62, ease: [0.25, 0.95, 0.25, 1] } };

function reveal(list: HTMLElement | null) {
  list?.scrollIntoView({ block: 'nearest' });
}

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
  const chosen = bars.find((bar) => bar.supplierPartyId === picked);
  const [opened, setOpened] = useState(false);
  return (
    <TileSheet
      title={`${monthTitle(month)}까지 누적`}
      description={
        <>
          <p>업체를 누르면 선이 굵게 표시돼요</p>
          <FirmLink chosen={chosen} />
        </>
      }
    >
      {/* 열 줄과 내 사업장 줄이 판 하나에 함께 들어온다. 아주 낮은 판에서만 스크롤한다. */}
      <div className='flex h-full min-h-88 flex-col gap-3 px-2.5'>
        {bars.length === 0 ? (
          <p className='py-6 text-control text-ink-3'>아직 낙찰된 공고가 없어요</p>
        ) : (
          <ol
            data-tile-tone='amber'
            className='grid min-h-0 flex-1 grid-rows-[repeat(10,minmax(1.5rem,1fr))] gap-1.5'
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
        {own.first.length === 0 ? null : (
          <ul
            aria-label='내 사업장 순위'
            className={cn(OWN_LIST, 'shrink-0 border-t border-line pt-1.5 text-label')}
          >
            {own.first.map((each) => (
              <OwnLine key={each.businessId} own={each} />
            ))}
            {own.rest.length === 0 ? null : (
              <li>
                <Button
                  variant='ghost'
                  size='sm'
                  className='-ml-2 gap-1 px-2 text-ink-2 aria-expanded:[&_svg]:rotate-180'
                  aria-expanded={opened}
                  onClick={() => setOpened(!opened)}
                >
                  {opened ? '접기' : `내 사업장 ${formatCount(own.rest.length, '곳')} 더 보기`}
                  <Icons.chevronDown aria-hidden />
                </Button>
              </li>
            )}
          </ul>
        )}
      </div>
      {/* 위 열 줄의 높이를 건드리지 않게 그 아래에 잇고, 나온 줄이 보이도록 판을 내린다. */}
      {opened && own.rest.length > 0 ? (
        <ul
          ref={reveal}
          aria-label='나머지 내 사업장 순위'
          className={cn(OWN_LIST, 'px-2.5 text-label')}
        >
          {own.rest.map((each) => (
            <OwnLine key={each.businessId} own={each} />
          ))}
        </ul>
      ) : null}
    </TileSheet>
  );
}

/** 고른 업체의 상세로 가는 단추다. 업체 화면이 닫혀 있거나 그 달 상위에 없으면 자리만 지켜 아래 줄이 뛰지 않는다. */
function FirmLink({ chosen }: { readonly chosen: RaceBar | undefined }) {
  const { firmPages } = useHomeScope();
  if (!firmPages) return null;
  return (
    <div className='mt-1.5 h-8'>
      {chosen === undefined ? null : (
        <Link
          href={buildFirmRoute({ supplierPartyId: chosen.supplierPartyId })}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          <span className='flex min-w-0 whitespace-pre'>
            <span className='max-w-40 truncate'>{chosen.name}</span> 보기
          </span>
          <Icons.chevronRight aria-hidden />
        </Link>
      )}
    </div>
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
    <Button
      variant='ghost'
      interaction='quiet'
      aria-pressed={picked}
      className='flex h-full max-h-11 w-full justify-start gap-2.5 rounded-row p-0 text-label font-bold text-ink-1 hover:bg-transparent'
      onClick={() => onPick(supplierPartyId)}
    >
      <span className='w-7 shrink-0 text-center font-semibold text-ink-3 tabular-nums'>
        {rank}
        <span className='sr-only'>위</span>
      </span>
      <span
        data-tile-tone={mine ? 'sky' : undefined}
        className={cn(
          'relative isolate flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-row bg-tile-ground/45 px-3 text-tile-ink',
          picked && 'outline-2 -outline-offset-2 outline-tile-ink'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-0 left-0 -z-1 rounded-row transition-[width] duration-(--motion-duration-panel)',
            mine ? 'bg-tile-track' : 'bg-tile-mark'
          )}
          style={{ width: `${share * 100}%` }}
        />
        <span className='truncate'>{name}</span>
        {mine ? <span className='shrink-0 font-medium'>내 사업장</span> : null}
      </span>
      <span className='w-9 shrink-0 text-right text-subhead tabular-nums'>
        {groupDigits(count)}
        <span className='sr-only'>건</span>
      </span>
    </Button>
  );
}

const OWN_LIST = 'flex flex-wrap items-center gap-x-7';

function OwnLine({ own: { name, rank, count } }: { readonly own: OwnRank }) {
  return (
    <li className='flex h-8 min-w-0 items-center gap-1.5'>
      <span className='truncate font-semibold text-brand-strong'>{name}</span>
      {rank === null ? null : (
        <b className='text-subhead font-bold text-brand-strong tabular-nums'>{rank}위</b>
      )}
      <span className='text-ink-3 tabular-nums'>{formatCount(count)}</span>
    </li>
  );
}
