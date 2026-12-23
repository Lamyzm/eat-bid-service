/** @module 책임: 최근 공고의 자료 판 — 학교 이름 찾기, 지역 고르기, 새 공고가 맨 위에 붙는 목록 — 을 그리고 찾는 글과 고른 지역을 든다. */
'use client';

import { useState } from 'react';

import type { NoticeItemFilter, RecentNoticesRead } from '@/api/intake';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';
import { Input } from '@/shared/ui/input';

import { CollectedLine } from '@/app/(workspace)/home/_components/collected-line';
import { FeedList } from '@/app/(workspace)/home/_components/feed-list';
import { FeedRowsSkeleton } from '@/app/(workspace)/home/_components/feed-row';
import { SheetLink } from '@/app/(workspace)/home/_components/sheet-link';
import { SidoSelect, type SidoOption } from '@/app/(workspace)/home/_components/sido-select';
import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useRecentNotices } from '../hooks/use-recent-notices';
import {
  noticeKey,
  noticesTitle,
  sidoOptions,
  workRouteOf,
  type NoticeWire
} from '../utils/present-notices';
import { NoticeRow } from './notice-row';

/** 서버가 받는 찾기 글의 길이다(`listTodayIntake`의 `q`). */
const MAX_QUERY = 64;

export function NoticesSheet({ item }: { readonly item: NoticeItemFilter }) {
  const [sido, setSido] = useState<SidoOption | null>(null);
  const [q, setQ] = useState('');
  const state = useRecentNotices({ sido: sido?.id ?? null, item, q });
  // 지역의 선택지는 거름과 상관없이 오늘 전체다. 거른 목록을 못 읽어도 다른 지역으로 갈 수 있게 기본 칸이 읽은 목록에서 가져온다.
  const today = useRecentNotices();
  return (
    <TileSheet
      title={
        <FlowText roll='digits'>
          {state.kind === 'ready' ? noticesTitle(state.value) : '최근 공고'}
        </FlowText>
      }
      description={
        <>
          <CollectedLine lane='notices' />
          <div className='mt-2 flex items-center gap-2'>
            <Input
              type='search'
              aria-label='학교 이름'
              placeholder='학교 이름'
              maxLength={MAX_QUERY}
              value={q}
              onChange={(event) => setQ(event.target.value)}
              onKeyDown={(event) => {
                // 찾는 글이 있으면 첫 Esc는 글만 지운다. 칸까지 닫히면 고른 품목과 지역이 함께 사라진다.
                if (event.key !== 'Escape' || q === '' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                setQ('');
              }}
              className='h-10 flex-1 text-label max-lg:text-body'
            />
            <SidoSelect
              options={today.kind === 'ready' ? sidoOptions(today.value) : []}
              value={sido}
              onChange={setSido}
            />
          </div>
        </>
      }
    >
      <NoticeList state={state} />
    </TileSheet>
  );
}

function NoticeList({ state }: { readonly state: ReadState<RecentNoticesRead> }) {
  switch (state.kind) {
    case 'pending':
      return <FeedRowsSkeleton />;
    case 'failed':
      return <ReadFailure subject='최근 공고' onRetry={state.retry} />;
    case 'ready': {
      const { asked, recent, meta } = state.value;
      const today = kstDayOf(meta.asOf);
      return (
        <FeedList
          lane='notices'
          label='최근 공고'
          scope={[asked.item, asked.sido, asked.q].join('/')}
          rows={recent.rows}
          asOf={meta.asOf}
          total={recent.total}
          refreshing={state.refreshing}
          rowKey={noticeKey}
          renderRow={(notice: NoticeWire) => (
            <NoticeRow notice={notice} today={today} item={asked.item} />
          )}
          empty='조건에 맞는 공고가 없어요'
          more={<SheetLink href={workRouteOf(asked)}>넣을 공고 보기</SheetLink>}
        />
      );
    }
  }
}
