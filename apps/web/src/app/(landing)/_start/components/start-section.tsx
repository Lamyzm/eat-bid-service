/**
 * @module 책임: 랜딩 '시작' — 가입부터 첫 값까지 세 단계(로그인·사업장 등록 → 입금하면 이용권 → 크롬에 확장 추가)와 이용 요금 자리,
 * 시작하기 입구를 둔다. 단계 순서는 지금 제품 흐름(ADR 0089)을 따른다. 확장 설치 단추는 스토어 주소가 있을 때만 그린다(#651).
 */
import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { EXTENSION_STORE_URL } from '@/app/(landing)/_utils/landing-extension';
import { PLAN_PRICE } from '@/app/(landing)/_utils/landing-plan';

// 스토어 주소가 없으면 담당자가 링크를 보내는 지금 흐름을 그대로 말한다. 주소가 생기면 사장님이 바로 설치하는 문장으로 바뀐다.
const INSTALL_STEP =
  EXTENSION_STORE_URL === null
    ? '담당자가 보내 드리는 링크로 크롬에 확장 프로그램을 추가해요'
    : '크롬에 확장 프로그램을 추가해요';

const STEPS = [
  'Google로 로그인하고 사업장을 등록해요',
  '입금하시면 담당자가 이용권을 드려요',
  INSTALL_STEP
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
                className={buttonVariants({
                  variant: 'outline',
                  className: 'hidden self-start md:inline-flex'
                })}
              >
                eatbid를 크롬에 추가<span className='sr-only'> (새 창)</span>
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
