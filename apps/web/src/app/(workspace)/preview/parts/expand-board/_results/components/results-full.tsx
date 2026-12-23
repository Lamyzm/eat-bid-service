/** @module 책임: `이번 달 낙찰`의 펼친 모습 — 날짜를 고르는 달력과 그날 개찰한 공고 목록 — 을 그리고, 고른 날짜를 소유한다. */
'use client';

import { useState } from 'react';

import { formatValuePercent } from '@/shared/lib/number-format';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { ToneTag, type Tone } from '@/shared/ui/tone-tag';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { DAY_RESULTS, noticesOf, type Outcome } from '../utils/results-sample';
import { ResultCalendar } from './result-calendar';

const OUTCOME: Readonly<Record<Outcome, { readonly label: string; readonly tone: Tone }>> = {
  won: { label: '낙찰', tone: 'caution' },
  above: { label: '하한 위', tone: 'brand' },
  below: { label: '하한미달', tone: 'neutral' }
};

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'] as const;

export default function ResultsFull() {
  const [day, setDay] = useState(23);
  const result = DAY_RESULTS.find((entry) => entry.day === day);
  // 2026년 11월 1일은 일요일이다.
  const title = `11월 ${day}일 ${WEEKDAY[(day - 1) % 7]}요일`;
  const summary =
    result === undefined
      ? '이날은 개찰이 없었어요'
      : [
          result.won > 0 ? `낙찰 ${result.won}건` : null,
          result.above > 0 ? `하한 위 ${result.above}건` : null,
          result.below > 0 ? `하한미달 ${result.below}건` : null
        ]
          .filter((part) => part !== null)
          .join(', ');
  return (
    <TileFull>
      <TileSide>
        <ResultCalendar day={day} onPick={setDay} />
      </TileSide>
      <TileSheet title={title} description={summary}>
        <ul>
          {(result === undefined ? [] : noticesOf(result)).map((notice) => (
            <SheetRow
              key={notice.key}
              name={notice.school}
              value={
                <ToneTag tone={OUTCOME[notice.outcome].tone}>
                  {OUTCOME[notice.outcome].label}
                </ToneTag>
              }
              detail={
                <>
                  <span className='text-brand-strong'>
                    새봄푸드 {formatValuePercent(notice.mine)}
                  </span>
                  <span>낙찰 값 {formatValuePercent(notice.awarded)}</span>
                </>
              }
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
