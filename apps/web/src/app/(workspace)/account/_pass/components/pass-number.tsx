/** @module 책임: 이용권의 남은 날이나 `없음`·`만료`를 큰 글자로 그린다. 접은 칸과 펼친 칸이 같은 것을 쓴다. */
import { TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { PassView } from '../utils/present-pass';

export function PassNumber({ view }: { readonly view: PassView }) {
  switch (view.kind) {
    case 'days':
      return (
        <TileNumber still unit='일'>
          {view.daysLeft}
        </TileNumber>
      );
    case 'word':
      return <TileNumber size='name'>{view.word}</TileNumber>;
  }
}
