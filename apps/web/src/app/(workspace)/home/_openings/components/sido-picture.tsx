/** @module 책임: 누르지 않는 시도 지도 — 개찰이 많은 시도일수록 짙은 그림 — 를 그린다. 기본 칸과 쉬는 날의 펼친 칸이 쓴다. */
import { SidoCanvas, SidoShape } from '@/entities/sido-map/components/sido-shape';
import { drawableShapeKeys, unusedShapeKeys } from '@/entities/sido-map/utils/sido-shape-keys';

import type { SidoCount } from '../utils/present-openings';
import { REST_FILL, STEP_FILL } from '../utils/sido-fill';

/** 건수는 옆의 목록과 큰 숫자가 말하므로 읽기 도구에는 숨긴다. */
export function SidoPicture({ sidos }: { readonly sidos: readonly SidoCount[] }) {
  return (
    <SidoCanvas aria-hidden preserveAspectRatio='xMaxYMax meet'>
      {unusedShapeKeys(sidos.flatMap(({ shapeKeys }) => shapeKeys)).map((key) => (
        <SidoShape key={key} shapeKey={key} className={REST_FILL} />
      ))}
      {sidos.flatMap(({ shapeKeys, step }) =>
        drawableShapeKeys(shapeKeys).map((key) => (
          <SidoShape key={key} shapeKey={key} className={STEP_FILL[step]} />
        ))
      )}
    </SidoCanvas>
  );
}
