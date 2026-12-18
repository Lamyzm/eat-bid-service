/**
 * @module 책임: 세 단계 무대의 브라우저 틀 안 화면 셋(넣을 공고 목록 · 오늘의 AI 추천 값 · eaT 입찰서와 eatbid 도우미)을 그린다(확정 시안 L1 ②).
 * 어느 화면이 보일지는 `landing.css`의 스크롤 타임라인이 정하고, 셋째 화면의 금액 칸 채우기는 6초 되풀이다. 이름·금액은 예시다.
 */
export function StageScreens() {
  return (
    <div className='screen'>
      <div className='scr' data-steps='0'>
        <div className='app'>
          <div className='ah'>
            <b>오늘 넣을 공고</b>
            <span className='tag'>마감 순</span>
            <span className='sp'></span>
            <span className='mut'>사업장 12곳 · 131건</span>
          </div>
          <div className='rows'>
            <div className='r hl hot'>
              <time>11:00</time>
              <div>
                <b>○○초등학교</b>
                <small>농산물 · 기초금액 9,110,000원</small>
              </div>
              <span className='f'>사업장 1</span>
            </div>
            <div className='r hot'>
              <time>11:00</time>
              <div>
                <b>△△중학교</b>
                <small>수산물 · 기초금액 4,380,000원</small>
              </div>
              <span className='f'>사업장 2</span>
            </div>
            <div className='r'>
              <time>11:30</time>
              <div>
                <b>□□고등학교</b>
                <small>축산물 · 기초금액 12,640,000원</small>
              </div>
              <span className='f'>사업장 4</span>
            </div>
            <div className='r'>
              <time>13:00</time>
              <div>
                <b>◇◇유치원</b>
                <small>공산품 · 기초금액 1,920,000원</small>
              </div>
              <span className='f'>사업장 5</span>
            </div>
            <div className='r'>
              <time>14:00</time>
              <div>
                <b>☆☆초등학교</b>
                <small>농산물 · 기초금액 6,050,000원</small>
              </div>
              <span className='f'>사업장 3</span>
            </div>
            <div className='r'>
              <time>15:00</time>
              <div>
                <b>▽▽중학교</b>
                <small>가공식품 · 기초금액 7,770,000원</small>
              </div>
              <span className='f'>사업장 7</span>
            </div>
          </div>
        </div>
      </div>
      <div className='scr' data-steps='1'>
        <div className='app'>
          <div className='ah'>
            <b>오늘의 AI 추천 값</b>
            <span className='sp'></span>
            <span className='mut'>사업장별</span>
          </div>
          <div className='vbig'>
            <small>○○초등학교 농산물 · 사업장 1</small>
            <div className='n num'>90.111%</div>
            <small>기초금액 대비</small>
            <div className='ln'>
              <span>기초금액 9,110,000원</span>
              <span>
                입찰금액 <b className='num'>8,209,112원</b>
              </span>
            </div>
          </div>
          <div className='vr'>
            <div>
              <b>△△중학교 수산물</b>
              <small>사업장 2 · 11:00 마감</small>
            </div>
            <span className='mut num'>3,950,935원</span>
            <strong className='num'>90.204%</strong>
          </div>
          <div className='vr'>
            <div>
              <b>□□고등학교 축산물</b>
              <small>사업장 4 · 11:30 마감</small>
            </div>
            <span className='mut num'>11,386,997원</span>
            <strong className='num'>90.087%</strong>
          </div>
        </div>
      </div>
      <div className='scr' data-steps='2'>
        <div className='live'>
          <div className='eat'>
            <span className='tt'>입찰서 작성</span>
            <div className='kv'>
              <span>공고</span>
              <b>○○초등학교 농산물</b>
            </div>
            <div className='kv'>
              <span>기초금액</span>
              <b className='num'>9,110,000원</b>
            </div>
            <div className='kv'>
              <span>마감</span>
              <b>12월 15일 11:00</b>
            </div>
            <span className='tt' style={{ marginTop: '8px' }}>
              입찰금액
            </span>
            <div className='amt'>
              <i></i>
              <span className='num'>8,209,112원</span>
            </div>
          </div>
          <div className='side'>
            <b style={{ fontSize: '17px' }}>
              eat<span style={{ color: 'var(--blue)' }}>bid</span>
            </b>
            <span className='mut'>지금 로그인한 사업장</span>
            <div className='firm a'>
              <b>사업장 1</b>
              <em>경기 ○○시</em>
            </div>
            <div className='val'>
              <small>AI 추천 값 · 기초금액 대비</small>
              <div className='num'>90.111%</div>
            </div>
            <div className='fillbtn'>입찰금액 채우기</div>
          </div>
        </div>
      </div>
    </div>
  );
}
