/**
 * @module 책임: 화면에 뜬 문구를 그 자리째로 그린다. 패널에 뜨면 패널 틀, 사이트 화면에 뜨면 화면 이름을 달고, 누를 단추가 있으면 테를 두른다.
 * 사장님이 자기 화면과 눈으로 견주어 맞는 글을 열었는지 안다(#1596).
 */
import {
  PanelBar,
  PanelNotice,
  RecommendationSlab,
  ValueSlab
} from '@/entities/extension-support/components/panel-picture';

import type { HelpSign } from '../utils/help-groups';
import { helpLook } from '../utils/help-look';

import { HelpName } from './help-name';

import './help-picture.css';

function StateSlab({
  sign,
  note,
  action,
  inPanel
}: {
  readonly sign: string | null;
  readonly note: string | null;
  readonly action: string | null;
  readonly inPanel: boolean;
}) {
  return (
    <div data-slot='figure-slab'>
      <p data-slot='help-sign'>
        <HelpName name={sign} />
      </p>
      <p data-slot='help-sign-note'>{note}</p>
      {inPanel || action !== null ? (
        <div data-slot='figure-actions'>
          {action === null ? null : (
            <span data-slot='figure-button' data-look='ink' data-press=''>
              {action}
            </span>
          )}
          {inPanel ? (
            <span
              data-slot='figure-button'
              data-look='paper'
              data-wide={action === null ? '' : undefined}
            >
              도움말
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PictureBody({ sign }: { readonly sign: HelpSign }) {
  const look = helpLook(sign);
  switch (look.kind) {
    case 'value':
      return (
        <>
          <PanelNotice />
          <ValueSlab chip={<HelpName name={sign.sign} />} />
        </>
      );
    case 'word':
      return (
        <>
          <PanelNotice />
          <RecommendationSlab
            word
            value={<HelpName name={sign.sign} />}
            note={look.note ?? ''}
            actions={
              <span data-slot='figure-button' data-look='line' data-wide=''>
                도움말
              </span>
            }
          />
        </>
      );
    case 'state':
      return (
        <StateSlab
          sign={sign.sign}
          note={look.note}
          action={look.action}
          inPanel={look.screen === null}
        />
      );
  }
}

export function HelpPicture({ sign }: { readonly sign: HelpSign }) {
  const look = helpLook(sign);
  const screen = look.kind === 'state' ? look.screen : null;
  return (
    <div
      data-slot='help-picture'
      data-site={screen === null ? undefined : ''}
      role='img'
      aria-label={`${sign.sign ?? '만료일'} 표시가 뜬 모습`}
    >
      <PanelBar place={screen ?? undefined} />
      <div data-slot='help-picture-body'>
        <PictureBody sign={sign} />
      </div>
    </div>
  );
}
