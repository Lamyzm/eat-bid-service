/**
 * @module 책임: 수집 모드마다 한 줄로 마지막 1건 이상 발행·그 뒤 0건 발행 run·마지막 실행·마지막 발행 건수·최근 실패·종료 기록 없는 실행을
 * 표 머리와 함께 늘어놓는다(#576). 칸마다 무엇을 쓰는지는 `source-cells.tsx`가 맡는다.
 */
import type { CollectionSourceSummary } from '@/api/operator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import {
  EmptyRunsCell,
  FailureCell,
  LastTickCell,
  ModeCell,
  ProductiveCell,
  PublishedCell,
  UnfinishedCell,
  UnnamedCell
} from './source-cells';

const HEAD = 'px-2.5 text-label font-medium text-ink-3 whitespace-normal break-keep';
const CELL = 'px-2.5 py-2 align-top';

export function SourceBoard({
  sources,
  observedAt
}: {
  readonly sources: readonly CollectionSourceSummary[];
  readonly observedAt: string;
}) {
  return (
    <Table aria-labelledby='collection-sources-title'>
      <TableHeader>
        <TableRow className='border-line'>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            모드
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            마지막 1건 이상 발행
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            그 뒤 0건 발행
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            마지막 실행
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            마지막 발행 건수
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            최근 7일 실패
          </TableHead>
          <TableHead
            scope='colgroup'
            colSpan={2}
            className={`${HEAD} border-l border-line text-center`}
          >
            종료 기록 없음
          </TableHead>
        </TableRow>
        <TableRow className='border-line'>
          <TableHead scope='col' className={`${HEAD} border-l border-line`}>
            예약 실행
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            이름 없는 실행
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sources.map((source) => (
          <TableRow key={source.collectionSourceId} className='border-line'>
            <TableCell className={CELL}>
              <ModeCell source={source} />
            </TableCell>
            <TableCell className={CELL}>
              <ProductiveCell source={source} observedAt={observedAt} />
            </TableCell>
            <TableCell className={CELL}>
              <EmptyRunsCell source={source} />
            </TableCell>
            <TableCell className={CELL}>
              <LastTickCell source={source} observedAt={observedAt} />
            </TableCell>
            <TableCell className={CELL}>
              <PublishedCell source={source} />
            </TableCell>
            <TableCell className={CELL}>
              <FailureCell source={source} observedAt={observedAt} />
            </TableCell>
            <TableCell className={`${CELL} border-l border-line`}>
              <UnfinishedCell source={source} observedAt={observedAt} />
            </TableCell>
            <TableCell className={CELL}>
              <UnnamedCell source={source} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
