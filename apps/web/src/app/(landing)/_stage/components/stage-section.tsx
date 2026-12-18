/**
 * @module 책임: 랜딩 세 단계 무대 — 넣을 공고 → 사업장마다 다른 AI 추천 값 → eaT 옆에서 입찰금액 채우기를 글 판 셋과 화면 셋으로 겹쳐 두고, 떠 있는 칩 셋(오늘 마감·내 사업장·다음 개찰)을 둔다(확정 시안 L1 ②). 단계 바꿈은 스크롤 타임라인이 맡고 화면 그림은 낭독기에서 뺀다(글 판이 같은 말을 한다).
 */

export function StageSection() {
  return (
<section className="stage" id="s-stage" data-rail="2">
<div className="pin">
<div className="glow" aria-hidden="true"></div><div className="glow b" aria-hidden="true"></div>
<div className="wrap grid">
<div className="panes">
<div className="pane" data-step="0"><div className="steps"><span className="on"><i></i>01 넣을 공고</span><span><i></i>02 AI 추천 값</span><span><i></i>03 eaT 옆에서</span></div><h3>오늘 넣을 공고만<br />마감 순서대로</h3><p className="s">사업장마다 참가할 수 있는 공고만 골라 드려요.</p></div>
<div className="pane" data-step="1"><div className="steps"><span><i></i>01 넣을 공고</span><span className="on"><i></i>02 AI 추천 값</span><span><i></i>03 eaT 옆에서</span></div><h3>사업장마다 다른<br />AI 추천 값</h3><p className="s"><span className="ln">기초금액의 몇 %로 넣을지</span><span className="ln">공고마다 하나씩 알려드려요.</span></p></div>
<div className="pane" data-step="2"><div className="steps"><span><i></i>01 넣을 공고</span><span><i></i>02 AI 추천 값</span><span className="on"><i></i>03 eaT 옆에서</span></div><h3>버튼 한 번이면 채워지는<br />입찰금액</h3><p className="s"><span className="ln">eaT 화면 옆에 있는 eatbid 도우미에서 버튼만 누르면 돼요.</span><span className="ln">제출은 사장님이 직접 해요.</span></p></div>
</div>
<div className="device" aria-hidden="true">
<div className="chip c1"><span className="ic" style={{ background: 'linear-gradient(150deg,var(--l1-e3efff),var(--l1-cfe2ff))' }}><svg width="20" height="20" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="3" style={{ fill: 'var(--l1-3182f6)' }} /><rect x="7" y="8" width="10" height="2" rx="1" style={{ fill: 'var(--l1-ffffff)' }} /><rect x="7" y="12" width="7" height="2" rx="1" style={{ fill: 'var(--l1-ffffff)' }} /></svg></span><div>오늘 마감<b>131건</b></div></div>
<div className="chip c2"><span className="ic" style={{ background: 'linear-gradient(150deg,var(--l1-fff6db),var(--l1-ffe9a8))' }}><svg width="20" height="20" viewBox="0 0 24 24"><path d="M3 20V9l5-3v4l5-3v4l5-3v12z" style={{ fill: 'var(--l1-f5b400)' }} /><rect x="6" y="14" width="3" height="3" style={{ fill: 'var(--l1-ffffff)' }} /><rect x="12" y="14" width="3" height="3" style={{ fill: 'var(--l1-ffffff)' }} /></svg></span><div>내 사업장<b>12곳</b></div></div>
<div className="chip c3"><span className="ic" style={{ background: 'linear-gradient(150deg,var(--l1-ffeee2),var(--l1-ffd9bf))' }}><svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" style={{ fill: 'var(--l1-ff8a3d)' }} /><path d="M12 7v5l3 2" strokeWidth="2.2" fill="none" strokeLinecap="round" style={{ stroke: 'var(--l1-ffffff)' }} /></svg></span><div>다음 개찰<b>10:00</b></div></div>
<div className="frame"><div className="bar"><i></i><i></i><i></i><b><span className="url" data-url="site">eatbid.net</span><span className="url" data-url="eat">eaT · 입찰서 작성</span></b></div>
<div className="screen">
<div className="scr" data-steps="0"><div className="app">
<div className="ah"><b>오늘 넣을 공고</b><span className="tag">마감 순</span><span className="sp"></span><span className="mut">사업장 12곳 · 131건</span></div>
<div className="rows">
<div className="r hl hot"><time>11:00</time><div><b>○○초등학교</b><small>농산물 · 기초금액 9,110,000원</small></div><span className="f">사업장 1</span></div>
<div className="r hot"><time>11:00</time><div><b>△△중학교</b><small>수산물 · 기초금액 4,380,000원</small></div><span className="f">사업장 2</span></div>
<div className="r"><time>11:30</time><div><b>□□고등학교</b><small>축산물 · 기초금액 12,640,000원</small></div><span className="f">사업장 4</span></div>
<div className="r"><time>13:00</time><div><b>◇◇유치원</b><small>공산품 · 기초금액 1,920,000원</small></div><span className="f">사업장 5</span></div>
<div className="r"><time>14:00</time><div><b>☆☆초등학교</b><small>농산물 · 기초금액 6,050,000원</small></div><span className="f">사업장 3</span></div>
<div className="r"><time>15:00</time><div><b>▽▽중학교</b><small>가공식품 · 기초금액 7,770,000원</small></div><span className="f">사업장 7</span></div>
</div></div></div>
<div className="scr" data-steps="1"><div className="app">
<div className="ah"><b>오늘의 AI 추천 값</b><span className="sp"></span><span className="mut">사업장별</span></div>
<div className="vbig"><small>○○초등학교 농산물 · 사업장 1</small><div className="n num">90.111%</div><small>기초금액 대비</small>
<div className="ln"><span>기초금액 9,110,000원</span><span>입찰금액 <b className="num">8,209,112원</b></span></div></div>
<div className="vr"><div><b>△△중학교 수산물</b><small>사업장 2 · 11:00 마감</small></div><span className="mut num">3,950,935원</span><strong className="num">90.204%</strong></div>
<div className="vr"><div><b>□□고등학교 축산물</b><small>사업장 4 · 11:30 마감</small></div><span className="mut num">11,386,997원</span><strong className="num">90.087%</strong></div>
</div></div>
<div className="scr" data-steps="2"><div className="live">
<div className="eat"><span className="tt">입찰서 작성</span>
<div className="kv"><span>공고</span><b>○○초등학교 농산물</b></div>
<div className="kv"><span>기초금액</span><b className="num">9,110,000원</b></div>
<div className="kv"><span>마감</span><b>12월 15일 11:00</b></div>
<span className="tt" style={{ marginTop: '8px' }}>입찰금액</span><div className="amt"><i></i><span className="num">8,209,112원</span></div></div>
<div className="side"><b style={{ fontSize: '17px' }}>eat<span style={{ color: 'var(--blue)' }}>bid</span></b><span className="mut">지금 로그인한 사업장</span>
<div className="firm a"><b>사업장 1</b><em>경기 ○○시</em></div>
<div className="val"><small>AI 추천 값 · 기초금액 대비</small><div className="num">90.111%</div></div><div className="fillbtn">입찰금액 채우기</div></div>
</div></div>
</div>
<svg className="cur" width="30" height="30" viewBox="0 0 28 28" aria-hidden="true"><path d="M5 3 L5 22 L10 17 L13.5 25 L17 23.5 L13.6 15.8 L20.5 15.8 Z" strokeWidth="2" strokeLinejoin="round" style={{ fill: 'var(--l1-191f28)', stroke: 'var(--l1-ffffff)' }} /></svg>
</div>
</div>
</div>
</div>
</section>
  );
}
