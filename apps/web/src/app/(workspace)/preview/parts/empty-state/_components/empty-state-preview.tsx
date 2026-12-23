/**
 * @module 책임: 빈 상태·대기 상태 미리보기 한 장 — 결과·상세의 선 아이콘 덩이, 홈의 3D 그림 덩이(보통·작은 판), 점선 대기, 그림 있는 읽기 실패,
 * 지금 화면이 쓰는 왼쪽 정렬 덩이를 한눈에 나란히 그린다(#1177).
 */
'use client';

import { Card } from '@/shared/ui/card';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';

const PANEL = 'grid content-start gap-3 p-5';
const CAPTION = 'text-table font-semibold text-ink-3';

export function EmptyStatePreview() {
  const { long, businesses } = usePreviewSearch();
  const who = long
    ? `${businesses[0]?.name ?? ''} 외 ${Math.max(0, businesses.length - 1)}곳은`
    : '해들푸드는';
  return (
    <PreviewFrame part={PREVIEW_PARTS[4]}>
      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
        <Card variant='kit' className={PANEL}>
          <p className={CAPTION}>결과·상세 빈 상태 — 선 아이콘</p>
          <EmptyState
            art={{ kind: 'icon', icon: 'inbox' }}
            title='고른 결과에 맞는 공고가 없어요'
            description='다른 기간을 골라 보세요'
          />
        </Card>
        <Card variant='kit' className={PANEL}>
          <p className={CAPTION}>홈 빈 상태 — 3D 그림</p>
          <EmptyState
            art={{ kind: 'figure', figure: 'hot-beverage' }}
            title={`${who} 이번 달 넣은 공고가 없어요`}
            description='넣을 공고에서 이 사업장 공고를 골라 보세요'
          />
        </Card>
        <Card variant='kit' className={PANEL}>
          <p className={CAPTION}>대기 상태 — 점선</p>
          <EmptyState
            tone='waiting'
            art={{ kind: 'icon', icon: 'inbox' }}
            title='명단을 기다리는 중이에요'
            description='명단은 보통 개찰 뒤 21~24분에 나와요.'
          />
        </Card>
        <Card variant='kit' className={PANEL}>
          <p className={CAPTION}>작은 판 — 3D 그림 64</p>
          <EmptyState
            size='compact'
            art={{ kind: 'figure', figure: 'hot-beverage' }}
            title='아직 없어요'
          />
        </Card>
        <Card variant='kit' className={PANEL}>
          <p className={CAPTION}>읽기 실패 — 같은 가운데 덩이</p>
          <ReadFailure subject='개찰' onRetry={() => {}} art={{ kind: 'icon', icon: 'inbox' }} />
        </Card>
        <Card variant='kit' className={PANEL}>
          <p className={CAPTION}>지금 화면의 왼쪽 정렬 덩이(그대로)</p>
          <EmptyState title='고른 조건에 맞는 공고가 없어요' description='조건을 풀어 보세요' />
        </Card>
      </div>
    </PreviewFrame>
  );
}
