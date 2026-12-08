/**
 * @module 책임: 결과 화면의 상태(결과·사업장 없음·원본 업체에 이어진 사업장 없음·조회 실패)를 하나씩 그린다. 상태마다 사용자가 할 일이
 * 달라서 같은 빈 화면으로 합치지 않는다. 결과는 위에서부터 성적 띠, 기간 막대, 사업장 칸, 공고 표 순서다.
 */
import Link from 'next/link';

import { EmptyState } from '@/shared/ui/empty-state';

import { ResultTable } from '../_notices/components/result-table';
import { DayStrip, PeriodBar } from '../_period/components/period-bar';
import { ScoreBand } from '../_score/components/score-band';
import { SummaryPanel } from '../_summary/components/summary-panel';
import type { ResultBoard, ResultView } from '../load-result-page';
import { ResultFrame } from './result-frame';

const linkClass = 'text-body font-bold text-brand-strong hover:underline';

function emptyText(board: ResultBoard): string {
  if (board.summary.filtered) return '고른 상태의 공고가 없어요.';
  return board.period.unit === 'day' ? '이날 개찰한 공고가 없어요.' : '이달 개찰한 공고가 없어요.';
}

function Board({ board }: { readonly board: ResultBoard }) {
  return (
    <>
      <ScoreBand view={board.score} />
      <section aria-label='기간별 공고' className='grid gap-3'>
        <PeriodBar period={board.period} />
        <DayStrip period={board.period} />
        <SummaryPanel view={board.summary} scopeText={board.period.scopeText} />
        <ResultTable lines={board.notices} names={board.names} emptyText={emptyText(board)} />
      </section>
    </>
  );
}

export function ResultScreen({ view }: { readonly view: ResultView }) {
  if (view.kind === 'ready')
    return (
      <ResultFrame aside={view.todayText}>
        <Board board={view} />
      </ResultFrame>
    );
  if (view.kind === 'no-business')
    return (
      <ResultFrame>
        <EmptyState
          title='등록한 사업장이 없어요.'
          action={
            <Link href='/setup' className={linkClass}>
              사업장 등록하기
            </Link>
          }
        />
      </ResultFrame>
    );
  if (view.kind === 'unlinked')
    return (
      <ResultFrame>
        <EmptyState title='등록한 사업장의 eaT 투찰 기록을 아직 찾지 못했어요.' />
      </ResultFrame>
    );
  return (
    <ResultFrame>
      <EmptyState title='결과를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.' />
    </ResultFrame>
  );
}
