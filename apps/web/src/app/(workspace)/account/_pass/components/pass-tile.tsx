/** @module 책임: 이용권 칸을 판에 놓는다 — 남은 날과 만료일, 문의 전화, 펼친 내용 미리 받기. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile } from '@/shared/ui/expand-board/lazy-tile';
import { TileCaption, TileFigure } from '@/shared/ui/expand-board/tile-face';

import { ContactLine } from '@/app/(workspace)/account/_components/contact-line';
import { ReadFace } from '@/app/(workspace)/account/_components/read-face';
import { useReadiness } from '@/app/(workspace)/account/_hooks/use-account-reads';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { passView } from '../utils/present-pass';
import { PASS_TILE } from '../utils/tile';
import { PassNumber } from './pass-number';

// 펼친 내용은 나중에 받는다. 그때 높이가 바뀌지 않도록 칸과 함께 먼저 받는다.
import './pass-full.css';

const PassFull = lazyFull(() => import('./pass-full'));

export function PassTile() {
  const state = useReadiness();
  const { today } = useAccountScope();
  return (
    <LazyTile {...PASS_TILE} full={PassFull}>
      <ReadFace state={state}>
        {({ pass }) => {
          const view = passView(pass, today);
          return (
            <>
              <PassNumber view={view} />
              <TileCaption>{view.caption}</TileCaption>
              <TileFigure>
                <ContactLine />
              </TileFigure>
            </>
          );
        }}
      </ReadFace>
    </LazyTile>
  );
}
