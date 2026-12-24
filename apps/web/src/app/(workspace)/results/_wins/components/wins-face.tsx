/** @module 책임: `그달 낙찰` 칸의 접은 모습 — 낙찰 건수, 넣은 공고 수, 사업장마다의 낙찰, 결과 막대 — 을 그린다. */
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import type { BusinessWins, WinsView } from '../utils/present-wins';
import { ResultStack } from './result-stack';

export function WinsFace({
  view,
  since
}: {
  readonly view: WinsView;
  /** 전체 기간일 때 언제부터 센 숫자인지다. */
  readonly since: string | null;
}) {
  if (view.kind === 'empty') return <EmptyFace>이 기간에 넣은 공고가 없어요</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(view.won)}</TileNumber>
      <TileCaption>
        {since === null ? null : `${since} `}넣은 공고 {formatCount(view.entered)} 중
      </TileCaption>
      <TileFigure>
        {view.businesses.length > 1 ? <BusinessList businesses={view.businesses} /> : null}
        <ResultStack parts={view.parts} />
      </TileFigure>
    </>
  );
}

/** 이보다 많으면 칸에 다 서지 못할 때가 많다. 몇 곳 가운데 앞쪽인지 목록 머리가 말해, 보인 한두 곳이 칸의 숫자를 다 설명하는 것으로 읽히지 않게 한다. */
const LISTED_WHOLE = 3;

/** 결과 막대 위에 남는 높이만큼만 보이고, 두 곳도 못 서면 통째로 뺀다(`wins.css`). 못 보인 사업장은 펼친 표에 모두 있다. */
function BusinessList({ businesses }: { readonly businesses: readonly BusinessWins[] }) {
  return (
    <div data-slot='business-list' className='mb-2 text-label'>
      <TileList>
        {businesses.length > LISTED_WHOLE ? (
          <li data-slot='business-list-head' className='py-0.75 text-table text-tile-sub'>
            사업장 {groupDigits(businesses.length)}곳, 낙찰 많은 순
          </li>
        ) : null}
        {businesses.map(({ businessId, name, figures }) => (
          <li key={businessId} className='flex items-baseline gap-2 py-0.75'>
            <span className='min-w-0 flex-1 truncate font-semibold'>{name}</span>
            <span data-slot='business-entered' className='text-table text-tile-sub tabular-nums'>
              {formatCount(figures.entered)} 중
            </span>
            <b className='min-w-10 text-right tabular-nums'>{formatCount(figures.won)}</b>
          </li>
        ))}
      </TileList>
    </div>
  );
}
