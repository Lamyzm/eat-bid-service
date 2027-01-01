/**
 * @module 책임: 업체 한 곳의 낙찰과 참여 업체 평균을 큰 수 둘과 막대 둘로 그린다. 높은 투찰 때문에 적어 보일 뿐인 업체는 막대로 견주지 않고 두 수와 그
 * 투찰 건수만 적는다(#1689).
 */
import type { OperatorListedFirm } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';

import { comparesToAverage } from '../utils/listed-firm';
import { FirmTile, TileNumber } from './firm-tile';

const WON = 'bg-tile-won';
// 호박 칸의 기본 표지색은 낙찰의 호박과 거의 같아 막대 둘이 구별되지 않는다.
const AVERAGE = 'bg-(--eb-tile-amber-line-other)';

interface AwardTileProps {
  /** `2026년`이나 `12달`이다. 센 적이 없으면 null이다. */
  readonly periodName: string | null;
  /** 기간 안에 투찰한 공고가 없으면 null이다. */
  readonly listed: OperatorListedFirm | null;
  readonly className?: string;
}

export function AwardTile({ periodName, listed, className }: AwardTileProps) {
  const title = periodName === null ? '낙찰' : `${periodName} 낙찰`;
  return (
    <FirmTile tone='amber' title={title} className={className}>
      {listed === null ? <NoRecord /> : <Awards listed={listed} />}
    </FirmTile>
  );
}

export function NoRecord() {
  return <p className='mt-2 text-control font-medium text-tile-sub'>투찰 기록이 없어요</p>;
}

function Awards({ listed }: { readonly listed: OperatorListedFirm }) {
  const average = Number(listed.averageAwardCount);
  const longer = Math.max(listed.awardedCount, average);
  const compared = comparesToAverage(listed) && longer > 0;
  const high = listed.highBids?.bidCount ?? 0;
  return (
    <>
      <dl
        className={cn(
          'mt-2 flex gap-x-5 gap-y-1 @max-[12rem]/tile:flex-col',
          !compared && 'flex-col'
        )}
      >
        <Figure
          label='낙찰'
          mark={compared ? WON : null}
          value={groupDigits(listed.awardedCount)}
        />
        <Figure
          label='참여 업체 평균'
          mark={compared ? AVERAGE : null}
          value={groupDigits(listed.averageAwardCount)}
        />
      </dl>
      {compared ? (
        <div aria-hidden className='mt-auto grid gap-1.25 pt-2.5'>
          <Bar share={listed.awardedCount / longer} className={WON} />
          <Bar share={average / longer} className={AVERAGE} />
        </div>
      ) : null}
      {compared || high === 0 ? null : (
        <p className='mt-auto pt-2 text-control font-medium text-tile-sub tabular-nums'>
          너무 높게 넣은 투찰 {formatCount(high)}
        </p>
      )}
    </>
  );
}

function Figure({
  label,
  mark,
  value
}: {
  readonly label: string;
  /** 막대와 같은 색의 네모다. 막대를 그리지 않으면 null이다. */
  readonly mark: string | null;
  readonly value: string;
}) {
  return (
    <div>
      <dt className='flex items-center gap-1.5 text-control font-medium whitespace-nowrap text-tile-sub'>
        {mark === null ? null : <span className={cn('size-2.75 shrink-0 rounded-badge', mark)} />}
        {label}
      </dt>
      <dd>
        <TileNumber value={value} unit='건' />
      </dd>
    </div>
  );
}

function Bar({ share, className }: { readonly share: number; readonly className: string }) {
  return (
    <span
      className={cn('h-9 min-w-1 rounded-badge @max-[12rem]/tile:h-2.5', className)}
      style={{ width: `${(share * 100).toFixed(2)}%` }}
    />
  );
}
