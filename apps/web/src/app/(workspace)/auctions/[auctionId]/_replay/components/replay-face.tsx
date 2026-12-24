/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 기본 모습을 그린다. 넣은 기록이 있으면 사업장과 방식마다의 낙찰 수, 없으면 최근 공고의 전국 값과 실제 낙찰이다. */
import { customerStateCopy } from '@eatbid/state-words';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { TileCount } from '@/app/(workspace)/auctions/[auctionId]/_components/tile-count';
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { countReplay } from '../utils/replay-count';

const RECENT = 8;

export function ReplayFace({
  item,
  rounds,
  values,
  standing,
  registered
}: {
  /** `육류`, 품목을 모르면 `공고`다. */
  readonly item: string;
  readonly rounds: readonly Round[];
  readonly values: EatbidValues;
  readonly standing: OwnBusiness | null;
  /** 등록한 사업장이 없으면 넣은 공고를 말할 수 없다. */
  readonly registered: boolean;
}) {
  const count = countReplay(rounds, values, standing);
  if (!registered)
    return (
      <>
        <TileNumber size='name'>기록 없음</TileNumber>
        <TileCaption>{customerStateCopy('block.no-business').title}</TileCaption>
      </>
    );
  if (count.notices === 0) return <NoRecord item={item} rounds={rounds} values={values} />;
  return (
    <>
      <TileNumber unit='건'>
        <TileCount value={count.picked} />
      </TileNumber>
      <TileCaption>
        이 학교 {item} {groupDigits(count.notices)}건 중
      </TileCaption>
      <TileFigure>
        <ul className='flex gap-1.5'>
          <Counted name={standing?.name ?? '내 사업장'} won={count.mine} mine />
          {count.models.map(({ modelId, name, won }) => (
            <Counted key={modelId} name={name} won={won} />
          ))}
        </ul>
      </TileFigure>
    </>
  );
}

function Counted({
  name,
  won,
  mine = false
}: {
  readonly name: string;
  readonly won: number;
  readonly mine?: boolean;
}) {
  return (
    <li
      data-tile-tone={mine ? 'sky' : undefined}
      className={cn(
        'flex min-w-0 flex-col items-center rounded-control px-1 py-2.5 text-tile-ink',
        // 사업장 이름은 방식 이름보다 길다. 이름이 다 들어가는 폭을 먼저 갖고 절반을 넘으면 줄인다.
        mine ? 'max-w-1/2 flex-auto shrink-0 bg-tile-ground' : 'flex-1 basis-10 bg-tile-track'
      )}
    >
      <b className='text-title leading-tight font-bold tabular-nums'>
        {groupDigits(won)}
        <span className='sr-only'>건</span>
      </b>
      <span className='max-w-full truncate text-table font-semibold'>{name}</span>
    </li>
  );
}

function NoRecord({
  item,
  rounds,
  values
}: {
  readonly item: string;
  readonly rounds: readonly Round[];
  readonly values: EatbidValues;
}) {
  const recent = rounds
    .flatMap((round) => {
      const { national } = values.of(round.auctionId);
      return national === null || round.win === null ? [] : [{ round, national, win: round.win }];
    })
    .slice(-RECENT)
    .toReversed();
  return (
    <>
      <TileNumber size='name'>기록 없음</TileNumber>
      <TileCaption>
        {item === '공고' ? '이 학교에' : `이 학교 ${item}에`} 넣은 공고가 없어요
      </TileCaption>
      {recent.length === 0 ? null : (
        <TileFigure>
          <TileList>
            <li className='grid grid-cols-3 text-table text-tile-sub'>
              <span>개찰일</span>
              <span>전국 값</span>
              <span>실제 낙찰</span>
            </li>
            {recent.map(({ round, national, win }) => (
              <li key={round.auctionId} className='grid grid-cols-3 text-label tabular-nums'>
                <span>{round.monthDay}</span>
                <b>{national.at.toFixed(3)}</b>
                <b>{win.rate.at.toFixed(3)}</b>
              </li>
            ))}
          </TileList>
        </TileFigure>
      )}
    </>
  );
}
