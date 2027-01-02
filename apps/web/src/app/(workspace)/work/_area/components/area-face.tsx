/** @module 책임: 접힌 `참가 제한 지역` — 지금 고른 지역의 이름과 그 시도의 시군구 타일이나 전국 지도 — 을 그린다. */
import type { CSSProperties } from 'react';

import { SidoCanvas, SidoShape } from '@/entities/sido-map/components/sido-shape';
import { drawableShapeKeys, unusedShapeKeys } from '@/entities/sido-map/utils/sido-shape-keys';
import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { areaFaceName, areaPicture, type AreaPicture } from '../utils/present-area-face';
import './area.css';

export function AreaFace({ summary }: { readonly summary: NoticeSummary }) {
  return (
    <>
      <TileNumber size='name'>{areaFaceName(summary.areas)}</TileNumber>
      <TileFigure>
        <Picture picture={areaPicture(summary)} />
      </TileFigure>
    </>
  );
}

function Picture({ picture }: { readonly picture: AreaPicture }) {
  switch (picture.kind) {
    case 'nation':
      return <NationPicture sidos={picture.sidos} />;
    case 'sido':
      return <SidoPicture picture={picture} />;
  }
}

function SidoPicture({
  picture: { columns, rows, isWhole, seats }
}: {
  readonly picture: Extract<AreaPicture, { kind: 'sido' }>;
}) {
  return (
    <ol
      aria-hidden
      data-slot='area-seats'
      data-whole={isWhole || undefined}
      style={{ '--columns': columns, '--rows': rows } as CSSProperties}
    >
      {seats.map(({ code, seat, count }) => (
        <li
          key={code}
          data-lit={count !== null || undefined}
          style={{ gridArea: `${seat.row} / ${seat.column}` }}
        >
          {count === null ? null : <b>{groupDigits(count)}</b>}
        </li>
      ))}
    </ol>
  );
}

function NationPicture({
  sidos
}: {
  readonly sidos: Extract<AreaPicture, { kind: 'nation' }>['sidos'];
}) {
  return (
    <SidoCanvas aria-hidden data-slot='area-picture'>
      {unusedShapeKeys(sidos.flatMap(({ shapeKeys }) => shapeKeys)).map((key) => (
        <SidoShape key={key} shapeKey={key} className='fill-tile-mark' fillOpacity={0.16} />
      ))}
      {sidos.flatMap(({ id, shapeKeys, opacity }) =>
        drawableShapeKeys(shapeKeys).map((key) => (
          <SidoShape
            key={`${id}-${key}`}
            shapeKey={key}
            className='fill-tile-mark'
            fillOpacity={opacity}
          />
        ))
      )}
    </SidoCanvas>
  );
}
