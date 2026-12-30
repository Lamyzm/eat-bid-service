/** @module 책임: 명단이 나오기 전 첫 칸의 기본 모습 — 시간, 예상 참여 업체 수, 고른 사업장의 이번 값, 단계, 내가 넣은 값 — 을 그린다. 값은 자리에 들어가는 만큼만 보인다. */
import { customerStateCopy } from '@eatbid/state-words';

import { cn } from '@/shared/lib/cn';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileList } from '@/shared/ui/expand-board/tile-face';

import type { CrowdGuess } from '../utils/crowd';
import type { OwnValue } from '../utils/own-values';
import type { Progress } from '../utils/progress';
import { standingValueOf } from '../utils/standing';
import { ProgressNumber } from './progress-number';
import { ProgressSteps } from './progress-steps';
import { StandingValue } from './standing-value';

export function ProgressFace({
  progress: { main, steps, failed, biddable },
  crowd,
  values,
  unread,
  standingId,
  extensionMissing
}: {
  readonly progress: Progress;
  readonly crowd: CrowdGuess | null;
  readonly values: readonly OwnValue[];
  /** 사업장 목록을 못 읽었다. */
  readonly unread: boolean;
  readonly standingId: string | null;
  readonly extensionMissing: boolean;
}) {
  const entered = values.filter(({ bid }) => bid !== null);
  // 유찰된 공고에는 이번에 넣을 값이 없다.
  const standing = failed ? null : standingValueOf(values, standingId);
  return (
    <>
      <ProgressNumber main={main} quiet={standing !== null} />
      {crowd === null ? null : (
        <TileCaption>예상 참여 업체 수 {formatCount(crowd.middle, '곳')}</TileCaption>
      )}
      <TileFigure>
        <div className='flex h-full flex-col justify-end gap-3'>
          {standing === null ? null : (
            <StandingValue value={standing} copyable={biddable} roomForBid={entered.length > 0} />
          )}
          <div className='flex max-h-1/2 min-h-21 flex-1 flex-col'>
            <ProgressSteps steps={steps} failed={failed} />
          </div>
          {unread ? (
            <p className='shrink-0 text-label font-semibold text-tile-sub'>
              {customerStateCopy('block.read-failed', { subject: '사업장' }).title}
            </p>
          ) : null}
          {values.length === 0 ? null : (
            <OwnBids
              entered={entered}
              extensionMissing={extensionMissing}
              belowValue={standing !== null}
            />
          )}
        </div>
      </TileFigure>
    </>
  );
}

function OwnBids({
  entered,
  extensionMissing,
  belowValue
}: {
  readonly entered: readonly OwnValue[];
  readonly extensionMissing: boolean;
  /** 고른 사업장의 값이 같은 칸 위쪽에 서 있다. */
  readonly belowValue: boolean;
}) {
  return (
    <div
      className={cn(
        'flex min-h-0 shrink flex-col gap-1.5 border-t border-tile-line pt-3 text-label',
        // 낮은 칸(휴대폰, 태블릿)에 고른 사업장의 값까지 서면 목록이 한 줄도 안 들어간다. 제목만 남기지 않고 펼친 칸에 맡긴다.
        belowValue && entered.length > 0 && '[@container_figure_(height<22.5rem)]:hidden'
      )}
    >
      <p className='shrink-0 font-semibold text-tile-sub'>
        {extensionMissing
          ? '내가 넣은 값은 크롬 확장을 연결하면 개찰 전에도 나와요'
          : `내가 넣은 값 ${formatCount(entered.length, '곳')}`}
      </p>
      {entered.length === 0 ? null : (
        <TileList>
          {entered.map(({ businessId, name, bid }) => (
            <li
              key={businessId}
              className='flex justify-between gap-3 py-0.5 text-control font-semibold tabular-nums'
            >
              <span className='truncate'>{name}</span>
              <b>{bid === null ? null : formatValuePercent(bid.rate.text)}</b>
            </li>
          ))}
        </TileList>
      )}
    </div>
  );
}
