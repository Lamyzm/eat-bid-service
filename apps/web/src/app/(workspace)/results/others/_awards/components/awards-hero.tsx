/**
 * @module 책임: 결과 `내 지역 다른 공고` 판의 주인공 — `지난 30일 낙찰` 이름표 → 32 답 숫자 → 내 지역 한 줄, 옛 코드 지역 한 줄 — 을 그린다
 * (시안 R3 `drawOthers` `.hero`). 옛 코드만 가진 사업장이면 숫자 자리에 `–`가 선다(0건이라 말하지 않는다).
 */
export function AwardsHero({
  label,
  total,
  areas,
  legacy
}: {
  /** `지난 30일 낙찰` 또는 `양산축산 · 지난 30일 낙찰`. */
  readonly label: string;
  /** 답 숫자 `426건`. 셀 지역이 없으면 null이다. */
  readonly total: string | null;
  readonly areas: string | null;
  readonly legacy: string | null;
}) {
  return (
    <div className='px-5 pt-5 pb-1 max-sm:px-4 max-sm:pt-4'>
      <h2 id='others-hero' className='text-label font-normal text-ink-3'>
        {label}
      </h2>
      <p className='mt-0.5 text-value leading-tight font-bold tracking-tight tabular-nums'>
        {total ?? (
          <>
            <span aria-hidden='true'>–</span>
            <span className='sr-only'>셀 지역 없음</span>
          </>
        )}
      </p>
      {areas === null ? null : (
        <p className='mt-1 text-label text-ink-2'>
          <span className='whitespace-nowrap'>참가제한지역 {areas}</span>
          <span aria-hidden='true'> · </span>
          <span className='whitespace-nowrap'>내가 안 넣은 공고</span>
        </p>
      )}
      {legacy === null ? null : (
        <p className='mt-1 text-label text-ink-3'>{legacy}는 지금 eaT 공고에 쓰이지 않아요</p>
      )}
    </div>
  );
}
