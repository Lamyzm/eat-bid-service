/**
 * @module 책임: 확장 패널에 뜨는 모습의 조각(패널 머리, 공고 이름, 추천 값 칸)을 그림으로 그린다. 설치 안내의 창 그림과 도움말 글의 그림이
 * 같은 조각을 쓴다(#1596). 크기는 모두 그림 단위 `--u`(그림 원본 1px)로 정해, 그림을 놓는 쪽이 `--u` 하나로 줄이고 키운다.
 *
 * 숫자와 이름은 지어낸 예시다. 실제 공고·업체를 쓰지 않는다.
 */
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

import './figures.css';

/** 사장님이 브라우저에서 누르는 eatbid 단추의 그림이다. 사이트 로고가 아니라 확장 아이콘을 따른다. */
export function ExtensionMark() {
  return (
    <span data-slot='figure-e'>
      <svg viewBox='0 0 24 24' aria-hidden='true'>
        <path d='M7 12.3h9.6a4.8 4.8 0 1 0-1.5 3.5' />
      </svg>
    </span>
  );
}

/** 패널 맨 위 줄이다. `place`를 주면 패널이 아니라 사이트 화면에 뜬 문구라는 뜻이다. */
export function PanelBar({ place }: { readonly place?: string }) {
  return (
    <div data-slot='figure-bar'>
      {place === undefined ? <ExtensionMark /> : null}
      <b>eatbid</b>
      {place === undefined ? <Icons.close aria-hidden='true' /> : <span>{place}</span>}
    </div>
  );
}

export function PanelNotice() {
  return (
    <div data-slot='figure-notice'>
      <b>예시중학교</b>
      <span>육류, 기초금액 3,960,000원</span>
    </div>
  );
}

/** 추천 값 칸의 틀이다. 이용권이 없을 때는 값 자리에 큰 글자가 선다. */
export function RecommendationSlab({
  chip,
  value,
  note,
  actions,
  word = false
}: {
  readonly chip?: ReactNode;
  readonly value: ReactNode;
  readonly note: string;
  readonly actions: ReactNode;
  /** 값이 아니라 글자를 크게 보일 때 켠다. */
  readonly word?: boolean;
}) {
  return (
    <div data-slot='figure-slab' data-tone='blue'>
      <div data-slot='figure-firm'>
        <b>예시푸드</b> eatbid 추천
        {chip === undefined ? null : <span data-slot='figure-chip'>{chip}</span>}
      </div>
      <div data-slot='figure-value' data-word={word ? '' : undefined}>
        {value}
      </div>
      <div data-slot='figure-won'>{note}</div>
      <div data-slot='figure-actions'>{actions}</div>
    </div>
  );
}

export function ValueSlab({ chip }: { readonly chip?: ReactNode }) {
  return (
    <RecommendationSlab
      chip={chip}
      value='88.463%'
      note='3,503,135원'
      actions={
        <>
          <span data-slot='figure-button' data-look='white'>
            예시푸드 금액 칸에 넣기
          </span>
          <span data-slot='figure-button' data-look='line'>
            금액 복사
          </span>
        </>
      }
    />
  );
}
