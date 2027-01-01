/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 기본 모습을 그린다. 넣은 기록이 있으면 사업장과 `eatbid 추천`의 낙찰 수, 없으면 최근 공고의 전국 값과 실제 낙찰이다. */
import { customerStateCopy } from '@eatbid/state-words';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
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
  registered,
  yearBasis
}: {
  /** 품목을 모르면 null이다. */
  readonly item: string | null;
  readonly rounds: readonly Round[];
  readonly values: EatbidValues;
  readonly standing: OwnBusiness | null;
  /** 등록한 사업장이 없으면 넣은 공고를 말할 수 없다. */
  readonly registered: boolean;
  /** 이 시각과 해가 다른 날짜에만 해를 붙인다. */
  readonly yearBasis: string | undefined;
}) {
  const count = countReplay(rounds, values, standing);
  if (!registered)
    return (
      <>
        <TileNumber size='name'>기록 없음</TileNumber>
        <TileCaption>{customerStateCopy('block.no-business').title}</TileCaption>
      </>
    );
  if (count.notices === 0)
    return <NoRecord item={item} rounds={rounds} values={values} yearBasis={yearBasis} />;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(count.picked)}</TileNumber>
      <TileCaption>
        eatbid 값이 있는 {item === null ? null : <span className='max-sm:hidden'>{item} </span>}
        공고 {groupDigits(count.notices)}건 중
      </TileCaption>
      <TileFigure>
        <WonRounds rounds={count.pickedRounds} yearBasis={yearBasis} />
        <ul
          data-slot='replay-counts'
          className='flex flex-none gap-1.5 max-sm:flex-wrap max-sm:gap-1'
        >
          <Counted name={standing?.name ?? '내 사업장'} won={count.mine} mine />
          <Counted name={RECOMMENDED_NAME} won={count.picked} />
        </ul>
      </TileFigure>
    </>
  );
}

/** 자리가 남는 큰 칸에서만 선다(`replay-face.css`). */
function WonRounds({
  rounds,
  yearBasis
}: {
  readonly rounds: ReplayCount['pickedRounds'];
  readonly yearBasis: string | undefined;
}) {
  if (rounds.length === 0) return null;
  return (
    <div data-slot='replay-won'>
      <TileList>
        <ValueHead value={RECOMMENDED_NAME} />
        {rounds.map(({ round, rate, own }) => (
          <li
            key={round.auctionId}
            className='grid grid-cols-3 border-t border-tile-line py-1 text-control tabular-nums'
          >
            <span>{recentDay(round, yearBasis)}</span>
            <b>
              <span className='sr-only'>{RECOMMENDED_NAME} </span>
              {rateDigits(rate)}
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
function ValueHead({ value }: { readonly value: string }) {
  return (
    <li aria-hidden className='grid grid-cols-3 pb-1 text-table text-tile-sub'>
      <span>개찰일</span>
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
  readonly name: string;
  readonly won: number;
  readonly mine?: boolean;
}) {
  return (
    <li
      data-slot='replay-counted'
      data-tile-tone={mine ? 'sky' : undefined}
      className={cn(
        'flex min-w-0 items-center rounded-control px-1 text-tile-ink max-sm:basis-full max-sm:flex-row-reverse max-sm:justify-between max-sm:gap-0.5 max-sm:px-2 max-sm:py-0.5',
        // 사업장 이름이 길다. 좁으면 이쪽만 줄이고 추천의 이름은 늘 다 보인다. 폭은 이름의 길이를 따르지 않아, 사업장을 바꿔도 둘의 경계가 그대로다.
        mine ? 'flex-1 basis-24 bg-tile-ground' : 'min-w-max flex-1 basis-10 bg-tile-track'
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
  values,
  yearBasis
}: {
  readonly item: string | null;
  readonly rounds: readonly Round[];
  readonly values: EatbidValues;
  readonly yearBasis: string | undefined;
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
            <ValueHead value='전국 값' />
            {recent.map(({ round, national, win }) => (
              <li key={round.auctionId} className='grid grid-cols-3 text-label tabular-nums'>
                <span>{recentDay(round, yearBasis)}</span>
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
