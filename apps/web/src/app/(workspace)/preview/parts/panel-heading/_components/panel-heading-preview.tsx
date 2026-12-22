/**
 * @module 책임: 판 머리 미리보기 한 장 — 제목만·보조 글·`전체 ›`·조작 자리를 둔 판 머리를 상태(보조 글 읽는 중·빈 칸·실패)와 긴 글에 맞춰
 * 나란히 그린다(#1177).
 */
'use client';

import { Card } from '@/shared/ui/card';
import { PanelHeading } from '@/shared/ui/panel-heading';
import { Skeleton } from '@/shared/ui/skeleton';

import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';
import type { PreviewState } from '@/app/(workspace)/preview/parts/_utils/preview-search';

function noteOf(state: PreviewState, ready: string) {
  if (state === 'loading') return <Skeleton className='inline-block h-4 w-16 align-middle' />;
  if (state === 'failed') return undefined;
  return state === 'empty' ? '0건' : ready;
}

export function PanelHeadingPreview() {
  const { state, long, businesses } = usePreviewSearch();
  const first = businesses[0]?.name ?? '';
  const scope = businesses.length > 1 ? `${first} 외 ${businesses.length - 1}곳` : first;
  return (
    <PreviewFrame part={PREVIEW_PARTS[2]}>
      <div className='grid gap-4 xl:grid-cols-3'>
        <Card variant='kit' className='p-7'>
          <PanelHeading title='이번 달 내 개찰' more={{ href: '/results' }} />
        </Card>
        <Card variant='kit' className='p-7'>
          <PanelHeading
            title='마감 임박 넣을 공고'
            note={noteOf(state, '이번 주 3건')}
            more={{ href: '/work' }}
          />
        </Card>
        <Card variant='kit' className='p-7'>
          <PanelHeading
            title={long ? 'eatbid 값이었다면 낙찰된 공고' : '월별 결과'}
            note={noteOf(state, long ? `${scope} · 2026년 11월 1일부터 11월 30일까지` : scope)}
            more={{ href: '/results' }}
          />
        </Card>
      </div>
    </PreviewFrame>
  );
}
