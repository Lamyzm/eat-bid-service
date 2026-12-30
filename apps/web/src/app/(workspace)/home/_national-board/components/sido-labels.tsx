/**
 * @module 책임: 펼친 시도 지도 위의 이름표(시도 이름과 건수)를 그린다. 이름표가 작은 시도의 도형을 가리므로 이름표를 눌러도 그 시도가 골라지고, 고른 표시도 이름표에
 * 함께 선다.
 */
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import type { SidoView } from '../utils/present-regions';
import { sidoSpot } from '../utils/sido-spots';

export function SidoLabels({
  sidos,
  look,
  picked,
  focused,
  onPress
}: {
  readonly sidos: readonly SidoView[];
  /** 옆의 시군구 타일에 보이는 시도다. */
  readonly look: string | null;
  /** 고른 시도다. 전국을 보는 중이면 null이다. */
  readonly picked: string | null;
  /** 키보드 초점이 있는 시도다. 도형의 초점 고리는 이름표에 가릴 수 있어 이름표에도 그린다. */
  readonly focused: string | null;
  readonly onPress: (sido: string) => void;
}) {
  return (
    // 이름과 건수는 지도 단추가 이미 말한다. 이름표를 누르는 것은 마우스와 손가락의 지름길이고 키보드는 지도 단추를 쓴다.
    <div aria-hidden data-slot='sido-labels'>
      {sidos.map(({ id, name, count, shapeKeys }) => {
        const spot = sidoSpot(shapeKeys);
        return spot === null ? null : (
          <span
            key={id}
            role='presentation'
            data-look={id === look || undefined}
            data-picked={id === picked || undefined}
            data-focused={id === focused || undefined}
            data-crowded={spot.crowded || undefined}
            style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
            onClick={() => onPress(id)}
          >
            {name}
            <b>
              <FlowText>{count === 0 ? '–' : groupDigits(count)}</FlowText>
            </b>
          </span>
        );
      })}
    </div>
  );
}
