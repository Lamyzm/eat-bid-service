/**
 * @module 책임: 랜딩 첫 화면 — 무엇을 해 주는지 한 문장과 시작하기 입구, 그리고 eaT 공고 상세 옆에 eatbid 값이 뜬 장면 한 장을 둔다.
 * 넓은 창에서는 장면을 브라우저 틀째, 좁은 창에서는 확장 창만 보인다(틀째 줄이면 글자를 읽을 수 없다).
 */
import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';
import { PageFrame } from '@/shared/ui/page-frame';

import { EatScene } from '@/app/(landing)/_components/eat-scene';
import { PanelExample } from '@/app/(landing)/_components/panel-example';
import { EXAMPLE_FIRM, OPEN_AUCTION } from '@/app/(landing)/_utils/landing-example';

const SCENE_LABEL = `eaT 공고 상세 화면 예시. 옆 eatbid 창에 ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}가 뜨고, ‘금액 칸에 넣기’를 누르면 eaT 입찰금액 칸에 ${OPEN_AUCTION.valueWon}이 들어가요.`;
const PANEL_LABEL = `eatbid 창 예시. ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}, ${OPEN_AUCTION.valueWon}과 금액 칸에 넣기 버튼이 보여요.`;

export function HeroSection() {
  return (
    <div className='overflow-hidden bg-surface'>
      <PageFrame
        width='wide'
        labelledBy='hero-title'
        slot='landing-hero'
        className='items-center gap-12 pt-12 pb-16 md:pt-16 md:pb-24 lg:pt-16 xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] xl:gap-14'
      >
        <div className='flex flex-col gap-7'>
          <h1
            id='hero-title'
            className='text-value font-extrabold tracking-tight text-balance md:text-headline lg:text-display'
          >
            eaT 투찰 금액,
            <br />
            eatbid가 알려 드려요
          </h1>
          <p className='max-w-read text-body text-ink-2 text-pretty'>
            eaT에서 공고를 열면 그 공고에 넣을 eatbid 값을 옆 창에 띄워 드려요. 값은 사업장마다 따로
            계산해요.
          </p>
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4'>
            <Link href='/login' className={buttonVariants({ className: 'h-14 px-7' })}>
              시작하기
            </Link>
            <p className='text-label text-ink-2'>확장 프로그램은 PC 크롬에서 써요</p>
          </div>
        </div>
        <EatScene
          label={SCENE_LABEL}
          view='filled'
          panel='filled'
          frame='hero'
          className='hidden justify-self-center md:block xl:justify-self-end'
        />
        <PanelExample label={PANEL_LABEL} state='value' />
      </PageFrame>
    </div>
  );
}
