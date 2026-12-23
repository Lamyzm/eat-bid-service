/** @module 책임: 상태 판의 칸들이 함께 쓰는 펼친 모습 표본(왼쪽 설명과 열두 줄 자료)을 그린다. */
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';

const ROWS = Array.from({ length: 12 }, (_, index) => index + 1);

export default function SampleFull({ firm }: { readonly firm?: string }) {
  return (
    <TileFull>
      <TileSide>
        {firm === undefined ? null : <TileNumber size='name'>{firm}</TileNumber>}
        <TileNumber unit='건'>12</TileNumber>
      </TileSide>
      <TileSheet title='공고' description={`${ROWS.length}건`}>
        <ol>
          {ROWS.map((row) => (
            <SheetRow key={row} name={`${row}번째 공고`} value={`${row}건`} detail={null} />
          ))}
        </ol>
      </TileSheet>
    </TileFull>
  );
}
