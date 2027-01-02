/** @module 책임: 크롬 확장 칸을 판에 놓는다 — 연결 상태, 설치 화면으로 가는 단추 하나, eatbid 패널이 서는 자리의 그림, 펼친 내용 미리 받기. */
'use client';

import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile } from '@/shared/ui/expand-board/lazy-tile';
import {
  TileActions,
  TileCaption,
  TileFigure,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';

import { ReadFace } from '@/app/(workspace)/account/_components/read-face';
import { useReadiness } from '@/app/(workspace)/account/_hooks/use-account-reads';
import { extensionView } from '../utils/present-extension';
import { EXTENSION_TILE } from '../utils/tile';
import { PanelPicture } from './panel-picture';

const ExtensionFull = lazyFull(() => import('./extension-full'));

export function ExtensionTile() {
  const state = useReadiness();
  return (
    <LazyTile {...EXTENSION_TILE} full={ExtensionFull}>
      <ReadFace state={state}>
        {({ businesses }) => {
          const view = extensionView(businesses);
          return (
            <>
              <TileNumber size='name'>{view.name}</TileNumber>
              <TileCaption>{view.caption}</TileCaption>
              <TileFigure>
                {/* 그림은 칸 바닥에 붙는다. 칸의 아래 여백만큼 내리고, 남은 높이를 넘지 않게 폭을 줄인다. */}
                <div
                  className='-mb-4 w-1/2 self-end lg:-mb-5.5 lg:w-3/5 lg:short:-mb-4'
                  style={{ maxWidth: 'calc((100cqh + 1rem) * 1.9)' }}
                >
                  <PanelPicture connected={view.isConnected} className='w-full' />
                </div>
              </TileFigure>
              {/* 단추는 그림 옆 왼쪽 아래에 선다. 그림이 남은 높이를 다 쓰게 흐름에서 뺀다. */}
              {/* 순서 안내와 `크롬에 추가`는 `/help/install`과 펼친 판이 맡아 칸에는 단추 하나만 둔다. 연결된 뒤에도 남겨 새 PC에서 다시 설치할 때 여기서 찾는다(#1630). */}
              <div className='absolute bottom-4 left-4.5 max-w-2/5 lg:bottom-5.5 lg:left-6 lg:short:bottom-4 lg:short:left-4.5'>
                <TileActions>
                  <Link
                    href='/help/install'
                    className={cn(
                      buttonVariants(),
                      view.isConnected
                        ? 'bg-tile-track text-tile-ink hover:bg-tile-track/80'
                        : 'bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
                    )}
                  >
                    {view.isConnected ? '확장 설치' : '확장 설치하기'}
                  </Link>
                </TileActions>
              </div>
            </>
          );
        }}
      </ReadFace>
    </LazyTile>
  );
}
