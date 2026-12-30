/** @module 책임: 키보드로 들어온 사람이 머리와 메뉴를 건너 본문으로 바로 가는 첫 링크를 그린다. 업무·운영·공개 셸이 함께 쓴다. */

/** 초점을 받을 때만 보인다. `not-sr-only`가 안쪽 여백까지 되돌리므로 여백도 `focus:`로 준다. */
export function SkipLink() {
  return (
    <a
      href='#main-content'
      className='sr-only rounded-control bg-panel text-label font-semibold focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring'
    >
      본문으로 건너뛰기
    </a>
  );
}
