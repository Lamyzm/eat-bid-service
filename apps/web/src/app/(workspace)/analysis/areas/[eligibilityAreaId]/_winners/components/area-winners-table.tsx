/**
 * @module 책임: 이 지역 낙찰 업체 목록 — 업체 실명(내 사업장이면 표지)·낙찰 수·최근 낙찰일 — 을 낙찰 많은 순으로 판 폭에 맞춰 여러 칸으로
 * 흘려 그리고 처음 열두 곳 뒤를 펼친다. 칸이 둘(이름·숫자)뿐이라 표로 판 폭을 채우면 이름과 숫자 사이가 비어, 칸 폭 15rem 안팎의 두 줄
 * 목록을 판 폭만큼 나란히 둔다. 업체 상세 링크는 두지 않고, 다른 업체가 eatbid를 쓰는지는 말하지 않는다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Card } from '@/shared/ui/card';
import { ReadFailure } from '@/shared/ui/empty-state';

import { MoreRows } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_components/more-rows';
import { FOLDED_ITEM } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/folded-row';
import type { Section } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-area';
import type { WinnerRowView } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-tables';

const FIRST_ROWS = 12;

export function AreaWinnersTable({
  winners
}: {
  readonly winners: Section<{ readonly kind: 'rows'; readonly rows: readonly WinnerRowView[] }>;
}) {
  return (
    <Card variant='kit' className='gap-2 px-2 pt-5 pb-4'>
      <div className='flex items-baseline justify-between gap-3 px-3'>
        <h3 id='area-winners-title' className='text-label font-bold text-ink-1'>
          낙찰 업체
        </h3>
        {winners.kind === 'rows' ? (
          <span className='text-table text-ink-3'>{formatCount(winners.rows.length, '곳')}</span>
        ) : null}
      </div>
      {winners.kind === 'unread' ? (
        <ReadFailure subject='낙찰 업체' />
      ) : winners.rows.length === 0 ? (
        <p className='px-3 py-2 text-table text-ink-3'>조건에 맞는 낙찰 업체가 없어요</p>
      ) : (
        <MoreRows rest={Math.max(0, winners.rows.length - FIRST_ROWS)} unit='곳' noun='업체'>
          <ol
            aria-labelledby='area-winners-title'
            className='grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-x-6 px-3'
          >
            {winners.rows.map((row, index) => (
              <li
                key={row.supplierPartyId}
                className={`${index < FIRST_ROWS ? 'flex' : FOLDED_ITEM} min-h-13 min-w-0 flex-col justify-center border-t border-line py-1.5`}
              >
                <span className='flex min-w-0 items-baseline justify-between gap-3'>
                  <span className='flex min-w-0 items-center gap-1.5'>
                    <span title={row.name} className='truncate text-table font-semibold text-ink-1'>
                      {row.name}
                    </span>
                    {row.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
                  </span>
                  <span className='shrink-0 text-table font-medium text-ink-1 tabular-nums'>
                    낙찰 {formatCount(row.wonCount)}
                  </span>
                </span>
                <span className='text-table text-ink-3 tabular-nums'>최근 낙찰 {row.lastText}</span>
              </li>
            ))}
          </ol>
        </MoreRows>
      )}
    </Card>
  );
}
