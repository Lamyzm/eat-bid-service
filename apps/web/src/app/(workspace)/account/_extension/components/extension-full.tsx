/** @module 책임: 펼친 크롬 확장 칸 — 왼쪽 상태와 추가 단추·그림, 오른쪽 사업장별 연결과 확장이 지키는 일 — 을 그린다. */
'use client';

import Link from 'next/link';

import { EXTENSION_PROMISES } from '@/entities/extension-support/utils/extension-promises';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { useReadiness } from '@/app/(workspace)/account/_hooks/use-account-reads';
import { extensionView } from '../utils/present-extension';
import { AddExtension } from './add-extension';
import { ConnectionTable } from './connection-table';
import { PanelPicture } from './panel-picture';

export default function ExtensionFull() {
  const state = useReadiness();
  switch (state.kind) {
    case 'pending':
      return (
        <TileFull>
          <TileSide>
            <Skeleton className='min-h-0 flex-1 bg-tile-track' />
          </TileSide>
          <TileSheet title='사업장별 연결'>
            <Skeleton className='h-60 w-full' />
          </TileSheet>
        </TileFull>
      );
    case 'failed':
      return (
        <TileFull>
          <TileSide>{null}</TileSide>
          <TileSheet title='사업장별 연결'>
            <ReadFailure subject='연결 상태' onRetry={state.retry} />
          </TileSheet>
        </TileFull>
      );
    case 'ready': {
      const { businesses } = state.value;
      const view = extensionView(businesses);
      return (
        <TileFull>
          <TileSide description='PC의 크롬과 엣지에서 쓸 수 있어요'>
            <TileNumber size='name'>{view.name}</TileNumber>
            <p className='text-body font-semibold text-balance'>{view.guide}</p>
            {view.isConnected ? null : (
              <div className='mt-2'>
                <AddExtension />
              </div>
            )}
            <Link
              href='/help/install'
              className={cn(
                buttonVariants({ variant: 'neutral' }),
                'justify-self-start self-start'
              )}
            >
              사진으로 보기
            </Link>
            <PanelPicture
              connected={view.isConnected}
              className='mt-auto min-h-0 w-full max-w-lg max-lg:hidden'
            />
          </TileSide>
          <TileSheet title='사업장별 연결'>
            <ConnectionTable connections={businesses} />
            <ul aria-label='확장이 지키는 일' className='mx-2.5 mt-6 border-t border-line'>
              {EXTENSION_PROMISES.map((promise) => (
                <li key={promise} className='border-b border-line py-3 text-control font-semibold'>
                  {promise}
                </li>
              ))}
            </ul>
          </TileSheet>
        </TileFull>
      );
    }
  }
}
