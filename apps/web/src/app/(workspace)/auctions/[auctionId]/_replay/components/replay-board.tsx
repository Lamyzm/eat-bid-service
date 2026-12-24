/** @module 책임: 넣은 기록이 있는 사업장의 펼친 칸이다. 왼쪽은 낙찰했을 건수와 방식마다의 요약, 오른쪽은 공고마다의 값과 등수다. */
import { groupDigits } from '@/shared/lib/number-format';
import { withJosa } from '@/shared/lib/josa';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { TileCount } from '@/app/(workspace)/auctions/[auctionId]/_components/tile-count';
import { yearMonthText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import type { ReplaySheet } from '../utils/replay-rows';
import { ReplaySummary } from './replay-summary';
import { ReplayTable } from './replay-table';

export function ReplayBoard({
  item,
  name,
  since,
  picked,
  sheet
}: {
  /** 품목을 모르면 null이다. */
  readonly item: string | null;
  readonly name: string;
  readonly since: string | null;
  readonly picked: number;
  readonly sheet: ReplaySheet;
}) {
  const from = since === null ? '' : `${yearMonthText(since)}부터 `;
  const subject = item === null ? '공고' : `${item} 공고`;
  return (
    <TileFull>
      <TileSide>
        <TileNumber size='hero' unit='건'>
          <TileCount value={picked} />
        </TileNumber>
        <p className='text-label text-tile-sub'>
          {from}
          {withJosa(name, '이/가')} 넣은 {subject} 가운데 eatbid 값이 있는{' '}
          {groupDigits(sheet.rows.length)}건
        </p>
        <ReplaySummary lines={sheet.lines} />
        <p className='text-label text-tile-sub'>
          다른 업체가 넣은 값은 그대로 두고 {name} 값만 바꿔 등수를 다시 매겼어요. 낙찰값과 차이는
          하한 이상으로 넣은 공고만 모은 가운데 값이에요.
        </p>
      </TileSide>
      <TileSheet title='공고마다 넣은 값과 등수' description='색칠한 칸이 낙찰 자리예요'>
        <ReplayTable sheet={sheet} />
      </TileSheet>
    </TileFull>
  );
}
