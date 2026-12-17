/**
 * @module 책임: 랜딩 '이런 사장님께 맞아요'(누구에게 맞는지 넷)와 '가입 전에 알아 두세요'(자동 입찰 아님·같이 쓰기·확장이 읽는 화면 셋)를
 * 세운다. 내용 목록은 급식 입찰 경쟁사 첫 페이지의 칸에서 가져왔고 모양은 따르지 않는다(사장님 2026-12-13). 확장이 읽는 화면 문장은
 * 확장 설명·ADR 0077과 같은 문장이다(사장님 2026-12-14).
 */
import { Icons } from '@/shared/ui/icons';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';

const FITS = [
  {
    icon: Icons.workspace,
    title: '사업장이 여러 곳이에요',
    body: '사업장마다 값을 따로 정하기 번거로워요.'
  },
  { icon: Icons.calendar, title: '넣을 공고가 많아요', body: '하루에 넣을 공고가 수십 건이에요.' },
  { icon: Icons.help, title: '값을 감으로 정해요', body: '얼마를 넣을지 매번 고민돼요.' },
  {
    icon: Icons.sparkles,
    title: '입찰을 막 시작했어요',
    body: '입찰 이력이 없어도 첫 공고부터 값을 받아요.'
  }
] as const;

const FACTS = [
  {
    title: '자동으로 입찰하지 않아요',
    body: '입찰금액 칸만 채워 드려요. 제출은 사장님이 직접 해요.'
  },
  {
    title: '쓰던 프로그램과 같이 써도 돼요',
    body: '같은 공고에서 쓰던 값과 eatbid 값을 나란히 놓고 비교해 보세요.'
  },
  {
    title: '크롬 확장은 보고 있는 eaT 화면만 읽어요',
    body: 'eaT 공고·입찰서·개찰 결과 화면만 읽어요. 버튼을 누를 때만 입찰금액 칸을 채우고, 제출은 하지 않아요.'
  }
] as const;

export function FitSection() {
  return (
    <>
      <LandingBand labelledBy='fit-title'>
        <LandingTitle id='fit-title' eyebrow='이런 사장님께 맞아요'>
          얼마에 넣을지 정하는 데
          <br />
          시간이 오래 걸린다면
        </LandingTitle>
        <ul className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5'>
          {FITS.map((fit) => (
            <li
              key={fit.title}
              className='flex min-h-56 flex-col gap-2 rounded-panel bg-surface p-6 md:p-7'
            >
              <span
                aria-hidden
                className='mb-auto flex size-12 items-center justify-center rounded-control bg-brand-weak text-brand-strong'
              >
                <fit.icon className='size-6' />
              </span>
              <h3 className='mt-6 text-title font-bold tracking-tight'>{fit.title}</h3>
              <p className='text-body text-ink-2 text-pretty'>{fit.body}</p>
            </li>
          ))}
        </ul>
      </LandingBand>
      <LandingBand labelledBy='facts-title' tone='surface'>
        <LandingTitle id='facts-title' eyebrow='가입 전 확인'>
          가입 전에 알아 두세요
        </LandingTitle>
        <ul className='grid gap-4 lg:grid-cols-3 lg:gap-5'>
          {FACTS.map((fact) => (
            <li key={fact.title} className='flex flex-col gap-2 rounded-panel bg-panel p-6 md:p-7'>
              <h3 className='text-title font-bold tracking-tight text-balance'>{fact.title}</h3>
              <p className='text-body text-ink-2 text-pretty'>{fact.body}</p>
            </li>
          ))}
        </ul>
      </LandingBand>
    </>
  );
}
