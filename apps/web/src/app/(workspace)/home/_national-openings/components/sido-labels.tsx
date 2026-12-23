/**
 * @module 책임: 큰 지도 위에 시도 이름과 건수를 붙인다. 이름표가 작은 시도의 도형을 가리므로, 고르는 지도에서는 이름표를 눌러도 그 시도가 골라지고 고른 표시도 이름표에
 * 함께 선다.
 */
import type { MouseEvent } from 'react';

import type { SidoCount } from '../utils/present-openings';
import { citySidoAt, sidoLabels } from '../utils/sido-labels';

/** 누른 자리에 있는 도형의 id다. 위에 그린 것부터다. */
function shapesAt({ clientX, clientY }: MouseEvent): readonly string[] {
  return document
    .elementsFromPoint(clientX, clientY)
    .flatMap((element) => element.getAttribute('data-shape') ?? []);
}

export function SidoLabels({
  sidos,
  picked = null,
  focused = null,
  onPress
}: {
  readonly sidos: readonly SidoCount[];
  /** 고른 시도다. 이름표를 뒤집어 칠할 뿐 자리는 옮기지 않는다. */
  readonly picked?: string | null;
  /** 키보드 초점이 있는 시도다. 도형의 초점 고리는 이름표에 가릴 수 있어 이름표에도 그린다. */
  readonly focused?: string | null;
  /** 고르는 지도일 때만 준다. */
  readonly onPress?: (sido: string) => void;
}) {
  return (
    // 이름과 건수는 지도 단추나 옆의 목록이 이미 말한다. 이름표를 누르는 것은 마우스와 손가락의 지름길이고 키보드는 지도 단추를 쓴다.
    <div aria-hidden data-slot='openings-map-labels' data-pickable={onPress ? '' : undefined}>
      {sidoLabels(sidos).map(({ id, name, count, left, top, major, fits }) => (
        <span
          key={id}
          role='presentation'
          data-major={major || undefined}
          data-picked={id === picked || undefined}
          data-focused={id === focused || undefined}
          data-fits={fits.join(' ')}
          style={{ left: `${left}%`, top: `${top}%` }}
          onClick={onPress && ((event) => onPress(citySidoAt(sidos, shapesAt(event)) ?? id))}
        >
          {name}
          <b>{count}</b>
        </span>
      ))}
    </div>
  );
}
