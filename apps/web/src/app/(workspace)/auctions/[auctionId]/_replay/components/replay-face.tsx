/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 기본 모습을 그린다. 넣은 기록이 있으면 사업장과 방식마다의 낙찰 수, 없으면 최근 공고의 전국 값과 실제 낙찰이다. */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';
import { customerStateCopy } from '@eatbid/state-words';
import type { ReactNode } from 'react';

import { MergedName } from '@/entities/value-method/components/merged-name';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { SOURCE_NAME } from '@/entities/value-method/utils/selected-source';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { recentDay, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { countReplay, type ReplayCount } from '../utils/replay-count';
import './replay-face.css';

const RECENT = 8;

export function ReplayFace({
  item,
  rounds,
  values,
  standing,
  registered
}: {
  /** 품목을 모르면 null이다. */
  readonly item: string | null;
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
      <TileNumber unit='건'>{groupDigits(count.picked)}</TileNumber>
      <TileCaption>
        eatbid 값이 있는 {item === null ? null : <span className='max-sm:hidden'>{item} </span>}
        공고 {groupDigits(count.notices)}건 중
      </TileCaption>
      <TileFigure>
        <WonRounds rounds={count.pickedRounds} sole={count.sole} last={rounds.at(-1)} />
        <ul className='flex flex-none gap-1.5 max-sm:flex-wrap max-sm:gap-1'>
          <Counted name={standing?.name ?? '내 사업장'} won={count.mine} mine />
          {count.methods.map(({ key, name, sole, won }) => (
            <Counted key={key} name={<MergedName name={name} sole={sole} />} won={won} />
          ))}
        </ul>
      </TileFigure>
    </>
  );
}

/** 자리가 남는 큰 칸에서만 선다(`replay-face.css`). */
function WonRounds({
  rounds,
  sole,
  last
}: {
  readonly rounds: ReplayCount['pickedRounds'];
  readonly sole: SelectableValueMethod | null;
  readonly last: Round | undefined;
}) {
  if (rounds.length === 0) return null;
  return (
    <div data-slot='replay-won'>
      <TileList>
        <ValueHead day='최근 개찰' value={<MergedName name={RECOMMENDED_NAME} sole={sole} />} />
        {rounds.map(({ round, rate, same, own }) => (
          <li
            key={round.auctionId}
            className='grid grid-cols-3 border-t border-tile-line py-1 text-control tabular-nums'
          >
            <span>{recentDay(round, last)}</span>
            <b>
              <span className='sr-only'>{RECOMMENDED_NAME} </span>
              {rateDigits(rate)}
              {sole !== null || same === null ? null : (
                <small className='text-table font-medium'> {SOURCE_NAME[same]}</small>
              )}
            </b>
            <span>
              <span className='sr-only'>실제 낙찰 </span>
              {round.win === null ? '–' : rateDigits(round.win.rate)}
              {own ? (
                <b data-tile-tone='sky' className='ml-1 text-table text-tile-ink'>
                  내 낙찰
                </b>
              ) : null}
            </span>
          </li>
        ))}
      </TileList>
    </div>
  );
}

/** 줄마다 `sr-only`로 이름을 붙이므로 머리는 눈으로만 읽는다. */
function ValueHead({ day, value }: { readonly day: string; readonly value: ReactNode }) {
  return (
    <li aria-hidden className='grid grid-cols-3 pb-1 text-table text-tile-sub'>
      <span>{day}</span>
      <span>{value}</span>
      <span>실제 낙찰</span>
    </li>
  );
}

function Counted({
  name,
  won,
  mine = false
}: {
  readonly name: ReactNode;
  readonly won: number;
  readonly mine?: boolean;
}) {
  return (
    <li
      data-tile-tone={mine ? 'sky' : undefined}
      className={cn(
        'flex min-w-0 flex-col items-center rounded-control px-1 py-2.5 text-tile-ink max-sm:flex-row max-sm:justify-center max-sm:gap-0.5 max-sm:px-0 max-sm:py-0.5',
        // 사업장 이름은 방식 이름보다 길다. 좁으면 이쪽만 줄이고 방식 이름은 늘 다 보인다.
        mine
          ? 'flex-auto bg-tile-ground max-sm:basis-full max-sm:flex-row-reverse max-sm:justify-between max-sm:px-2'
          : 'min-w-max flex-1 basis-10 bg-tile-track max-sm:basis-0'
      )}
    >
      <b className='text-title max-sm:text-control leading-tight font-bold tabular-nums'>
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
  readonly item: string | null;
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
        {item === null ? '이 학교에' : `이 학교 ${item}에`} 넣은 공고가 없어요
      </TileCaption>
      {recent.length === 0 ? null : (
        <TileFigure>
          <TileList>
            <ValueHead day='개찰일' value='전국 값' />
            {recent.map(({ round, national, win }) => (
              <li key={round.auctionId} className='grid grid-cols-3 text-label tabular-nums'>
                <span>{round.monthDay}</span>
                <b>
                  <span className='sr-only'>전국 값 </span>
                  {rateDigits(national)}
                </b>
                <b>
                  <span className='sr-only'>실제 낙찰 </span>
                  {rateDigits(win.rate)}
                </b>
              </li>
            ))}
          </TileList>
        </TileFigure>
      )}
    </>
  );
}
