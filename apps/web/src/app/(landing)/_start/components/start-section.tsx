/**
 * @module 책임: 랜딩 이용 방법 — 신청·승인·확장 설치·사용 네 걸음과 차오르는 선, 써 볼 때의 팁을 둔다(확정 시안 L1 ⑨, #1630). 확장이 중심 기능이라
 * 설치 걸음에는 `/help/install`으로 가는 단추를 둔다. 요금 칸은 요금 방식이 정해지기 전이라 두지 않는다(사장님 2026-12-18).
 */
import Link from 'next/link';

import { cssVars } from '@/shared/lib/css-vars';

export function StartSection() {
  return (
    <section className='pad' data-rail='8' data-p=''>
      <div className='wrap'>
        <p className='eyebrow'>이용 방법</p>
        <h2 className='t'>이렇게 시작하면 돼요</h2>
        {/* `--at`은 선이 그 번호에 닿는 진행값이다. 선은 .3에서 시작해 .925에 끝까지 차므로 네 번호가 같은 간격으로 켜진다. */}
        <div className='way'>
          <div className='line'>
            <i></i>
          </div>
          <div className='s'>
            <div className='n3' style={cssVars({ '--at': '.3' })}>
              1
            </div>
            <b>이용 신청</b>
            <span>Google 계정으로 로그인하고 사업자등록번호를 입력해요</span>
          </div>
          <div className='s'>
            <div className='n3' style={cssVars({ '--at': '.5' })}>
              2
            </div>
            <b>승인</b>
            <span>담당자가 확인하면 이용권을 드려요</span>
          </div>
          <div className='s'>
            <div className='n3' style={cssVars({ '--at': '.71' })}>
              3
            </div>
            <b>확장 설치</b>
            <span>PC 크롬에 eatbid 확장 프로그램을 설치해요</span>
            <Link href='/help/install' className='btn sm s'>
              확장 설치하기
            </Link>
          </div>
          <div className='s'>
            <div className='n3' style={cssVars({ '--at': '.92' })}>
              4
            </div>
            <b>사용</b>
            <span>eaT 화면 옆에서 AI 추천 값을 확인해요</span>
          </div>
        </div>
        <div className='tip'>
          <svg width='28' height='28' viewBox='0 0 24 24' aria-hidden='true'>
            <path
              d='M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z'
              style={{ fill: 'var(--l1-f5b400)' }}
            />
            <rect
              x='8.5'
              y='18.5'
              width='7'
              height='2.5'
              rx='1.2'
              style={{ fill: 'var(--l1-c08400)' }}
            />
          </svg>
          <div>
            <b>알아 두면 좋아요</b> 처음 몇 주는 평소 넣던 값과 AI 추천 값을 함께 기록해 보세요.
            우리 업체에 잘 맞는지 확인할 수 있어요.
          </div>
        </div>
      </div>
    </section>
  );
}
