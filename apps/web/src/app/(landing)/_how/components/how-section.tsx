/**
 * @module 책임: 랜딩 '쓰는 방법' — 아침에 쓰는 순서(넣을 공고 → 사업장마다 다른 eatbid 값 → eaT 옆에서 금액 칸 채우기)를 세 단계로
 * 세우고 단계마다 그 순간의 화면 한 장을 옆에 둔다(확정 와이어 L1의 붙는 무대). 장면 바꿈은 `landing.css`의 스크롤 타임라인이 맡고,
 * 이 모듈은 단계 순서·글·그림만 소유한다. 제출은 사장님이 한다는 제품 경계(AGENTS 8)를 셋째 단계 글이 말한다.
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

import { EatScene } from '@/app/(landing)/_components/eat-scene';
import { LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { EXAMPLE_FIRM, OPEN_AUCTION } from '@/app/(landing)/_utils/landing-example';

import { ValueScreen, WorkScreen } from './site-screens';

type Step = {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly picture: ReactNode;
};

const STEPS: readonly Step[] = [
  {
    name: '넣을 공고',
    title: '오늘 넣을 공고를 마감 순서대로 보여 드려요',
    description: '사업장마다 참가할 수 있는 공고만 모아요.',
    picture: <WorkScreen />
  },
  {
    name: 'eatbid 값',
    title: '사업장마다 다른 값을 AI가 골라요',
    description: '기초금액의 몇 %로 넣을지 공고마다 하나씩 알려 드려요.',
    picture: <ValueScreen />
  },
  {
    name: 'eaT 옆에서',
    title: '버튼 한 번이면 입찰금액 칸에 들어가요',
    description: 'eaT 화면 옆 eatbid 창에서 버튼을 누르면 돼요. 제출은 사장님이 직접 해요.',
    picture: (
      <EatScene
        label={`eaT 입찰금액 칸에 ${OPEN_AUCTION.valueWon}이 들어간 화면 예시. 옆 eatbid 창에 ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}와 ‘금액 칸에 들어갔어요’가 나와요.`}
        view='filled'
        panel='filled'
        frame='step'
      />
    )
  }
];

export function HowSection() {
  return (
    <div id={LANDING_SECTION.how} data-landing-stage className='bg-panel'>
      <div data-landing-stage-pin>
        <PageFrame
          width='flow'
          labelledBy='how-title'
          slot='landing-how-title'
          className='gap-10 pt-20 pb-20 md:pt-28 md:pb-28 lg:gap-12 lg:py-0'
        >
          <div className='flex flex-wrap items-end justify-between gap-6'>
            <LandingTitle id='how-title' eyebrow='쓰는 방법'>
              아침마다 세 단계면 돼요
            </LandingTitle>
            {/* 지금 보이는 단계 표시다. 스크롤 무대가 있을 때만 서고(landing.css), 글은 아래 단계 제목과 같아 낭독기에서 뺀다. */}
            <ol aria-hidden data-landing-step-mark className='hidden gap-6'>
              {STEPS.map((step, index) => (
                <li
                  key={step.name}
                  className='border-b-2 border-transparent pb-1.5 text-body font-bold text-ink-3 tabular-nums'
                >
                  {`0${index + 1} ${step.name}`}
                </li>
              ))}
            </ol>
          </div>
          <ol data-landing-stage-steps className='grid gap-20'>
            {STEPS.map((step, index) => (
              <li
                key={step.name}
                data-landing-step={index}
                className='grid items-center gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-14'
              >
                <div className='flex flex-col gap-4'>
                  <p className='text-label font-bold text-brand-strong tabular-nums'>
                    {`0${index + 1} ${step.name}`}
                  </p>
                  <h3 className='text-title font-extrabold tracking-tight text-balance lg:text-value'>
                    {step.title}
                  </h3>
                  <p className='text-body text-ink-2 text-pretty'>{step.description}</p>
                </div>
                <div className='hidden justify-self-center md:block lg:justify-self-end'>
                  {step.picture}
                </div>
              </li>
            ))}
          </ol>
        </PageFrame>
      </div>
    </div>
  );
}
