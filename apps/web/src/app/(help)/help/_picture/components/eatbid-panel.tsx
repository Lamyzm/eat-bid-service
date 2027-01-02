/**
 * @module 책임: 그림 속 eatbid 확장 패널을 그린다(#1713). 추천 값이 나온 모습과 글이 뜬 모습이 같은 틀에 선다. 숫자와 이름은 지어낸 예시다.
 */
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

import { ExtensionIcon, Hit } from './picture-parts';
import './eatbid-panel.css';

/** `opens`를 켜면 누른 뒤에 옆에서 열린다. */
export function EatbidPanel({
  opens = false,
  children
}: {
  readonly opens?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='eatbid-panel' data-opens={opens ? '' : undefined}>
      <div>
        <p data-slot='panel-bar'>
          <ExtensionIcon />
          <b>eatbid</b>
          <Icons.close />
        </p>
        {children}
      </div>
    </div>
  );
}

export function PanelNotice() {
  return (
    <p data-slot='panel-notice'>
      <b>예시중학교</b>
      <span>육류, 기초금액 3,960,000원</span>
    </p>
  );
}

function RecommendationSlab({
  chip,
  children
}: {
  readonly chip?: string;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='panel-slab' data-tone='blue'>
      <p data-slot='panel-firm'>
        <b>예시푸드</b> eatbid 추천
        {chip === undefined ? null : <span>{chip}</span>}
      </p>
      {children}
    </div>
  );
}

const FillButton = () => (
  <span data-slot='panel-button' data-look='fill'>
    <span>
      <b>예시푸드</b> <b>금액 칸에 넣기</b>
    </span>
  </span>
);

/** 추천 값이 나온 모습이다. `hit`을 켜면 `금액 칸에 넣기`가 누를 차례다. */
export function ValuePanel({
  hit = false,
  chip
}: {
  readonly hit?: boolean;
  readonly chip?: string;
}) {
  return (
    <>
      <PanelNotice />
      <RecommendationSlab chip={chip}>
        <p data-slot='panel-value'>88.463%</p>
        <p data-slot='panel-won'>3,503,135원</p>
        {hit ? (
          <Hit place='fill'>
            <FillButton />
          </Hit>
        ) : (
          <FillButton />
        )}
      </RecommendationSlab>
    </>
  );
}

/** 값 자리에 글이 크게 선 모습이다. */
export function WordPanel({ word, note }: { readonly word: string; readonly note: string }) {
  return (
    <>
      <PanelNotice />
      <RecommendationSlab>
        <p data-slot='panel-word'>{word}</p>
        <p data-slot='panel-won'>{note}</p>
        <span data-slot='panel-button' data-look='line'>
          도움말
        </span>
      </RecommendationSlab>
    </>
  );
}

/** 상태 글과 누를 단추가 선 칸이다. 확장 패널과 사이트 화면이 같은 꼴을 쓴다. */
export function StateSlab({
  title,
  note,
  action,
  help
}: {
  readonly title: string;
  readonly note: string | null;
  /** 누를 단추의 글이다. */
  readonly action: string | null;
  /** 확장에는 `도움말` 단추가 함께 있다. */
  readonly help: boolean;
}) {
  return (
    <div data-slot='panel-slab'>
      <p data-slot='panel-state'>{title}</p>
      {note === null ? null : <p>{note}</p>}
      {action === null && !help ? null : (
        <div data-slot='panel-actions'>
          {action === null ? null : (
            <Hit place='action' still>
              <span data-slot='panel-button' data-look='ink'>
                {action}
              </span>
            </Hit>
          )}
          {help ? (
            <span data-slot='panel-button' data-look='paper'>
              도움말
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
