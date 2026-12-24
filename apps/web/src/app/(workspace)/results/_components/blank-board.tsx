/** @module 책임: 보일 결과가 하나도 없는 계정의 화면이다. 칸 여섯을 빈 채로 세우지 않고, 판 하나에 무엇이 나올지와 다음에 할 일 하나만 보인다. */
import Link from 'next/link';

import { buildWorkRoute } from '@/routing/work';
import { buttonVariants } from '@/shared/ui/button';
import { BoardScreen } from '@/shared/ui/expand-board/board-layout';

import { BoardHeader } from './board-header';

const COPY = {
  'no-business': {
    title: '사업장을 추가하면 지난 결과가 바로 나와요',
    body: '사업자번호 10자리만 적으면 돼요',
    action: '사업장 추가',
    href: '/account'
  },
  'no-entries': {
    title: '넣은 공고가 개찰되면 여기에 모여요',
    body: '낙찰, 하한 위, 하한미달을 달마다 세어 드려요',
    action: '넣을 공고 보기',
    href: buildWorkRoute({ areaIds: [] })
  }
} as const;

const DOTS = Array.from({ length: 120 }, (_, index) => index);

export function BlankBoard({ reason }: { readonly reason: keyof typeof COPY }) {
  const { title, body, action, href } = COPY[reason];
  return (
    <BoardScreen header={<BoardHeader period={false} />}>
      <div data-slot='expand-board'>
        <section
          aria-labelledby='results-blank'
          data-tile-tone='sky'
          className='col-span-full row-span-3 grid flex-1 items-center gap-7 rounded-[24px] bg-tile-ground p-7 text-tile-ink lg:grid-cols-2 lg:gap-12 lg:p-12'
        >
          <div
            aria-hidden
            className='grid w-full max-w-60 grid-cols-12 gap-1 justify-self-center lg:max-w-130 lg:gap-2.5'
          >
            {DOTS.map((dot) => (
              <span key={dot} className='aspect-square rounded-full bg-tile-track' />
            ))}
          </div>
          <div>
            <h2
              id='results-blank'
              className='text-value leading-tight font-extrabold tracking-tight'
            >
              {title}
            </h2>
            <p className='mt-3 mb-6 text-subhead text-tile-sub'>{body}</p>
            <Link href={href} className={buttonVariants({ size: 'lg' })}>
              {action}
            </Link>
          </div>
        </section>
      </div>
    </BoardScreen>
  );
}
