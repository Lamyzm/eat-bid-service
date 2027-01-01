/**
 * @module 책임: 도움말의 `#install` 화면에 설치 안내를 넣고, 안내의 앞뒤 끝을 도움말 첫 화면으로 잇는다(#1596).
 */
'use client';

import { HELP_GUIDE_ANCHORS } from '@eatbid/state-words';

import { InstallWalk } from '@/entities/extension-support/components/install-walk';
import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { HELP_HOME_ID } from '../utils/help-place';

import { HelpPick, HelpScreen, useHelpSelection } from './help-selection';

const ID = HELP_GUIDE_ANCHORS.install;
const TITLE_ID = `${ID}-title`;

export function HelpInstall() {
  const { place, picksOf } = useHelpSelection();
  const picks = picksOf(ID);
  return (
    <HelpScreen id={ID} labelledBy={TITLE_ID}>
      <InstallWalk
        // 다시 고르면 1번부터 보인다. 링크로 들어왔으면 PC로 가라는 안내를 첫 화면에서 이미 봤다.
        key={picks}
        titleId={TITLE_ID}
        active={place?.screen === ID}
        photosFirst={picks > 0}
        back={
          <HelpPick
            to={HELP_HOME_ID}
            data-slot='guide-button'
            data-look='white'
            className={buttonVariants()}
          >
            <Icons.chevronLeft aria-hidden='true' />
            도움말
          </HelpPick>
        }
        done={
          <HelpPick
            to={HELP_HOME_ID}
            data-slot='guide-button'
            data-look='ink'
            className={buttonVariants()}
          >
            도움말로
          </HelpPick>
        }
      />
    </HelpScreen>
  );
}
