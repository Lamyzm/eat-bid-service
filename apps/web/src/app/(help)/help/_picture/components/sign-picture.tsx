/**
 * @module 책임: 화면에 뜬 글이 실제로 뜬 모습을 창 그림으로 그린다(#1713). 확장에 뜨는 글은 eaT 옆 패널에, 사이트에 뜨는 글은 그 화면에 그려 사용자가 자기 화면과 견주게 한다.
 */
import { SIGN_SCREENS, type HelpSign } from '@/app/(help)/help/_utils/help-signs';
import { signLook, type SignLook } from '../utils/sign-look';
import { EAT_WINDOW, SITE_WINDOW } from '../utils/window-places';
import { EatDetail } from './eat-page';
import { EatbidPanel, PanelNotice, StateSlab, ValuePanel, WordPanel } from './eatbid-panel';
import { PicturePlayer } from './picture-player';
import { PictureWindow } from './picture-window';
import { SitePage } from './site-page';

/** 확장의 상태 글 옆에는 `도움말` 단추가 함께 있고, 사이트에는 없다. */
function SignSlab({
  title,
  look,
  help
}: {
  readonly title: string;
  readonly look: SignLook;
  readonly help: boolean;
}) {
  switch (look.kind) {
    case 'chip':
      return <ValuePanel chip={look.chip} />;
    case 'word':
      return <WordPanel word={title} note={look.note} />;
    case 'state':
      return <StateSlab title={title} note={look.note} action={look.action} help={help} />;
  }
}

/** 글이 뜬 창이다. `확장 열기`의 단계 그림도 같은 창을 쓴다. */
export function SignWindow({ sign }: { readonly sign: HelpSign }) {
  const {
    title,
    place: { screen }
  } = sign;
  const look = signLook(sign);
  return screen === null ? (
    <PictureWindow
      {...EAT_WINDOW}
      panel={
        <EatbidPanel>
          <SignSlab title={title} look={look} help />
        </EatbidPanel>
      }
    >
      <EatDetail />
    </PictureWindow>
  ) : (
    <PictureWindow {...SITE_WINDOW}>
      <SitePage title={SIGN_SCREENS[screen]}>
        {screen === 'auction' ? <PanelNotice /> : null}
        <SignSlab title={title} look={look} help={false} />
      </SitePage>
    </PictureWindow>
  );
}

export function SignPicture({ sign }: { readonly sign: HelpSign }) {
  const look = signLook(sign);
  const shown = look.kind === 'chip' ? look.chip : sign.title;
  return (
    <PicturePlayer label={`${sign.place.where}에 ‘${shown}’ 글이 뜬 모습`} moves={false}>
      <SignWindow sign={sign} />
    </PicturePlayer>
  );
}
