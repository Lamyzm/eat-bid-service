/**
 * @module 책임: 결과 `내 공고` 한 줄(공고 × 사업장) — 개찰 시각·줄 앞 모양과 학교(같은 공고 둘째 줄은 꺾은 선만)·들어옴 표지·
 * 사업장·내 값·결과 말과 그 차이·낙찰 값·낙찰 업체·그때 보인 eatbid 값 — 을 그린다.
 */
import Link from 'next/link';

import { ArrivedMark } from '@/capabilities/live-intake';
import { RowMark } from '@/entities/row-mark/components/row-mark';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import { buildAuctionRoute } from '@/routing/auction';
import { buildSchoolRoute } from '@/routing/school';

import type { LedgerListRow } from '../utils/present-ledger-groups';
import type { LedgerResultTone } from '../utils/present-ledger-row';
import { shortFirmName } from '@/app/(workspace)/results/_utils/present-results-businesses';

import { ThenValue } from './then-value';

const RESULT_TONE: Readonly<Record<LedgerResultTone, string>> = {
  won: 'font-bold text-ink-1',
  plain: 'font-semibold text-ink-1',
  under: 'font-semibold text-danger',
  quiet: 'font-medium text-ink-3'
};

function School({ row }: { readonly row: LedgerListRow }) {
  const href = buildSchoolRoute({ organizationId: row.organizationId, firm: row.businessId });
  // 같은 공고의 둘째 사업장 줄은 꺾은 선만 두고 학교 이름은 되풀이하지 않는다(core9, 넣을 공고와 같은 기준). 선은 글자 `└` 대신 테두리로
  // 그려 한글 글꼴에서 `ㄴ`으로 읽히지 않게 하고(#925), 학교 이름은 낭독기에만 남긴다.
  if (row.continued)
    return (
      <span className='flex min-w-0 items-center'>
        <span aria-hidden='true' className='mb-1.5 ml-1 h-2 w-2 shrink-0 border-b border-l border-ink-3' />
        <span className='sr-only'>{row.school}</span>
      </span>
    );
  return (
    <Link href={href} className='min-w-0 truncate font-semibold text-ink-1 hover:underline'>
      {row.school}
    </Link>
  );
}

export function LedgerRow({
  row,
  asOf,
  arrivedAt,
  showBusiness
}: {
  readonly row: LedgerListRow;
  readonly asOf: string | null;
  readonly arrivedAt: string | null;
  /** 사업장이 하나뿐인 계정은 사업장 칸을 두지 않는다 — 모든 줄이 같은 이름이라 읽을 것이 없다. */
  readonly showBusiness: boolean;
}) {
  return (
    <div
      role='row'
      data-slot='ledger-row'
      className={cn(
        'ledger-cols h-full rounded-row border-b border-line px-(--spacing-cell-first) text-table font-medium text-ink-1 hover:bg-press',
        !showBusiness && 'ledger-cols-one'
      )}
    >
      <div role='cell' className='ledger-cell-time font-normal text-ink-3 tabular-nums'>
        {row.continued ? (
          <span className='sr-only'>{row.time}</span>
        ) : (
          <Link href={buildAuctionRoute({ auctionId: row.auctionId })} className='hover:text-ink-1'>
            {row.time}
            <span className='sr-only'> 개찰 {row.school} 공고 상세</span>
          </Link>
        )}
      </div>
      <div role='cell' className='ledger-cell-school flex min-w-0 items-center gap-2'>
        {/* 줄 앞 모양은 사업장 이름 앞에 선다(core9 `△ 사업장 1`). 사업장 칸이 없는 계정과 두 줄 꼴(좁은 폭)만 학교 앞에 둔다. */}
        <span className={cn('inline-flex shrink-0', showBusiness && 'ledger-mark-narrow')}>
          <RowMark kind={row.mark} />
        </span>
        <School row={row} />
        <span className='shrink-0'>
          <ArrivedMark arrivedAt={arrivedAt} asOf={asOf} />
        </span>
      </div>
      {showBusiness ? (
        <div
          role='cell'
          title={row.business}
          className='ledger-cell-business flex min-w-0 items-center gap-2 font-semibold'
        >
          <span className='ledger-mark-wide inline-flex shrink-0'>
            <RowMark kind={row.mark} />
          </span>
          <span className='min-w-0 truncate'>
            <span aria-hidden='true'>{shortFirmName(row.business)}</span>
            <span className='sr-only'>{row.business}</span>
          </span>
        </div>
      ) : null}
      <div role='cell' className='ledger-cell-mine text-right tabular-nums'>
        {row.mine}
      </div>
      <div role='cell' className='ledger-cell-result flex min-w-0 items-baseline gap-2'>
        <span className={cn('shrink-0', RESULT_TONE[row.result.tone])}>{row.result.text}</span>
        {row.result.sub === null ? null : (
          <span className='ledger-result-sub truncate font-normal text-ink-3 tabular-nums'>
            {row.result.sub}
          </span>
        )}
      </div>
      {/* 같은 공고의 둘째 줄도 낙찰 값·낙찰 업체를 흐리게 다시 둔다. 비워 두면 결과와 그때 값 사이가 한 줄 안에서 크게 빈다. */}
      <div
        role='cell'
        className={cn('ledger-cell-winning text-right tabular-nums', row.continued && 'font-normal text-ink-3')}
      >
        {row.winning}
      </div>
      <div
        role='cell'
        className={cn('ledger-cell-winner flex min-w-0 items-center gap-1.5', row.continued && 'text-ink-3')}
      >
        {row.winner === null ? null : (
          <>
            <span
              title={row.winner.name}
              className={cn('truncate', row.continued ? 'font-normal' : 'font-semibold')}
            >
              <span aria-hidden='true'>{shortFirmName(row.winner.name)}</span>
              <span className='sr-only'>{row.winner.name}</span>
            </span>
            {row.winner.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
            <span className='shrink-0 font-normal text-ink-3'>· {row.winner.bidders}</span>
          </>
        )}
      </div>
      <div role='cell' className='ledger-cell-then min-w-0'>
        <ThenValue view={row.thenValue} />
      </div>
    </div>
  );
}
