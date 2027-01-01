/** @module 책임: 접힌 칸의 누르지 않는 시도 지도를 그린다. 소식이 많은 시도일수록 짙고, 시도마다 이름과 건수를 적는다. */
import { SidoCanvas, SidoShape } from '@/entities/sido-map/components/sido-shape';
import { drawableShapeKeys, unusedShapeKeys } from '@/entities/sido-map/utils/sido-shape-keys';

import type { NewsKind } from '../utils/news';
import type { SidoView } from '../utils/present-regions';
import { SidoFrame, shapeFill } from './sido-frame';
import { SidoLabels } from './sido-labels';

export function SidoPicture({
  sidos,
  counted
}: {
  readonly sidos: readonly SidoView[];
  /** 무엇을 센 건수인가다. */
  readonly counted: NewsKind;
}) {
  return (
    <SidoFrame sidos={sidos} counted={counted} labels={<SidoLabels sidos={sidos} />}>
      <SidoCanvas aria-hidden>
        {unusedShapeKeys(sidos.flatMap(({ shapeKeys }) => shapeKeys)).map((key) => (
          <SidoShape key={key} shapeKey={key} {...shapeFill({ heat: 0 })} />
        ))}
        {sidos.flatMap(({ shapeKeys, heat }) =>
          drawableShapeKeys(shapeKeys).map((key) => (
            <SidoShape key={key} shapeKey={key} {...shapeFill({ heat })} />
          ))
        )}
      </SidoCanvas>
    </SidoFrame>
  );
}
