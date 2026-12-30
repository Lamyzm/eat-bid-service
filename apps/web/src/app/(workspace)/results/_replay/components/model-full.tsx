/**
 * @module 책임: 펼친 `eatbid 값이었다면 낙찰` 칸의 자리 — 방식마다의 낙찰, 달마다의 낙찰, 결과가 달라진 공고, 고른 공고의 값 — 를 잇는다. 달 하나를 보면 왼쪽 표가
 * 곧 그달이라 달마다의 막대를 세우지 않는다.
 */
'use client';

import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileSide } from '@/shared/ui/expand-board/tile-full';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import { CountText } from '@/app/(workspace)/results/_components/count-text';
import { FilterChips } from '@/app/(workspace)/results/_components/filter-chips';
import { MoreRows } from '@/app/(workspace)/results/_components/more-rows';
import { NoticeCard } from '@/app/(workspace)/results/_components/notice-card';
import { EmptyNote, ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { WideFull, WidePanel } from '@/app/(workspace)/results/_components/wide-full';
import { useSelectedSource } from '@/app/(workspace)/results/_hooks/use-selected-source';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { usePickedPeriods } from '@/app/(workspace)/results/_hooks/use-periods';
import { usePickedRow } from '@/app/(workspace)/results/_hooks/use-picked-row';
import { differingCount } from '@/app/(workspace)/results/_utils/differing';
import { useCompared } from '../hooks/use-compared';
import { methodLines } from '../utils/method-lines';
import { monthStrip } from '../utils/month-strip';
import { ComparedTable } from './compared-table';
import { MethodTable } from './method-table';
import { MonthStrip } from './month-strip';

type Methods = MyValueMethodWinsV1Response['methods'];
type Figures = Methods[number]['figures'];

export default function ModelFull({
  methods,
  figures
}: {
  /** 둘 다 새 기간의 숫자를 받는 동안 null이다. */
  readonly methods: Methods | null;
  /** 고른 방식의 숫자다. */
  readonly figures: Figures | null;
}) {
  const { method, pickMethod } = useMethod();
  const source = useSelectedSource();
  const { period, span } = usePeriod();
  const { chips, compare, pickCompare, listed } = useCompared(figures);
  const { pickedId, pick, card } = usePickedRow(listed);
  const notices = (
    <WidePanel
      title={
        <>
          결과가 달라진 공고 <CountText count={figures === null ? null : differingCount(figures)} />
        </>
      }
      bar={
        <div data-slot='compared-chips'>
          <FilterChips
            label='결과'
            chips={chips}
            value={compare}
            onPick={pickCompare}
            isCounting={figures === null}
          />
        </div>
      }
      scrollKey={`${method}-${compare}`}
    >
      <ReadSheet state={listed} subject='공고'>
        {({ rows, more }) =>
          rows.length === 0 ? (
            <EmptyNote>이 기간에는 해당하는 공고가 없어요.</EmptyNote>
          ) : (
            <>
              <ComparedTable rows={rows} pickedId={pickedId} onPick={pick} />
              <MoreRows more={more} />
            </>
          )
        }
      </ReadSheet>
    </WidePanel>
  );
  return (
    <WideFull layout='trio'>
      <TileSide>
        {methods === null || figures === null ? (
          <FaceSkeleton />
        ) : (
          <>
            <TileNumber unit='건'>{groupDigits(figures.replayWon)}</TileNumber>
            <MethodTable
              lines={methodLines(methods, figures, source)}
              sole={source.sole}
              picked={method}
              onPick={pickMethod}
            />
            <Basis compared={figures.compared} />
          </>
        )}
      </TileSide>
      {/* 한 달만 보는 때(1월에 고른 올해도 그렇다)는 왼쪽 표가 곧 그달이다. */}
      {period.kind === 'month' || span.fromMonth === span.throughMonth ? (
        notices
      ) : (
        <div data-slot='model-middle' data-span={period.kind}>
          <MonthStrip
            strip={methods === null ? null : monthStrip(methods, method, period.kind)}
            method={method}
            sole={source.sole}
          />
          {notices}
        </div>
      )}
      <NoticeCard state={card} />
    </WideFull>
  );
}

function Basis({ compared }: { readonly compared: number }) {
  const periods = usePickedPeriods();
  return (
    <p className='mt-auto text-table leading-snug text-tile-sub tabular-nums'>
      {periods.kind === 'ready'
        ? `넣은 공고 ${formatCount(periods.value.total.figures.entered)} 가운데 `
        : null}
      eatbid 값이 있는 {formatCount(compared)}을 비교했어요.
    </p>
  );
}
