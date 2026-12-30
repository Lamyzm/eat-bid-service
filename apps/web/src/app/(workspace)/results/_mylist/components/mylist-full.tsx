/** @module 책임: 펼친 `넣은 공고` 칸 — 찾기와 칩, 날짜로 묶은 표, 고른 공고의 값, 표 대신 보는 점 그림 — 을 잇는다. */
'use client';

import type { MyResultFiguresWire } from '@eatbid/contracts/api/v1/me';
import { useQueryState } from 'nuqs';
import { useState } from 'react';

import { useRevealPick } from '@/shared/ui/expand-board/use-reveal-pick';

import { CountText } from '@/app/(workspace)/results/_components/count-text';
import { FilterChips } from '@/app/(workspace)/results/_components/filter-chips';
import { MethodSegments } from '@/app/(workspace)/results/_components/method-segments';
import { NoticeCard } from '@/app/(workspace)/results/_components/notice-card';
import { EmptyNote, ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { Segments } from '@/app/(workspace)/results/_components/segments';
import { WideFull, WidePanel } from '@/app/(workspace)/results/_components/wide-full';
import { useMethodWins } from '@/app/(workspace)/results/_hooks/use-method-wins';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { usePickedRow } from '@/app/(workspace)/results/_hooks/use-picked-row';
import { boardSearchParsers } from '@/app/(workspace)/results/_utils/board-search';
import { differingCount } from '@/app/(workspace)/results/_utils/differing';
import { periodName } from '@/app/(workspace)/results/_utils/period';
import { useMyList } from '../hooks/use-my-list';
import { listChips } from '../utils/list-filters';
import { NoticeSearch } from './notice-search';
import { NoticeTable } from './notice-table';
import { DotsBasis } from './dots-basis';
import { SideSegments } from './side-segments';
import { ValueSwap } from './value-swap';

const LOOKS = [
  { value: 'list', label: '목록' },
  { value: 'dots', label: 'eatbid 값과 비교' }
] as const;
const UNCOUNTED = { counts: undefined, compare: undefined };

export default function MylistFull({
  figures,
  firstPick
}: {
  /** 기간 전체의 수다. 새 기간의 수를 받는 동안 null이다. */
  readonly figures: MyResultFiguresWire | null;
  /** 접은 칸에서 눌러 온 공고다. */
  readonly firstPick: string | null;
}) {
  const { period } = usePeriod();
  const [look, setLook] = useQueryState('s', boardSearchParsers.s);
  const dots = look === 'dots';
  const { method, filter, pickFilter, q, search, listed, isRefreshing, isCounting, listKey } =
    useMyList(!dots);
  const { pickedId, pick, card } = usePickedRow(listed, firstPick);
  const reveal = useRevealPick(firstPick !== null);
  const [isMine, setIsMine] = useState(true);
  const wins = useMethodWins();
  const replay =
    wins.kind === 'ready'
      ? wins.value.methods.find((entry) => entry.method === method)?.figures
      : undefined;
  const chips = listChips(listed.kind === 'ready' ? listed.value : UNCOUNTED, {
    period: figures,
    periodDiffers: replay === undefined ? null : differingCount(replay),
    method,
    picked: filter
  });
  return (
    <WideFull layout={dots ? 'solo' : 'duo'}>
      <WidePanel
        corner={dots ? 'always' : 'top'}
        title={
          <>
            {periodName(period)} 넣은 공고 <CountText count={figures?.entered ?? null} />
          </>
        }
        tools={
          dots ? (
            <SideSegments isMine={isMine} onMine={setIsMine} />
          ) : (
            <>
              <NoticeSearch q={q} onSearch={search} />
              <MethodSegments />
            </>
          )
        }
        bar={
          <>
            <Segments label='보기' options={LOOKS} value={look} onPick={setLook} />
            {dots ? (
              <DotsBasis method={method} />
            ) : (
              // 칩이 `보기` 단추와 한 줄에서 이어져 두 줄 안에 선다.
              <FilterChips
                label='결과'
                chips={chips}
                value={filter}
                onPick={pickFilter}
                isCounting={isCounting}
                className='contents'
              />
            )}
          </>
        }
        scrollKey={dots ? 'dots' : listKey}
      >
        {dots ? (
          <ValueSwap method={method} side={isMine ? 'mine' : method} />
        ) : (
          <ReadSheet state={listed} subject='공고'>
            {(ready) =>
              ready.rows.length === 0 ? (
                <EmptyNote>이 조건에 맞는 공고가 없어요.</EmptyNote>
              ) : (
                // 새 답이 앞 목록을 바꿀 때도 앞에서부터 나눠 붙인다.
                <NoticeTable
                  key={String(isRefreshing)}
                  listed={ready}
                  method={method}
                  pickedId={pickedId}
                  firstId={firstPick}
                  bodyRef={reveal}
                  onPick={pick}
                />
              )
            }
          </ReadSheet>
        )}
      </WidePanel>
      {dots ? null : <NoticeCard state={card} />}
    </WideFull>
  );
}
