/**
 * @module 책임: 랜딩 첫 화면 바로 아래에서 eatbid 값이 무엇을 근거로 어떻게 정해지는지를 사실 문장 셋으로 말한다(#651). 처음 온 사장님이
 * '왜 믿어도 되나'를 묻기 전에 근거를 처음 두 화면 안에 둔다. 전국 성적 숫자는 사장님 결정(2026-12-11)으로 싣지 않는다.
 *
 * 문장은 실제 값 순서(학습 값 → 이번 달 맞춤 → 전국 규칙, `decide-business-value.ts`)와 맞춰야 한다. 둘째 줄은 앞의 두 단계가
 * 함께 읽는 재료(직전 석 달 그 업체가 넣은 공고의 경쟁 투찰)만 말하고 한 단계에만 있는 계산은 말하지 않는다. 하한 88% 공고의 값은
 * ADR 0089(값 안 드림)와 서버 계산(전국 규칙)이 아직 어긋나 있어 여기서 말하지 않는다 — 계산 순서를 바꾸면 이 문장도 함께 고친다.
 */
import { PageFrame } from '@/shared/ui/page-frame';

const FACTS = [
  'eaT에 공개된 개찰 결과에서 업체별 투찰 금액과 낙찰 업체를 불러와요.',
  '지난 3개월 동안 사장님이 넣은 공고에서 다른 업체가 투찰한 금액을 살펴 값을 골라 드려요.',
  '기록이 적은 사업장의 값은 전국 개찰 결과로 정해요.'
] as const;

export function ProofSection() {
  return (
    // 첫 화면과 같은 바탕에 이어 붙인다. 따로 띠를 깔면 근거가 첫 화면에서 떨어져 세 번째 화면처럼 읽힌다.
    <div className='bg-surface'>
      <PageFrame
        labelledBy='proof-title'
        width='wide'
        slot='landing-proof'
        className='pt-0 pb-12 md:pt-0 md:pb-14 lg:pt-0'
      >
        <div className='grid gap-6 rounded-panel bg-panel px-5 py-7 md:gap-8 md:p-10'>
          <h2
            id='proof-title'
            className='text-title font-bold tracking-tight text-balance md:text-value lg:text-headline'
          >
            eatbid 값은 eaT 개찰 결과를
            <br />
            바탕으로 정해요
          </h2>
          <ul className='grid max-w-read gap-3.5'>
            {FACTS.map((fact) => (
              <li
                key={fact}
                className='flex gap-3 text-body font-semibold text-pretty before:mt-2.75 before:size-1.5 before:shrink-0 before:rounded-full before:bg-ink-3'
              >
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </PageFrame>
    </div>
  );
}
