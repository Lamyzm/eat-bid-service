/**
 * @module 책임: 미리보기에서 숫자 카드 이름표 앞에 세울 eatbid 표지 자리를 시안 `.ebmark` 크기로 흉내 낸다. 실제 표지 부품은 홈 화면(#1179)이
 * 짓고 결과(#1180)가 entities로 올린다 — 여기 것은 미리보기 밖에서 쓰지 않는다.
 */
export function PreviewEatbidMark() {
  return (
    <span
      aria-hidden
      className='inline-grid size-3.5 place-items-center rounded-badge bg-brand-strong align-[-1px]'
    >
      <span className='size-1.5 rounded-full bg-on-brand' />
    </span>
  );
}
