/**
 * @module 책임: 고객 한 명의 사업장마다 넣을 공고 지역과 그 출처(최근 12개월 투찰·운영자가 정함·모름)를 한 줄로 그리고, 투찰 기록이 없는
 * 사업장에 운영자가 지역을 정하는 자리를 둔다(#482, state-words §3.2 `area.unset`). 지난 투찰이 있는 사업장은 그 지역이 앞서므로 정하는
 * 단추를 두지 않는다.
 */
'use client';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { ToneTag } from '@/app/(admin)/admin/customers/_components/tone-tag';
import { useBusinessAreas, type BusinessAreaRow } from '../hooks/use-business-areas';
import { areaSummary, sourceTag, type SidoIndex } from '../utils/present-area';
import { AreaDialog } from './area-dialog';

const HEAD = 'px-3 text-label font-medium text-ink-3';

function AreaCell({ row, index }: { readonly row: BusinessAreaRow; readonly index: SidoIndex }) {
  const { head, rest } = areaSummary(row.area.eligibilityAreas, index);
  if (head.length === 0)
    return (
      <>
        <span aria-hidden>–</span>
        <span className='sr-only'>없음</span>
      </>
    );
  return (
    <div className='grid gap-1'>
      <span>{head.join(' · ')}</span>
      {rest.length === 0 ? null : (
        // 지난 투찰 지역은 수십 개일 수 있다. 접어 두되 키보드로도 펼친다(title은 마우스로만 닿는다).
        <details className='text-label'>
          <summary className='w-fit cursor-pointer text-ink-3 tabular-nums hover:text-ink-2'>
            외 {rest.length}곳
          </summary>
          <p className='mt-1 text-pretty'>{rest.join(' · ')}</p>
        </details>
      )}
    </div>
  );
}

export function BusinessAreaPanel({
  workspaceId,
  businesses
}: {
  readonly workspaceId: string;
  /** 고객 응답의 사업장 줄이다. 상호·번호와 줄 순서를 이 판이 다시 묻지 않는다. */
  readonly businesses: readonly OperatorCustomerBusiness[];
}) {
  const state = useBusinessAreas(workspaceId, businesses);
  // 사업장이 없으면 위 `사업장` 판이 이미 말한다. 같은 빈 사실을 두 번 적지 않는다.
  if (businesses.length === 0) return null;

  return (
    <section
      id='business-areas'
      aria-labelledby='business-area-title'
      aria-busy={state.kind === 'reading'}
      className='scroll-mt-20 rounded-panel bg-panel'
    >
      <h2 id='business-area-title' className='px-3.5 pt-4 pb-1.5 text-body font-bold'>
        넣을 지역
      </h2>
      {state.kind === 'failed' ? (
        <div className='px-3.5 pb-4'>
          <ReadFailure subject='넣을 지역' onRetry={state.retry} />
        </div>
      ) : (
        <Table className='text-body'>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead scope='col' className={HEAD}>
                사업장
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                출처
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                지역
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                <span className='sr-only'>정하기</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.kind === 'reading'
              ? businesses.map((business) => (
                  <TableRow key={business.registeredBusinessId} className='h-14 border-line'>
                    <TableCell colSpan={4} className='px-3'>
                      <Skeleton className='h-5 w-full max-w-96' />
                    </TableCell>
                  </TableRow>
                ))
              : state.rows.map((row) => {
                  const tag = sourceTag(row.area.source);
                  return (
                    <TableRow
                      key={row.area.registeredBusinessId}
                      className='h-14 border-line align-top'
                    >
                      <TableCell className='px-3 py-4 font-bold'>{row.name}</TableCell>
                      <TableCell className='px-3 py-3.5'>
                        <ToneTag tone={tag.tone}>{tag.text}</ToneTag>
                      </TableCell>
                      <TableCell className='max-w-96 px-3 py-4 whitespace-normal text-ink-2'>
                        <AreaCell row={row} index={state.index} />
                      </TableCell>
                      <TableCell className='px-3 py-2.5 text-right'>
                        {row.area.source === 'past-bids' ? null : (
                          <AreaDialog
                            workspaceId={workspaceId}
                            registeredBusinessId={row.area.registeredBusinessId}
                            businessName={row.name}
                            current={row.area.eligibilityAreas}
                            trigger={row.area.source === 'unset' ? '지역 정하기' : '지역 바꾸기'}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
