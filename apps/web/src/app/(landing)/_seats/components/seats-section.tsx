/**
 * @module 책임: 랜딩 여러 사업장 — "사업장 12곳 | 이용권 하나" 알약이 시도 타일 지도 카드로 펼쳐지는 칸이다(확정 시안 L1 ⑤). 펼침은 스크롤 타임라인이, 지도는 `tile-map.tsx`가 그린다.
 */
import { TileMap } from './tile-map';

export function SeatsSection() {
  return (
    <section className='seats' data-rail='5' data-q=''>
      <div className='pin'>
        <span className='w l'>사업장 12곳</span>
        <span className='w r'>이용권 하나</span>
        <div className='pill'>
          <div className='dots' aria-hidden='true'>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </div>
          <div className='in'>
            <TileMap />
            <div>
              <h2>
                사업장이 여러 곳이어도
                <br />
                이용권은 하나
              </h2>
              <p>
                <span className='ln'>사업장마다 다른 추천 값을</span>
                <span className='ln'>한 계정에서 모두 볼 수 있어요.</span>
              </p>
              <div className='leg'>
                <span>
                  <i style={{ background: 'var(--l1-1f4fa8)' }}></i>사업장 있는 시도
                </span>
                <span>
                  <i style={{ background: 'var(--l1-4d94ff)', borderRadius: '50%' }}></i>사업장 수
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
