/** @module 책임: 수집이 늦어 아직 읽지 못한 건수의 자리에 `–`를 쓴다. 읽기 도구에는 `건수 모름`으로 읽힌다. */
export function UnreadCount() {
  return (
    <>
      <span aria-hidden>–</span>
      <span className='sr-only'>건수 모름</span>
    </>
  );
}
