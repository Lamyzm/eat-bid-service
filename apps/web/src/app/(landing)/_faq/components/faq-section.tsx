/**
 * @module 책임: 랜딩 '알아 두실 것'(자주 묻는 질문) — 처음 오는 사장님이 시작 전에 묻는 것(대신 입찰하는지, 값을 어떻게 계산하는지, 어느 공고에 값이
 * 나오는지, 하던 방식을 바꾸는지, 휴대폰에서 되는지)에 답한다. 화면 글은 묻지 않으므로(copy:lint) 각 줄의 머리는 질문 대신 답을
 * 한 문장으로 말하고, 펼치면 까닭을 덧붙인다. 첫 줄은 펼쳐 둔다 — 자동 투찰을 하지 않는다는 답이 가장 먼저 읽혀야 한다(AGENTS 8).
 */
import { Icons } from '@/shared/ui/icons';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';

const QUESTIONS = [
  {
    question: '입찰은 사장님이 직접 해요',
    answer:
      'eatbid 창에서 ‘금액 칸에 넣기’를 누르시면 eaT 금액 칸에 eatbid 값이 들어가요. 입찰 버튼은 지금처럼 직접 누르시면 돼요.'
  },
  {
    question: 'eatbid 값은 지난 개찰 결과로 계산해요',
    answer: '지난 공고의 개찰 결과를 보고 사업장마다 따로 계산해요.'
  },
  {
    question: '값이 안 나오는 공고도 있어요',
    answer: '그런 공고에서는 eatbid 창에 ‘이 공고는 값을 드리지 않아요’라고 나와요.'
  },
  {
    question: 'eaT에서 하시던 방식은 그대로예요',
    answer: '공고를 찾고 입찰하는 건 지금처럼 eaT에서 하세요. eatbid는 eaT 옆 창에만 떠요.'
  },
  {
    question: '확장 프로그램은 PC 크롬에서 써요',
    answer: 'eatbid 사이트의 공고 상세와 성적은 휴대폰에서도 볼 수 있어요.'
  }
] as const;

export function FaqSection() {
  return (
    <LandingBand
      id={LANDING_SECTION.faq}
      labelledBy='faq-title'
      tone='surface'
      className='items-start lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-12'
    >
      <LandingTitle id='faq-title'>알아 두실 것</LandingTitle>
      <div className='rounded-panel bg-panel px-5 py-1 md:px-8 md:py-2'>
        {QUESTIONS.map((item, index) => (
          <details
            key={item.question}
            open={index === 0}
            className='group border-b border-line last:border-b-0'
          >
            <summary className='flex min-h-16 cursor-pointer list-none rounded-control outline-none hover:text-brand-strong focus-visible:ring-3 focus-visible:ring-ring/50 items-center justify-between gap-4 text-body font-semibold md:min-h-19 md:text-title [&::-webkit-details-marker]:hidden'>
              {item.question}
              <Icons.chevronDown
                aria-hidden
                className='size-6 shrink-0 text-ink-3 transition-transform group-open:rotate-180 motion-reduce:transition-none'
              />
            </summary>
            <p className='pb-7 text-body text-ink-2 text-pretty'>{item.answer}</p>
          </details>
        ))}
      </div>
    </LandingBand>
  );
}
