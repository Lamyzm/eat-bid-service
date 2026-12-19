/**
 * @module 책임: 공고 지도 머리 오른쪽 `마지막 수집 N분 전`(개찰 결과 갈래)을 그린다. 표지는 30초마다 읽고 판정은 서버 몫이다(ADR 0121 결정 5).
 */
'use client';

import { IntakeLaneText, presentIntakeLane, useIntakeStatus } from '@/capabilities/live-intake';

export function MapLive() {
  const read = useIntakeStatus();
  // 읽는 중에도 자리를 비우지 않는다 — 글이 나중에 끼면 머리 줄이 흔들린다.
  if (read.kind === 'pending')
    return <span className='text-label text-ink-3'>마지막 수집 확인 중…</span>;
  const status = read.kind === 'ready' ? read.status : null;
  return (
    <IntakeLaneText
      lane={presentIntakeLane(status?.results ?? null, status?.asOf ?? null, {
        showCollecting: false
      })}
    />
  );
}
