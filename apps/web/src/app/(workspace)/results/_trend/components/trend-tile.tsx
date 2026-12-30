/** @module 책임: `월별 낙찰` 칸을 판에 놓는다. 고른 기간과 상관없이 이번 달까지 열두 달이고, 고른 달만 표지로 짚는다. 접은 막대를 누르면 그달을 고르고
 * 펼친다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { useTilePick } from '@/shared/ui/expand-board/use-tile-pick';

import { ReadFace } from '@/app/(workspace)/results/_components/read-face';
import { WideWait } from '@/app/(workspace)/results/_components/wide-full';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { useRecentPeriods } from '@/app/(workspace)/results/_hooks/use-periods';
import { trendView } from '../utils/present-trend';
import { TREND_TILE } from '../utils/tile';
import { TrendFace } from './trend-face';

const TrendFull = lazyFull(() => import('./trend-full'));

export function TrendTile() {
  const state = useRecentPeriods();
  const { period, pickPeriod } = usePeriod();
  const { pick } = useTilePick(TREND_TILE.id);
  return (
    <BoardTile
      {...TREND_TILE}
      onIntent={TrendFull.preload}
      full={
        <WideWait layout='solo'>
          <TrendFull />
        </WideWait>
      }
    >
      <ReadFace state={state}>
        {(response) => (
          <TrendFace
            view={trendView(response)}
            pickedMonth={period.kind === 'month' ? period.month : null}
            onPick={(month) => {
              pickPeriod({ kind: 'month', month });
              pick(month);
            }}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
