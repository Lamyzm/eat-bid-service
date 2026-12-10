/**
 * @module 책임: 랜딩 '시작' — 가입부터 첫 값까지 세 단계(로그인·사업장 등록 → 입금하면 이용권 → 링크로 확장 추가)와 이용 요금 자리,
 * 시작하기 입구를 둔다. 단계 순서는 지금 제품 흐름(ADR 0089)을 따른다.
 */
import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { PLAN_PRICE } from '@/app/(landing)/_utils/landing-plan';

const STEPS = [
  'Google로 로그인하고 사업장을 등록해요',
  '입금하시면 담당자가 이용권을 드려요',
  '담당자가 보내 드리는 링크로 크롬에 확장 프로그램을 추가해요'
] as const;

export function StartSection() {
  return (
    <LandingBand labelledBy='start-title'>
      <LandingTitle id='start-title'>시작은 세 단계예요</LandingTitle>
      <ol className='grid gap-4 md:grid-cols-3 md:gap-6'>
        {STEPS.map((step, index) => (
          <li key={step} className='flex flex-col gap-4 rounded-panel bg-surface p-6 md:p-7'>
            <span
              aria-hidden
              className='flex size-10 items-center justify-center rounded-full bg-brand-weak font-extrabold text-brand-strong'
            >
              {index + 1}
            </span>
            <h3 className='text-title font-bold tracking-tight text-balance'>{step}</h3>
          </li>
        ))}
      </ol>
      <div
        id={LANDING_SECTION.price}
        className='flex flex-col gap-6 rounded-panel border border-line p-6 md:flex-row md:items-center md:justify-between md:p-8'
      >
        <div className='grid gap-1'>
          {PLAN_PRICE === null ? null : (
            <>
              <h3 className='text-body font-bold text-ink-2'>이용 요금</h3>
              <p className='text-value font-extrabold tracking-tight tabular-nums'>{PLAN_PRICE}</p>
            </>
          )}
          <p className='text-title font-bold tracking-tight'>
            이용권 하나면 등록한 사업장 모두에서 쓸 수 있어요
          </p>
        </div>
        <Link href='/login' className={buttonVariants({ className: 'h-14 px-7' })}>
          시작하기
        </Link>
      </div>
    </LandingBand>
  );
}
