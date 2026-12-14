/**
 * @module 책임: 조건 칩 하나와 그 아래 떠 있는 조건 판(묶음·줄·판 아래 뜻 한 줄)의 열림과 배치를 맡는다. 줄 하나의 막음 규칙은 `condition-row`가,
 * 숫자와 걸린 조건 글은 부르는 화면이 정한다.
 */
'use client';

import { type ReactNode, useId } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ConditionRow, type ConditionRowView } from '@/shared/ui/condition-row';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup } from '@/shared/ui/radio-group';

export type { ConditionRowView } from '@/shared/ui/condition-row';

export interface ConditionGroupView {
  readonly id: string;
  /** 묶음 이름(`기간`·`같이 거를 조건`·`지역`)이다. 판 안 묶음 머리(32, 회색 13)로 보이고 낭독기는 묶음 이름으로 읽는다. */
  readonly legend: string;
  readonly kind: 'radio' | 'checkbox';
  readonly rows: readonly ConditionRowView[];
}

export interface ConditionChange {
  readonly groupId: string;
  readonly value: string;
  readonly checked: boolean;
}

/**
 * 판의 꼴이 숫자의 뜻을 정한다(08 §8.6, PDR-0032 결정 13). 뜻 한 줄을 부르는 자리가 쓰게 두면 꼴과 글이 어긋날 수 있어 여기서 고른다.
 * - `list`: 한 줄 목록(기간 라디오 + 켜고 끄는 거름, 모두 AND) — 숫자 = 그 칸을 바꾸면 남는 건수.
 * - `columns`: 세 칸 묶음(묶음 안 여럿 OR, 묶음 사이 AND) — 숫자 = 다른 묶음 조건 아래 그 칸에 걸리는 공고 수.
 */
const MEANING = {
  list: '숫자는 고르면 나오는 공고 수',
  columns: '숫자는 그 조건에 맞는 공고 수'
} as const;

interface ConditionPanelProps {
  /** 칩 글: 걸린 조건을 글로 보인다(묶음마다 둘까지 + `외 N`). 넘치면 말줄임이고 전체 글은 판 아래 줄에도 있다. */
  readonly label: string;
  /** 기본값에서 벗어난 조건이 걸렸으면 파랑 칩이다. */
  readonly applied: boolean;
  readonly groups: readonly ConditionGroupView[];
  readonly layout: keyof typeof MEANING;
  /** 세 칸 묶음의 넓을 때 칸 수다. 넣을 공고는 사업장을 값 받는 곳·안 받는 곳 두 묶음으로 나눠 넷이다(시안 work.html). */
  readonly columns?: 3 | 4;
  /** 판 아래 줄 앞부분(`지금 조건 공고 N건`). 뜻 한 줄은 꼴에서 붙인다. */
  readonly footer: ReactNode;
  readonly onChange: (change: ConditionChange) => void;
  readonly align?: 'start' | 'end';
}

export function ConditionPanel({
  label,
  applied,
  groups,
  layout,
  columns = 3,
  footer,
  onChange,
  align = 'start'
}: ConditionPanelProps) {
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        title={label}
        render={<Button variant={applied ? 'chip-brand' : 'chip'} className='max-w-full' />}
      >
        <span className='truncate'>{label}</span>
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align={align}
        aria-label='조건'
        className={cn(
          'pb-0',
          // 세 칸 묶음은 판 폭을 정해 두고 그 폭으로 칸 수를 고른다(폭 질의는 내용 폭에 기댈 수 없다). 한 줄 목록은 글 길이만큼이다.
          layout === 'columns'
            ? 'w-[min(720px,calc(100vw-32px))]'
            : 'w-max max-w-[min(420px,calc(100vw-32px))]'
        )}
      >
        {/* 폭 질의는 틀 자신이 아니라 안쪽만 고친다 — 틀(@container)과 칸 배치(grid)를 두 겹으로 둔다. */}
        <div className={cn(layout === 'columns' && '@container/conditions')}>
          <div
            className={cn(
              layout === 'columns' && 'grid gap-x-2',
              layout === 'columns' &&
                (columns === 4
                  ? '@md/conditions:grid-cols-2 @2xl/conditions:grid-cols-4'
                  : '@xl/conditions:grid-cols-3')
            )}
          >
            {groups.map((group, index) => (
              <ConditionGroup
                key={group.id}
                group={group}
                divider={layout === 'columns' && index > 0 ? dividerOf(columns, index) : null}
                onChange={onChange}
              />
            ))}
          </div>
        </div>
        <p className='sticky bottom-0 mt-1 flex min-h-row items-center border-t border-line bg-panel px-2 text-table font-semibold text-ink-2'>
          <span>
            {footer} · {MEANING[layout]}
          </span>
        </p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * 묶음 사이 선이다. 넓으면 칸 사이 세로 선, 좁아 한 줄로 쌓이면 묶음 사이 가로 선이다. 네 칸은 중간 폭에서 두 칸 두 줄이다.
 */
function dividerOf(columns: 3 | 4, index: number): string {
  if (columns === 3)
    return 'border-t border-line @xl/conditions:border-t-0 @xl/conditions:border-l @xl/conditions:pl-2';
  const side = '@2xl/conditions:border-t-0 @2xl/conditions:border-l @2xl/conditions:pl-2';
  // 두 칸 두 줄일 때 첫 줄 둘째 묶음은 세로 선만, 둘째 줄은 두 묶음 모두 가로 선이고 둘째 묶음은 세로 선도 둔다.
  if (index === 1)
    return cn(
      'border-t border-line @md/conditions:border-t-0 @md/conditions:border-l @md/conditions:pl-2',
      side
    );
  if (index % 2 === 1)
    return cn('border-t border-line @md/conditions:border-l @md/conditions:pl-2', side);
  return cn('border-t border-line', side);
}

function ConditionGroup({
  group,
  divider,
  onChange
}: {
  readonly group: ConditionGroupView;
  readonly divider: string | null;
  readonly onChange: (change: ConditionChange) => void;
}) {
  const rows = group.rows.map((row) => (
    <ConditionRow
      key={row.value}
      row={row}
      kind={group.kind}
      onCheckedChange={(checked) => onChange({ groupId: group.id, value: row.value, checked })}
    />
  ));
  const legendId = useId();
  return (
    <fieldset className={cn('min-w-0', divider)}>
      <legend
        id={legendId}
        className='flex h-row-caption items-end px-2 pb-1 text-table font-medium text-ink-3'
      >
        {group.legend}
      </legend>
      {group.kind === 'radio' ? (
        <RadioGroup
          // 묶음 이름을 라디오 묶음에도 잇는다. 이름 없는 radiogroup은 낭독기가 묶음 이름 없이 한 번 더 읽는다.
          aria-labelledby={legendId}
          className='gap-0'
          value={group.rows.find((row) => row.checked)?.value ?? ''}
          onValueChange={(value) =>
            onChange({ groupId: group.id, value: String(value), checked: true })
          }
        >
          {rows}
        </RadioGroup>
      ) : (
        <div>{rows}</div>
      )}
    </fieldset>
  );
}
