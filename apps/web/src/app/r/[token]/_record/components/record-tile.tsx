/** @module 책임: 투찰 기록의 색 칸 하나와 그 안에서 되풀이하는 큰 수, 범례 표지를 그린다(ADR 0163). */
import type { CSSProperties, ReactNode } from 'react';

// 칸 색(`data-tile-tone`)을 정하는 곳이다.
import '@/shared/ui/expand-board/expand-board.css';
import './record.css';

export type RecordTone = 'blue' | 'amber' | 'sky' | 'grey' | 'teal';
export type RecordTileName =
  | 'summary'
  | 'next-rank'
  | 'average'
  | 'notices'
  | 'comparison'
  | 'contact';
/** 그림과 범례가 함께 쓰는 뜻이다. 색은 `record.css`가 정한다. */
export type RecordKeyName = 'awarded' | 'above-floor' | 'below-floor' | 'average' | 'eatbid';

export function RecordTile({
  name,
  tone,
  labelledBy,
  children
}: {
  readonly name: RecordTileName;
  readonly tone?: RecordTone;
  readonly labelledBy?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      data-slot='record-tile'
      data-tile={name}
      data-tile-tone={tone}
      aria-labelledby={labelledBy}
    >
      {children}
    </section>
  );
}

export function RecordNumber({ value, unit }: { readonly value: string; readonly unit?: string }) {
  return (
    <dd data-slot='record-number' className='tabular-nums'>
      {value}
      {unit === undefined ? null : <small>{unit}</small>}
    </dd>
  );
}

export function RecordKey({
  name,
  shape
}: {
  readonly name: RecordKeyName;
  readonly shape?: 'line';
}) {
  return <i aria-hidden data-slot='record-key' data-key={name} data-shape={shape} />;
}

/** 나란히 견주는 두 수다. */
export function RecordPair({
  items
}: {
  readonly items: readonly {
    readonly name: RecordKeyName;
    readonly label: string;
    readonly value: string;
  }[];
}) {
  return (
    <dl data-slot='record-pair'>
      {items.map(({ name, label, value }) => (
        <div key={name}>
          <dt>
            <RecordKey name={name} shape={name === 'average' ? 'line' : undefined} />
            {label}
          </dt>
          <RecordNumber value={value} unit='건' />
        </div>
      ))}
    </dl>
  );
}

/** 공고 하나를 네모 하나로 쌓은 줄이다. 수는 옆의 글자가 말하므로 낭독기에는 숨긴다. */
export function RecordBlocks({
  name,
  count
}: {
  readonly name: RecordKeyName;
  readonly count: number;
}) {
  return (
    <span aria-hidden data-slot='record-blocks' data-key={name}>
      {Array.from({ length: count }, (_, index) => (
        <i key={index} />
      ))}
    </span>
  );
}

/** CSS가 읽는 수를 style로 넘긴다. */
export function cssNumbers(
  numbers: Readonly<Record<`--${string}`, number | string>>
): CSSProperties {
  return numbers as CSSProperties;
}
