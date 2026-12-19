/**
 * @module 책임: 공고 지도 화면과 그 뼈대·오류가 함께 쓰는 틀 — 작업면 꼴 틀, 머리(제목 `공고 지도`·마지막 수집 자리) — 을 소유한다. 셋이 같은 틀을
 * 써야 불러오는 동안과 다 불러온 뒤의 칸이 같은 자리에 선다.
 */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { MapLive } from './map-live';
import './notice-map.css';

export function NoticeMapFrame({
  live = false,
  children
}: {
  /** 머리 오른쪽에 마지막 수집 글을 둔다. 실패·권한 없음 화면은 비운다. */
  readonly live?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='panels' labelledBy='map-title' slot='map-screen' className='gap-4'>
      <PageHeader id='map-title' title='공고 지도' aside={live ? <MapLive /> : null} />
      {children}
    </PageFrame>
  );
}
