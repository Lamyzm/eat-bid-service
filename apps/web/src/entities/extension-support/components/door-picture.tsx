/**
 * @module 책임: 확장이 eaT 공고 상세 오른쪽에 그리는 `eatbid 열기` 단추의 그림을 소유한다. 모양과 비율은 확장의 `panel-door-view.ts`를 따르고, 설치 안내와
 * 사용 설명서가 같은 그림을 쓴다(#1633). 크기는 72×106이고, 놓는 쪽이 자리와 그림 단위 `--u`를 정한다.
 */
import './door-picture.css';

export function DoorPicture() {
  return (
    <span data-slot='figure-door'>
      <i data-slot='figure-door-close'>
        <svg viewBox='0 0 12 12'>
          <path d='M2.5 2.5l7 7M9.5 2.5l-7 7' />
        </svg>
      </i>
      <svg viewBox='0 0 96 96' data-slot='figure-door-mark'>
        <rect width='96' height='96' rx='22' />
        <path d='M27 49 H69 A21 21 0 1 0 62.85 63.85' />
      </svg>
      <span>eatbid</span>
      <span>열기</span>
    </span>
  );
}
