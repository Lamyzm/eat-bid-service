/** @module 책임: 사업장마다의 값을 색으로만 말하는 그림 곁에 서는 범례다. 목록, 표, 사업장별 목록이 같은 색을 쓴다. */
import { Fragment } from 'react';

import type { Mark } from '../_utils/notice-own';
import './mark-legend.css';

export function MarkLegend({
  marks
}: {
  /** 색과 그 이름이다. 같은 색이라도 숫자로 적는 표에서는 `넣은 값`, 칸으로 세는 목록에서는 `넣음`이다. */
  readonly marks: readonly (readonly [mark: Mark, name: string])[];
}) {
  return (
    <p data-slot='mark-legend'>
      {marks.map(([mark, name]) => (
        <Fragment key={mark}>
          <i data-mark={mark} />
          {name}
        </Fragment>
      ))}
    </p>
  );
}
