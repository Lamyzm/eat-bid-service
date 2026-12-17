/**
 * @module 책임: 랜딩 첫 화면 — "AI가 넣을 값을 추천해요" 한 문장과 이용 신청 입구, 그리고 eaT 입찰서 옆 eatbid 창에 값이 뜬 실제 화면
 * 한 장을 둔다(확정 와이어 L1, 사장님 2026-12-13). 넓은 창에서는 장면을 브라우저 틀째, 좁은 창에서는 확장 창만 보인다.
 */
import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';
import { PageFrame } from '@/shared/ui/page-frame';

import { EatScene } from '@/app/(landing)/_components/eat-scene';
import { ExtensionPanel } from '@/app/(landing)/_components/extension-panel';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { EXAMPLE_FIRM, OPEN_AUCTION } from '@/app/(landing)/_utils/landing-example';

const SCENE_LABEL = `eaT 공고 상세 화면 예시. 옆 eatbid 창에 ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}가 뜨고, ‘금액 칸에 넣기’를 누르면 eaT 입찰금액 칸에 ${OPEN_AUCTION.valueWon}이 들어가요.`;
const PANEL_LABEL = `eatbid 창 예시. ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}, ${OPEN_AUCTION.valueWon}과 금액 칸에 넣기 버튼이 보여요.`;

export function HeroSection() {
  return (
    <div className='overflow-hidden bg-surface'>
      <PageFrame
        width='flow'
        labelledBy='hero-title'
        slot='landing-hero'
        className='items-center gap-12 pt-12 pb-16 md:pt-20 md:pb-24 xl:grid-cols-[minmax(0,31rem)_minmax(0,1fr)] xl:gap-14'
      >
        <div className='flex flex-col gap-6'>
          <p className='text-body font-bold text-brand-strong'>학교급식 eaT 입찰</p>
          <h1
            id='hero-title'
            className='text-value font-extrabold tracking-tight text-balance md:text-headline lg:text-display'
          >
            AI가 넣을 값을
            <br />
            추천해요
          </h1>
          <p className='max-w-read text-body text-ink-2 text-pretty md:text-title md:font-medium md:tracking-tight'>
            전국 급식 공고의 개찰 결과를 배운 AI가 공고마다, 사업장마다 넣을 값을 알려 드려요.
          </p>
          <div className='mt-2 flex flex-col gap-3 sm:flex-row sm:items-center'>
            <Link href='/login' className={buttonVariants({ className: 'h-14 px-7' })}>
              이용 신청하기
            </Link>
            <a
              href={`#${LANDING_SECTION.story}`}
              className={buttonVariants({ variant: 'neutral', className: 'h-14 px-7' })}
            >
              업체 이야기 보기
            </a>
          </div>
          <p className='text-label text-ink-2'>PC 크롬에서 eaT 옆에 띄워 써요</p>
        </div>
        <EatScene
          label={SCENE_LABEL}
          view='filled'
          panel='filled'
          frame='hero'
          className='hidden justify-self-center md:block xl:justify-self-end'
        />
        <div
          role='img'
          aria-label={PANEL_LABEL}
          className='overflow-clip rounded-panel border border-line text-label shadow-float md:hidden'
        >
          <div aria-hidden>
            <ExtensionPanel state='value' withBar={false} className='w-full' />
          </div>
        </div>
      </PageFrame>
    </div>
  );
}
