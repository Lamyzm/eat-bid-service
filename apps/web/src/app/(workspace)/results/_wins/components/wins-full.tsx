/** @module 책임: 펼친 `그달 낙찰` 칸 — 왼쪽 낙찰 건수와 결과 갈래, 오른쪽 사업장별 실적과 낙찰한 공고 — 을 잇는다. 왼쪽은 접은 칸이 읽은 숫자라 펼치는 순간 선다. */
'use client';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { Skeleton } from '@/shared/ui/skeleton';

import { MoreRows } from '@/app/(workspace)/results/_components/more-rows';
import { EmptyNote, ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { useResultAuctions } from '@/app/(workspace)/results/_hooks/use-result-auctions';
import { shareText } from '@/app/(workspace)/results/_utils/share';
import { useBusinessReplays } from '../hooks/use-business-replays';
import { businessNotes, type WinsView } from '../utils/present-wins';
import { WON_LIST } from '../utils/won-list';
import { BusinessTable } from './business-table';
import { ResultLines } from './result-lines';
import { WonNotice } from './won-notice';

const PENDING = { kind: 'pending' } as const;

export default function WinsFull({
  view
}: {
  /** 새 기간의 숫자를 받는 동안 null이다. */
  readonly view: Extract<WinsView, { kind: 'counted' }> | null;
}) {
  const { method } = useMethod();
  const replays = useBusinessReplays(method);
  const won = useResultAuctions(WON_LIST);
  return (
    <TileFull>
      <TileSide>
        {view === null ? (
          <FaceSkeleton />
        ) : (
          <>
            <TileNumber unit='건'>{groupDigits(view.won)}</TileNumber>
            <p className='text-control font-medium text-tile-sub tabular-nums'>
              넣은 공고 {formatCount(view.entered)} 중{' '}
              <b className='text-tile-ink'>{shareText(view.won, view.entered)}</b>
            </p>
            <ResultLines entered={view.entered} parts={view.parts} />
          </>
        )}
      </TileSide>
      <TileSheet
        title='사업장별 실적'
        description={
          view === null ? (
            <Skeleton className='inline-block h-[0.8em] w-3/5 align-baseline' />
          ) : (
            // 적을 것이 없어도 한 줄을 비워, 받은 뒤 표가 올라오지 않게 한다.
            <span className='block min-h-lh'>{businessNotes(view.businesses).join('. ')}</span>
          )
        }
      >
        {view === null ? (
          // 사업장 표의 길이를 아직 몰라 아래 목록의 자리를 정할 수 없다. 판 전체를 막대로 두어, 표가 선 뒤 목록이 밀려 내려가지 않게 한다.
          <ReadSheet state={PENDING} subject='사업장별 실적'>
            {() => null}
          </ReadSheet>
        ) : (
          <>
            <BusinessTable businesses={view.businesses} method={method} replays={replays} />
            {replays.kind === 'failed' ? (
              <div className='p-3'>
                <ReadFailure subject='사업장별 eatbid 값 결과' onRetry={replays.retry} />
              </div>
            ) : null}
            <h4 className='mt-5 mb-1 px-3 text-subhead font-bold tabular-nums'>
              낙찰한 공고 {formatCount(view.won)}
            </h4>
            <ReadSheet state={won} subject='낙찰한 공고'>
              {({ rows, more }) =>
                rows.length === 0 ? (
                  <EmptyNote>이 기간에는 낙찰한 공고가 없어요.</EmptyNote>
                ) : (
                  <>
                    <ul>
                      {rows.map((row) => (
                        <WonNotice key={row.auctionId} row={row} />
                      ))}
                    </ul>
                    <MoreRows more={more} />
                  </>
                )
              }
            </ReadSheet>
          </>
        )}
      </TileSheet>
    </TileFull>
  );
}
