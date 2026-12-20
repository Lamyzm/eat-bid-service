/**
 * @module 책임: 날짜로 묶은 목록(홈 `이번 달 내 개찰`, 결과 `넣은 공고`)의 묶음 머리 — 날짜(16/700)와 그 날의 건수 글 — 를 목록을 내리는 동안
 * 위에 따라붙게 그리고, 읽는 중에도 같은 높이를 잡는다(PDR-0035 공통, 시안 `.dstick`, #1177).
 */
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/skeleton';

interface DayHeadingProps {
  /** 날짜 글(`오늘 · 11월 23일 월`)이다. 날짜 꼴은 부르는 화면이 정한다. */
  readonly title: string;
  /** 그 날의 건수 글(`내 공고 54건 · 개찰 완료 14`)이다. */
  readonly meta?: string;
  readonly as?: 'h3' | 'h4';
  readonly id?: string;
  /**
   * 따라붙는 기준이다. `container`는 목록 판이 제 안에서 스크롤할 때(홈 타임라인), `page`는 화면 전체가 스크롤할 때 위 머리 아래에 붙는다.
   */
  readonly stick?: 'container' | 'page';
  readonly className?: string;
}

const STICK = {
  container: 'top-0',
  page: 'top-(--workspace-header-height,0px)'
} as const;

// 안쪽 12/6·아래 선 1px·판 색 바탕(아래 줄이 비쳐 보이지 않게). 날짜와 건수 글은 글자 바닥선을 맞춘다.
const ROW = 'sticky z-10 flex items-baseline gap-2 border-b border-line bg-panel pt-3 pb-1.5';

export function DayHeading({
  title,
  meta,
  as: Heading = 'h3',
  id,
  stick = 'container',
  className
}: DayHeadingProps) {
  return (
    <div data-slot='day-heading' className={cn(ROW, STICK[stick], className)}>
      <Heading id={id} className='shrink-0 text-subhead font-bold text-ink-1'>
        {title}
      </Heading>
      {meta === undefined ? null : (
        <span className='min-w-0 truncate text-table text-ink-3'>{meta}</span>
      )}
    </div>
  );
}

/** 읽는 중의 날짜 머리다. 같은 안쪽·같은 글자 줄 높이(`1lh`)라 다 읽은 머리와 높이가 같다. */
export function DayHeadingSkeleton({ className }: { readonly className?: string }) {
  return (
    <div
      data-slot='day-heading-skeleton'
      aria-hidden
      className={cn('flex items-baseline gap-2 border-b border-line pt-3 pb-1.5', className)}
    >
      <span className='text-subhead'>
        <Skeleton className='inline-block h-[1lh] w-32 align-top' />
      </span>
    </div>
  );
}
