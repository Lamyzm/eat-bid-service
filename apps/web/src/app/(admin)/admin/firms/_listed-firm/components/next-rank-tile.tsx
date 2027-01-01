/** @module 책임: 업체 한 곳이 낙찰 업체 바로 다음 순위였던 공고 수를 네모로, 투찰 수와 하한미달의 몫과 추천이 나오는 공고를 글로 그린다(#1689·#1696). */
import type { OperatorListedFirm } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';

import { SQUARES_BOX, squaresHeight, squaresPath } from '../utils/count-squares';
import { belowFloorShare, recommendablePercent } from '../utils/listed-firm';
import { NoRecord } from './award-tile';
import { FirmTile, TileNumber } from './firm-tile';

interface NextRankTileProps {
  readonly periodName: string | null;
  readonly listed: OperatorListedFirm | null;
  readonly className?: string;
}

export function NextRankTile({ periodName, listed, className }: NextRankTileProps) {
  return (
    <FirmTile tone='sky' title='바로 다음 순위' className={className}>
      {listed === null ? <NoRecord /> : <NextRanks listed={listed} periodName={periodName} />}
    </FirmTile>
  );
}

function NextRanks({
  listed,
  periodName
}: {
  readonly listed: OperatorListedFirm;
  readonly periodName: string | null;
}) {
  const count = listed.nextRankCount;
  const share = belowFloorShare(listed);
  const recommendable = recommendablePercent(listed);
  return (
    <>
      <div className='mt-2'>
        <TileNumber value={groupDigits(count)} unit='건' />
      </div>
      {count === 0 ? null : (
        <svg
          aria-hidden
          viewBox={`0 0 ${SQUARES_BOX.width} ${squaresHeight(count).toFixed(2)}`}
          preserveAspectRatio='xMinYMax meet'
          className='mt-auto max-h-18 w-full pt-2.5'
        >
          <path d={squaresPath(count)} className='fill-tile-mark' />
        </svg>
      )}
      <p
        className={cn(
          'pt-2 text-control font-medium text-tile-sub tabular-nums',
          count === 0 && 'mt-auto'
        )}
      >
        {periodName} 투찰 {formatCount(listed.bidCount)}
        {share === null ? null : <span> · 하한미달 {Math.round(share * 100)}%</span>}
        {recommendable === null ? null : (
          <span className='block'>
            추천이 나오는 공고 {formatCount(listed.recommendableBids?.bidCount ?? 0)} ·{' '}
            {recommendable}%
          </span>
        )}
      </p>
    </>
  );
}
