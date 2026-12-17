/**
 * @module 책임: 랜딩 '자주 묻는 질문' — 처음 오는 사장님이 시작 전에 묻는 것을 세 묶음(eatbid 값·확장과 eaT·사업장과 가입)으로 답한다.
 * 묶음 목록은 급식 입찰 경쟁사의 질문 묶음에서 가져왔다(사장님 2026-12-13). 화면 글은 묻지 않으므로(copy:lint) 각 줄의 머리는 질문 대신
 * 답을 한 문장으로 말하고, 펼치면 까닭을 덧붙인다. 요금은 방식이 정해지기 전이라 묶음에 두지 않는다(2026-12-18).
 */
import { Icons } from '@/shared/ui/icons';

import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';

const GROUPS = [
  {
    id: 'value',
    name: 'eatbid 값',
    items: [
      {
        question: '공고마다, 사업장마다 값 하나를 알려 드려요',
        answer: '기초금액의 몇 %로 넣을지 알려 드리고, 원 금액도 함께 보여 드려요.'
      },
      {
        question: '값은 바꿔 넣어도 돼요',
        answer: '최종 금액과 제출은 사장님이 직접 정해요.'
      },
      {
        question: '값이 안 나오는 공고도 있어요',
        answer: '그런 공고에서는 eatbid 창에 ‘이 공고는 값을 드리지 않아요’라고 나와요.'
      }
    ]
  },
  {
    id: 'extension',
    name: '확장 · eaT',
    items: [
      {
        question: '확장 프로그램은 PC 크롬에서 써요',
        answer: 'eatbid 사이트의 넣을 공고와 결과는 휴대폰에서도 볼 수 있어요.'
      },
      {
        question: 'eaT에서 쓰던 방식은 그대로예요',
        answer: '공고를 찾고 입찰하는 건 지금처럼 eaT에서 해요. eatbid는 eaT 옆 창에만 떠요.'
      }
    ]
  },
  {
    id: 'signup',
    name: '사업장 · 가입',
    items: [
      {
        question: '사업장이 여러 곳이면 모두 등록해요',
        answer: '한 계정에서 사업장마다 다른 eatbid 값을 볼 수 있어요.'
      },
      {
        question: '신청하면 담당자가 확인하고 열어 드려요',
        answer: 'Google로 로그인하고 사업장을 등록하면 담당자가 확인한 뒤 이용권을 열어 드려요.'
      }
    ]
  }
] as const;

export function FaqSection() {
  return (
    <LandingBand id={LANDING_SECTION.faq} labelledBy='faq-title' tone='surface'>
      <LandingTitle id='faq-title' eyebrow='자주 묻는 질문'>
        궁금한 점을 모았어요
      </LandingTitle>
      <div className='grid items-start gap-6 lg:grid-cols-3 lg:gap-5'>
        {GROUPS.map((group) => (
          <section
            key={group.name}
            aria-labelledby={`faq-${group.id}`}
            className='rounded-panel bg-panel px-5 py-2 md:px-6'
          >
            <h3 id={`faq-${group.id}`} className='pt-4 pb-1 text-label font-bold text-ink-2'>{group.name}</h3>
            {group.items.map((item) => (
              <details key={item.question} className='group border-b border-line last:border-b-0'>
                <summary className='flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-control text-body font-semibold outline-none hover:text-brand-strong focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden'>
                  {item.question}
                  <Icons.chevronDown
                    aria-hidden
                    className='size-5 shrink-0 text-ink-3 transition-transform group-open:rotate-180'
                  />
                </summary>
                <p className='pb-5 text-body text-ink-2 text-pretty'>{item.answer}</p>
              </details>
            ))}
          </section>
        ))}
      </div>
    </LandingBand>
  );
}
