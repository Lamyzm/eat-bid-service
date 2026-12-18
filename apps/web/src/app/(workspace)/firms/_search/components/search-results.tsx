/**
 * @module 책임: 업체 찾기 결과 덩이 — 답 상자, 조건 칩, 조건을 건 결과 표 — 의 조건 상태를 쥐고 셋이 같은 줄을 보게 한다(시안 core9
 * firm-search). 조건은 이 쪽 줄 안에서만 걸고 주소에 두지 않는다 — 검색어를 바꾸면 새 결과라 조건이 남을 까닭이 없다.
 */
'use client';

import { useState } from 'react';

import { filterRows, narrowed, NO_CONDITIONS } from '../utils/filter-firm-results';
import type { FirmResultsView } from '../utils/present-firm-results';
import { FirmConditions } from './firm-conditions';
import { FirmResultsTable } from './firm-results-table';
import { SearchAnswer } from './search-answer';

export function SearchResults({
  q,
  results
}: {
  readonly q: string;
  readonly results: FirmResultsView;
}) {
  const [conditions, setConditions] = useState(NO_CONDITIONS);
  const rows = filterRows(results.rows, conditions);
  const isNarrowed = narrowed(conditions);
  return (
    <>
      <SearchAnswer q={q} count={isNarrowed ? rows.length : results.totalCount} />
      <div className='flex flex-wrap items-center gap-2'>
        <FirmConditions results={results} conditions={conditions} onChange={setConditions} />
      </div>
      <FirmResultsTable
        rows={rows}
        sameNameCount={isNarrowed ? null : results.sameNameCount}
        othersCount={isNarrowed ? null : results.totalCount - results.sameNameCount}
        nextHref={results.nextHref}
      />
      <p className='text-table text-ink-3 tabular-nums'>{results.basisText}</p>
    </>
  );
}
