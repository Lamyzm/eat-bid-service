/**
 * @module 책임: 도움말 첫 화면의 두 칸 — 확장 설치로 가는 파란 칸과 문구를 찾는 회색 칸 — 을 배치한다. 확장은 PC에서만 추가하므로 휴대폰에는
 * 파란 칸 대신 PC로 가라는 안내를 둔다(#1596).
 */
import type { ReactNode } from 'react';

import { HELP_GUIDE_ANCHORS } from '@eatbid/state-words';

import { EatWindow } from '@/entities/extension-support/components/eat-window';
import { InstallOnPc } from '@/entities/extension-support/components/install-on-pc';
import { Icons } from '@/shared/ui/icons';

import { HELP_INSTALL_TITLE } from '../utils/help-groups';
import { HELP_FIND_ID } from '../utils/help-place';

import { HelpPick } from './help-selection';

import './help-home.css';

export function HelpHome({
  titleId,
  children
}: {
  readonly titleId: string;
  /** 찾기 칸과 목록이다. */
  readonly children: ReactNode;
}) {
  const findTitleId = `${HELP_FIND_ID}-title`;
  return (
    <div data-slot='help-home'>
      <h1 id={titleId} className='sr-only'>
        도움말
      </h1>
      <HelpPick to={HELP_GUIDE_ANCHORS.install} data-slot='help-install'>
        <h2>{HELP_INSTALL_TITLE}</h2>
        <p>eaT 공고 옆에 eatbid 추천값이 나와요</p>
        <span data-slot='help-install-button'>사진 보며 설치하기</span>
        <EatWindow />
      </HelpPick>
      <div data-slot='help-on-phone'>
        <InstallOnPc
          photos={
            <HelpPick to={HELP_GUIDE_ANCHORS.install} data-slot='install-photos'>
              사진으로 순서 보기
              <Icons.chevronRight aria-hidden='true' />
            </HelpPick>
          }
        />
      </div>
      <section id={HELP_FIND_ID} data-slot='help-find' aria-labelledby={findTitleId} tabIndex={-1}>
        <h2 id={findTitleId}>화면에 뜬 문구 찾기</h2>
        {children}
      </section>
    </div>
  );
}
