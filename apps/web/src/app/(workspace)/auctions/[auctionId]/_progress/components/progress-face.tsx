/** @module 책임: 명단이 나오기 전 첫 칸의 기본 모습 — 큰 시간, 예상 참여 업체 수, 단계, 내가 넣은 값 — 을 그린다. 값은 자리에 들어가는 만큼만 보인다. */
import { customerStateCopy } from '@eatbid/state-words';

import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileList } from '@/shared/ui/expand-board/tile-face';

import {
  NATIONAL_MODEL,
  NATIONAL_NAME
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { CrowdGuess } from '../utils/crowd';
import type { OwnValue } from '../utils/own-values';
import type { Progress } from '../utils/progress';
import { ProgressNumber } from './progress-number';
import { ProgressSteps } from './progress-steps';

export function ProgressFace({
  progress: { main, steps, failed },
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
  return (
    <>
      <ProgressNumber main={main} />
      {crowd === null ? null : (
        <TileCaption>예상 참여 업체 수 {formatCount(crowd.middle, '곳')}</TileCaption>
      )}
      <TileFigure>
        <div className='flex h-full flex-col justify-end gap-3'>
          <ProgressSteps steps={steps} failed={failed} />
          {unread ? (
            <p className='shrink-0 text-label font-semibold text-tile-sub'>
              {customerStateCopy('block.read-failed', { subject: '사업장' }).title}
            </p>
          ) : null}
          <OwnBids values={values} standingId={standingId} extensionMissing={extensionMissing} />
        </div>
      </TileFigure>
    </>
  );
}

function OwnBids({
  values,
  standingId,
  extensionMissing
}: {
  readonly values: readonly OwnValue[];
  readonly standingId: string | null;
  readonly extensionMissing: boolean;
}) {
  const entered = values.filter(({ bid }) => bid !== null);
  const standing = values.find(({ businessId }) => businessId === standingId);
  const national =
    standing?.bid === null &&
    standing.eatbid.kind === 'value' &&
    standing.eatbid.modelId === NATIONAL_MODEL
      ? standing.eatbid.value.rate
      : null;
  if (values.length === 0) return null;
  return (
    <div className='flex min-h-0 shrink flex-col gap-1.5 border-t border-tile-line pt-3 text-label'>
      {standing === undefined || national === null ? null : (
        <p className='flex shrink-0 items-center gap-2 text-control font-semibold'>
          <span className='mr-auto truncate'>{standing.name}</span>
          <span className='rounded-badge bg-tile-ink px-1.5 text-table font-semibold whitespace-nowrap text-tile-ground'>
            {NATIONAL_NAME}
          </span>
          <b className='tabular-nums'>{formatValuePercent(national.text)}</b>
        </p>
      )}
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
