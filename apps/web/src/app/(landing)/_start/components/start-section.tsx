/**
 * @module 책임: 랜딩 '시작' — 가입부터 첫 값까지 세 단계(로그인·사업장 등록 → 입금하면 이용권 → 크롬에 확장 추가)와 이용 요금 자리,
 * 시작하기 입구를 둔다. 단계 순서는 지금 제품 흐름(ADR 0089)을 따른다. 셋째 단계에는 크롬 웹 스토어로 가는 단추를 PC 폭에서만 둔다(#771).
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { PLAN_PRICE } from '@/app/(landing)/_utils/landing-plan';

const STEPS = [
  'Google로 로그인하고 사업장을 등록해요',
  '입금하시면 담당자가 이용권을 드려요',
  '크롬에 확장 프로그램을 추가해요'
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
            {index === STEPS.length - 1 && EXTENSION_STORE_URL !== null ? (
              // 휴대폰 크롬에는 확장을 설치할 수 없으므로 PC 폭에서만 그린다.
              <a
                href={EXTENSION_STORE_URL}
                target='_blank'
                rel='noopener noreferrer'
                // cva는 클래스를 이어 붙이기만 해 기본 inline-flex가 hidden을 이긴다. cn으로 겹치는 display를 걷어 낸다.
                // 회색 칸 위에 회색 단추가 묻히지 않게 흰 바탕과 테두리를 준다. 768 폭 칸 안에 들도록 작은 크기를 쓴다.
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
