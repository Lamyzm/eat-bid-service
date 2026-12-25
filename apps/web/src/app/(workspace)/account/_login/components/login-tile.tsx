/** @module 책임: 로그인과 연락처 칸을 판에 놓는다 — 로그인한 구글 계정과 연락받을 번호, 펼친 내용 미리 받기. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile } from '@/shared/ui/expand-board/lazy-tile';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { useContactPhone } from '@/app/(workspace)/account/_hooks/use-contact-phone';
import { phoneText } from '@/app/(workspace)/account/_utils/contact-phone-input';
import { LOGIN_TILE } from '../utils/tile';

const LoginFull = lazyFull(() => import('./login-full'));

export function LoginTile() {
  const { accountLabel } = useAccountScope();
  const phone = useContactPhone();
  return (
    <LazyTile {...LOGIN_TILE} full={LoginFull}>
      <TileNumber size='name'>구글 계정</TileNumber>
      {accountLabel === null ? null : <TileCaption>{accountLabel}</TileCaption>}
      <TileFigure>
        <dl className='flex items-baseline justify-between gap-3 border-t border-tile-line pt-3 text-control font-semibold'>
          <dt>연락받을 번호</dt>
          <dd className='font-bold tabular-nums'>
            {phone.kind === 'ready' ? phoneText(phone.value.phoneNumber) : '–'}
          </dd>
        </dl>
      </TileFigure>
    </LazyTile>
  );
}
