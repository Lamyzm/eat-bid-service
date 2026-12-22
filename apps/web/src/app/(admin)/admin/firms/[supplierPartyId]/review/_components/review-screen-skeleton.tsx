/**
 * @module 책임: 운영 업체 성적 화면을 처음 여는 동안 실제 화면과 같은 자리를 같은 순서로 잡는다 — 제목 줄 오른쪽의 업체 둘러보기 막대, 제목 아래의
 * 업체 머리 줄, 왼쪽의 다시 계산한 성적 칸과 오른쪽의 업체 판(머리·두 줄·하한 줄·달별 그림). 판 배치 규칙(`review-screen.css`)도 같이 써서
 * 넓은 폭에서 칸이 자리를 옮기지 않게 한다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { ReviewFrame } from './review-frame';
import './review-screen.css';

/** 업체 검색 칸과 최근 본 업체 칩 둘이 설 자리다. 실제 막대와 같은 높이·폭·줄바꿈을 써서 불러온 뒤 머리 줄이 밀리지 않게 한다. */
function ToolsSkeleton() {
  return (
    <div
      aria-hidden
      className='flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto sm:justify-end'
    >
      <span className='size-4 shrink-0' />
      <Skeleton className='h-10 w-full min-w-0 rounded-control sm:w-64 sm:shrink-0' />
      <Skeleton className='h-4 w-6' />
      <Skeleton className='h-10 w-24 rounded-control' />
      <Skeleton className='h-10 w-24 rounded-control' />
    </div>
  );
}

/** 업체 이름·사업자번호·업체 홈 링크와 오른쪽 보여 주기 단추가 설 자리다. */
function HeadLineSkeleton() {
  return (
    <div aria-hidden className='flex items-center gap-3'>
      <Skeleton className='h-6 w-32' />
      <Skeleton className='h-6 w-28' />
      <Skeleton className='h-6 w-16' />
      <Skeleton className='ms-auto h-10 w-24 rounded-control' />
    </div>
  );
}

export function ReviewScreenSkeleton() {
  return (
    <ReviewFrame tools={<ToolsSkeleton />} line={<HeadLineSkeleton />}>
      <div className='review-body'>
        <div className='review-board' data-board='firm' data-solo={false}>
          <div aria-hidden className='grid gap-5 rounded-panel bg-card px-7 py-6'>
            <Skeleton className='h-7 w-44' />
            <Skeleton className='h-10 w-72' />
            <Skeleton className='h-12 w-full' />
            <Skeleton className='h-12 w-full' />
            <Skeleton className='h-12 w-full' />
          </div>
          <div aria-hidden className='grid gap-5 rounded-panel bg-card px-7 py-6'>
            <div className='flex items-center justify-between'>
              <Skeleton className='h-8 w-56' />
              <Skeleton className='h-8 w-36 rounded-full' />
            </div>
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-12 w-full' />
            <Skeleton className='h-12 w-full' />
            <Skeleton className='h-8 w-full' />
            <Skeleton className='mt-4 h-40 w-full' />
          </div>
        </div>
      </div>
    </ReviewFrame>
  );
}
