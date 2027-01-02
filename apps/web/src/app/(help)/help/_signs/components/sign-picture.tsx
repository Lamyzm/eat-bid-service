/**
 * @module 책임: 화면에 뜬 글이 실제로 뜬 모습을 창 그림으로 그린다(#1713). 확장에 뜨는 글은 eaT 옆 패널에, 사이트에 뜨는 글은 그 화면에 그려 사용자가 자기 화면과 견주게 한다.
 */
import { EatDetail } from '@/app/(help)/help/_picture/components/eat-page';
import {
  EatbidPanel,
  PanelNotice,
  StateSlab,
  ValuePanel,
  WordPanel
} from '@/app/(help)/help/_picture/components/eatbid-panel';
import { PicturePlayer } from '@/app/(help)/help/_picture/components/picture-player';
import { PictureWindow } from '@/app/(help)/help/_picture/components/picture-window';
import { SitePage } from '@/app/(help)/help/_picture/components/site-page';
import type { HelpSign } from '@/app/(help)/help/_utils/help-signs';
import { signLook, type SignLook } from '../utils/sign-look';

function SignPanel({ sign, look }: { readonly sign: HelpSign; readonly look: SignLook }) {
  switch (look.kind) {
    case 'chip':
      return <ValuePanel chip={look.chip} />;
    case 'word':
      return <WordPanel word={sign.title} note={look.note} />;
    case 'state':
      return <StateSlab title={sign.title} note={look.note} action={look.action} help />;
  }
}

export function SignPicture({ sign }: { readonly sign: HelpSign }) {
  const look = signLook(sign);
  return (
    <PicturePlayer label={`${sign.where}에 ‘${sign.title}’ 글이 뜬 모습`} moves={false}>
      {look.kind === 'state' && look.screen !== null ? (
        <PictureWindow tab='eatbid' address='eatbid.net'>
          <SitePage title={look.screen}>
            {look.screen === '공고 상세' ? <PanelNotice /> : null}
            <StateSlab title={sign.title} note={look.note} action={look.action} help={false} />
          </SitePage>
        </PictureWindow>
      ) : (
        <PictureWindow
          tab='eaT'
          address='ns.eat.co.kr'
          panel={
            <EatbidPanel>
              <SignPanel sign={sign} look={look} />
            </EatbidPanel>
          }
        >
          <EatDetail />
        </PictureWindow>
      )}
    </PicturePlayer>
  );
}
