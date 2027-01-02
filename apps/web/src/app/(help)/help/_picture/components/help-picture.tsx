/**
 * @module 책임: 글의 그림 이름(`HelpPictureName`)마다 창 그림과 그 이름을 짝지어 그린다(#1713). 그림마다 누를 곳이 하나이고, 누르면 바뀌는 그림만 움직인다.
 */
import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import type { ReactNode } from 'react';

import type { HelpPictureName } from '@/app/(help)/help/_utils/help-article';
import { EXAMPLE } from '../utils/example-notice';
import { EAT_WINDOW, SITE_WINDOW, STORE_WINDOW } from '../utils/window-places';
import { Door, EatDetail, EatList } from './eat-page';
import { EatbidPanel, StateSlab, ValuePanel } from './eatbid-panel';
import { ExtensionIcon, From, Hit, Until } from './picture-parts';
import { PicturePlayer } from './picture-player';
import { PictureWindow, PuzzleIcon } from './picture-window';
import { BeginPage, LoginPage, RegisterPage } from './site-page';
import { ConfirmPop, ExtensionListPop, StorePage } from './store-page';

const SIGN_IN = {
  title: customerStateCopy('eatbid.sign-in').title,
  action: CUSTOMER_STATES['eatbid.sign-in'].actions[0]?.label ?? null
};

interface HelpScene {
  /** 그림을 보지 못하는 사람에게 읽히는 이름이다. */
  readonly label: string;
  readonly moves: boolean;
  readonly picture: ReactNode;
}

const markHit = (still: boolean) => (
  <Hit place='mark' still={still}>
    <ExtensionIcon />
  </Hit>
);

const SCENES: Readonly<Record<HelpPictureName, HelpScene>> = {
  login: {
    label: 'eatbid 로그인 화면에서 Google로 로그인을 누르면 Google로 넘어가는 모습',
    moves: true,
    picture: (
      <PictureWindow {...SITE_WINDOW} mark={null}>
        <LoginPage />
      </PictureWindow>
    )
  },
  begin: {
    label: '처음 로그인한 화면에서 시작하기를 누르면 내 계정이 열리는 모습',
    moves: true,
    picture: (
      <PictureWindow {...SITE_WINDOW} mark={null}>
        <BeginPage />
      </PictureWindow>
    )
  },
  register: {
    label: `사업자등록번호를 적고 사업장 추가를 누르면 ${EXAMPLE.firm}가 등록되는 모습`,
    moves: true,
    picture: (
      <PictureWindow {...SITE_WINDOW} mark={null}>
        <RegisterPage />
      </PictureWindow>
    )
  },
  store: {
    label: '크롬 웹 스토어에서 Chrome에 추가를 누르면 확인 창이 뜨는 모습',
    moves: true,
    picture: (
      <PictureWindow {...STORE_WINDOW} mark={null} over={<ConfirmPop hit={false} />}>
        <StorePage step='add' />
      </PictureWindow>
    )
  },
  confirm: {
    label: '확인 창에서 취소 왼쪽의 확장 프로그램 추가를 누르면 설치되는 모습',
    moves: true,
    picture: (
      <PictureWindow {...STORE_WINDOW} mark={null} over={<ConfirmPop hit />}>
        <StorePage step='adding' />
      </PictureWindow>
    )
  },
  puzzle: {
    label: '주소창 오른쪽의 퍼즐 모양 단추를 누르면 확장 목록이 뜨는 모습',
    moves: true,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        mark={null}
        puzzle={
          <Hit place='puzzle'>
            <PuzzleIcon />
          </Hit>
        }
        over={<ExtensionListPop hit={false} />}
      >
        <EatList still />
      </PictureWindow>
    )
  },
  pin: {
    label: '확장 목록에서 eatbid 옆 압정을 누르면 주소창 오른쪽에 파란 e 단추가 생기는 모습',
    moves: true,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        mark={
          <span data-from=''>
            <ExtensionIcon />
          </span>
        }
        over={<ExtensionListPop hit />}
      >
        <EatList still />
      </PictureWindow>
    )
  },
  mark: {
    label: '주소창 오른쪽에 파란 e 단추가 보이는 모습',
    moves: false,
    picture: (
      <PictureWindow {...EAT_WINDOW} mark={markHit(true)}>
        <EatList still />
      </PictureWindow>
    )
  },
  'mark-open': {
    label: '주소창 오른쪽의 파란 e 단추를 누르면 공고 옆에 eatbid가 열리는 모습',
    moves: true,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        mark={markHit(false)}
        panel={
          <EatbidPanel opens>
            <ValuePanel />
          </EatbidPanel>
        }
      >
        <EatDetail />
      </PictureWindow>
    )
  },
  'eat-list': {
    label: `eaT 공고 목록에서 ${EXAMPLE.school} 공고를 누르면 공고 상세 화면이 열리는 모습`,
    moves: true,
    picture: (
      <PictureWindow {...EAT_WINDOW}>
        <Until>
          <EatList />
        </Until>
        <From>
          <EatDetail />
          <Door />
        </From>
      </PictureWindow>
    )
  },
  'eat-door': {
    label: `eaT 공고 상세 화면 오른쪽의 eatbid 열기를 누르면 옆에 ${EXAMPLE.firm}의 eatbid 추천이 나오는 모습`,
    moves: true,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        panel={
          <EatbidPanel opens>
            <ValuePanel />
          </EatbidPanel>
        }
      >
        <EatDetail />
        <div data-until=''>
          <Door hit />
        </div>
      </PictureWindow>
    )
  },
  'eat-fill': {
    label: `금액 칸에 넣기를 누르면 왼쪽 eaT 입찰금액 칸에 ${EXAMPLE.amount}원이 들어가는 모습`,
    moves: true,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        panel={
          <EatbidPanel>
            <ValuePanel hit />
          </EatbidPanel>
        }
      >
        <EatDetail amount='filling' />
      </PictureWindow>
    )
  },
  'eat-amount': {
    label: `eaT 입찰금액 칸에 ${EXAMPLE.amount}원이 들어가 있는 모습`,
    moves: false,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        panel={
          <EatbidPanel>
            <ValuePanel />
          </EatbidPanel>
        }
      >
        <EatDetail amount='filled' />
      </PictureWindow>
    )
  },
  'eatbid-sign-in': {
    label: '공고 옆에 열린 eatbid에서 eatbid 로그인을 누르는 모습',
    moves: false,
    picture: (
      <PictureWindow
        {...EAT_WINDOW}
        panel={
          <EatbidPanel>
            <StateSlab title={SIGN_IN.title} note={null} action={SIGN_IN.action} help />
          </EatbidPanel>
        }
      >
        <EatDetail />
      </PictureWindow>
    )
  }
};

export function HelpPicture({ name }: { readonly name: HelpPictureName }) {
  const { label, moves, picture } = SCENES[name];
  return (
    <PicturePlayer label={label} moves={moves}>
      {picture}
    </PicturePlayer>
  );
}
