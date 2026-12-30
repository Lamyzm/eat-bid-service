/** @module 책임: `eatbid 값이었다면 낙찰` 칸을 판에 놓는다. 견줄 값이 있는 기간에만 펼친다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/results/_components/read-face';
import { WideWait } from '@/app/(workspace)/results/_components/wide-full';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { useMethodWins } from '@/app/(workspace)/results/_hooks/use-method-wins';
import { modelView } from '../utils/present-model';
import { MODEL_TILE } from '../utils/tile';
import { ModelFace } from './model-face';

const ModelFull = lazyFull(() => import('./model-full'));

export function ModelTile() {
  const state = useMethodWins();
  const { method, sole } = useMethod();
  const methods = state.kind === 'ready' ? state.value.methods : null;
  const figures = methods?.find((entry) => entry.method === method)?.figures;
  return (
    <BoardTile
      {...MODEL_TILE}
      onIntent={ModelFull.preload}
      full={
        state.kind === 'pending' || (figures !== undefined && figures.compared > 0) ? (
          <WideWait layout='trio'>
            <ModelFull methods={methods} figures={figures ?? null} />
          </WideWait>
        ) : null
      }
    >
      <ReadFace state={state}>
        {(response) => <ModelFace view={modelView(response, { method, sole })} />}
      </ReadFace>
    </BoardTile>
  );
}
