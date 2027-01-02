/** @module 책임: 접힌 `참가 제한 지역` — 지금 고른 지역의 이름과 시도마다의 건수를 짙기로 보인 작은 지도 — 을 그린다. */
import { SidoCanvas, SidoShape } from '@/entities/sido-map/components/sido-shape';
import { drawableShapeKeys, unusedShapeKeys } from '@/entities/sido-map/utils/sido-shape-keys';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { areaFaceName, sidoHeats } from '../utils/present-area-face';
import './area.css';

export function AreaFace({ summary }: { readonly summary: NoticeSummary }) {
  const sidos = sidoHeats(summary.facets.eligibilitySidos);
  return (
    <>
      <TileNumber size='name'>{areaFaceName(summary.areas)}</TileNumber>
      <TileFigure>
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
      </TileFigure>
    </>
  );
}
