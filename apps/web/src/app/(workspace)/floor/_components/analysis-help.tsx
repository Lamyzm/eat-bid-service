/** @module 책임: 심화 분석의 도움말 한 곳을 그린다. 숫자의 범위(지역·하한율·기간)와 비율의 분모는 칸마다 쓰지 않고 여기에만 둔다. */
export function AnalysisHelp() {
  return (
    <details data-slot='analysis-help' className='rounded-panel bg-card px-7 py-4'>
      <summary className='w-fit cursor-pointer text-body font-bold'>도움말</summary>
      <ul className='mt-3 grid list-disc gap-1.5 pl-5 text-body text-ink-2'>
        <li>
          공고는 eaT 참가제한지역에 고른 지역이 붙은 하한율 90% 공고예요. 이용권 화면과 같은 지역
          기준이에요.
        </li>
        <li>값은 모두 기초금액 대비 %예요. 결과·학교·공고 화면과 같은 공고는 같은 값이에요.</li>
        <li>하한 위 비율과 낙찰 비율에는 유찰과 결과 모름 공고를 넣지 않아요.</li>
        <li>진행 중인 이번 달은 넣지 않아요.</li>
      </ul>
    </details>
  );
}
