/**
 * @module 책임: 랜딩 '이용 방법' — 신청부터 첫 값까지 세 단계(로그인·사업장 등록 → 담당자 확인 → 크롬에 확장 추가)와 써 볼 때의 팁, 그리고
 * 쪽 끝의 이용 신청 띠를 둔다. 단계 순서는 지금 제품 흐름(ADR 0089)을 따른다. 요금은 방식이 정해지기 전이라(사장님 2026-12-18) 금액·요금
 * 약속을 두지 않고, `PLAN_PRICE`가 채워질 때만 끝 띠에 금액 줄이 선다. 3D 그림은 쪽 전체에서 끝 띠 한 곳에만 둔다(사장님 2026-12-13).
 */
import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';
import { PageFrame } from '@/shared/ui/page-frame';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { PLAN_PRICE } from '@/app/(landing)/_utils/landing-plan';

const STEPS = [
  { title: '이용 신청', body: 'Google로 로그인하고 사업장을 등록해요.' },
  { title: '확인', body: '담당자가 신청을 확인하면 이용권을 드려요.' },
  { title: '설치', body: '크롬에 확장 프로그램을 추가해요.' }
] as const;

/** 급식 식자재 네 갈래(농산·수산·축산·공산품)의 Fluent 3D 그림이다(MIT, `public/landing/LICENSE-fluentui-emoji.txt`). */
const FOOD = ['potato', 'fish', 'cut_of_meat', 'canned_food'] as const;

export function StartSection() {
  return (
    <>
      <LandingBand labelledBy='start-title'>
        <LandingTitle id='start-title' eyebrow='이용 방법'>
          이렇게 시작하면 돼요
        </LandingTitle>
        <ol className='grid gap-4 md:grid-cols-3 md:gap-5'>
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className='flex flex-col gap-3 rounded-panel bg-surface p-6 md:p-7'
            >
              <span
                aria-hidden
                className='flex size-10 items-center justify-center rounded-full bg-brand-weak font-extrabold text-brand-strong'
              >
                {index + 1}
              </span>
              <h3 className='text-title font-bold tracking-tight'>{step.title}</h3>
              <p className='text-body text-ink-2'>{step.body}</p>
              {index === STEPS.length - 1 && EXTENSION_STORE_URL !== null ? (
                // 휴대폰 크롬에는 확장을 설치할 수 없으므로 PC 폭에서만 그린다(#771).
                <a
                  href={EXTENSION_STORE_URL}
                  target='_blank'
                  rel='noopener noreferrer'
                  // cva는 클래스를 이어 붙이기만 해 기본 inline-flex가 hidden을 이긴다. cn으로 겹치는 display를 걷어 낸다.
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'hidden h-auto min-h-11 self-start border-line bg-panel text-ink-1 md:inline-flex'
                  )}
                >
                  크롬에 추가<span className='sr-only'> (새 탭)</span>
                </a>
              ) : null}
            </li>
          ))}
        </ol>
        <p className='rounded-panel bg-surface px-6 py-5 text-body text-ink-2 text-pretty md:px-7'>
          <strong className='me-3 font-bold text-ink-1'>알아 두면 좋아요</strong>
          처음 몇 주는 평소 넣던 값과 eatbid 값을 함께 적어 보세요. 우리 업체에 잘 맞는지 알 수
          있어요.
        </p>
      </LandingBand>
      <div id={LANDING_SECTION.price} className='bg-panel'>
        <PageFrame
          width='flow'
          labelledBy='apply-title'
          slot='landing-apply'
          className='pt-0 pb-20 md:pb-28 lg:pt-0 lg:pb-32'
        >
          <div className='grid items-center gap-8 rounded-panel bg-ink-1 px-6 py-10 text-panel md:grid-cols-[minmax(0,1fr)_auto] md:px-14 md:py-14'>
            <div className='flex flex-col gap-4'>
              <h2
                id='apply-title'
                className='text-title font-extrabold tracking-tight text-balance md:text-value lg:text-headline'
              >
                다음 공고부터
                <br />
                eatbid 값으로 넣어 보세요
              </h2>
              {PLAN_PRICE === null ? null : (
                <p className='text-value font-extrabold tracking-tight tabular-nums'>
                  {PLAN_PRICE}
                </p>
              )}
              <p className='text-body opacity-80'>
                신청하면 담당자가 확인하고 이용권을 드려요.
              </p>
              <Link
                href='/login'
                className={buttonVariants({ className: 'mt-2 h-14 self-start px-7' })}
              >
                이용 신청하기
              </Link>
            </div>
            <div aria-hidden className='hidden grid-cols-2 gap-2 md:grid'>
              {FOOD.map((name) => (
                <Image key={name} src={`/landing/${name}_3d.png`} alt='' width={112} height={112} />
              ))}
            </div>
          </div>
        </PageFrame>
      </div>
    </>
  );
}
