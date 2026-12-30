/** @module 책임: 맨 위 띠의 오른쪽 끝에 큰 수와 그 아래 이름 붙은 줄들을 그린다. 사업장이 있는 계정의 `오늘 넣을 공고`와 없는 계정의 `오늘 전국 개찰`이 같은 모습이다. */
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import { ReadCount } from './read-count';
import './strip-count.css';

export interface StripLine {
  readonly label: string;
  readonly value: string;
  /** 낙찰의 수인가다. */
  readonly isWon?: boolean;
  /** 큰 창에서 값이 이름 아래에 서는가다. 긴 글이 이 자리를 넓혀 옆의 시각 줄을 밀지 않게 한다. */
  readonly isStacked?: boolean;
}

export function StripCount({
  title,
  count,
  lines,
  isTileTitle = false
}: {
  readonly title: string;
  /** 아직 읽지 못한 수면 null이다. */
  readonly count: number | null;
  readonly lines: readonly StripLine[];
  /** 칸의 제목(`BoardTile`)과 같은 글인가다. 같으면 읽기 도구가 두 번 읽지 않게 한다. */
  readonly isTileTitle?: boolean;
}) {
  return (
    <div data-slot='strip-count'>
      <p data-slot='strip-title' aria-hidden={isTileTitle || undefined}>
        {title}
      </p>
      <p data-slot='strip-number' className='tabular-nums'>
        <ReadCount followed={count !== null}>
          {count === null ? null : groupDigits(count)}
        </ReadCount>
        {count === null ? null : <small>건</small>}
      </p>
      <dl data-slot='strip-lines'>
        {lines.map(({ label, value, isWon = false, isStacked = false }) => (
          <div key={label} data-stacked={isStacked || undefined}>
            <dt>{label}</dt>
            <dd data-won={isWon || undefined}>
              <FlowText>{value}</FlowText>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
