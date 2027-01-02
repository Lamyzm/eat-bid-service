/**
 * @module 책임: 랜딩 여는 칸 — 화면 가득 펼쳐지는 그라데이션 판 위에 "AI가 알려드려요" 제목·이용 신청 입구와 내려서 보기 표시를 둔다(확정 시안 L1 ①). 판이 펼쳐지는 움직임은 `landing.css`의 스크롤 타임라인이 맡는다.
 */
import { LandingEntryLink } from '@/app/(landing)/_components/landing-entry-link';
import type { LandingVisitor } from '@/app/(landing)/_utils/landing-entry';
import { LEARNED_NOTICES_MAN } from '@/app/(landing)/_utils/landing-facts';

export function OpenSection({ visitor }: { readonly visitor: LandingVisitor }) {
  return (
    <section className='open' id='s-open' data-rail='1'>
      <div className='pin'>
        <div className='ocard'>
          {/* 영상·사진 자리(asset-brief A1). 에셋이 생기면 이 칸 안에 넣는다. 지금은 시안의 그라데이션만 둔다. */}
          <div className='sky' data-slot='landing-open-media' />
          <span className='cue' aria-hidden='true'>
            내려서 보기<i></i>
          </span>
          <div className='otx'>
            <p className='eyebrow' style={{ color: 'var(--l1-d6e6ff)' }}>
              학교급식 eaT 입찰
            </p>
            <h1 id='landing-title'>
              얼마에 넣을지 고민될 때
              <br />
              AI가 알려드려요
            </h1>
            <p>
              <span className='ln'>
                전국 급식 공고 <b className='num'>{LEARNED_NOTICES_MAN}</b>만 건을 학습한 AI가
              </span>
              <span className='ln'>우리 업체에 맞는 금액을 추천해 드려요.</span>
            </p>
            <div className='cta'>
              <LandingEntryLink visitor={visitor} className='btn p' />
              <a className='btn s w' href='#s-stories'>
                미리 보기
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
