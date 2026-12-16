/**
 * @module 책임: 조건 칩 하나와 그 아래 떠 있는 조건 판(묶음·줄·판 아래 뜻 한 줄)의 열림과 배치를 맡고, 다른 떠 있는 판(그림 띠의 `⋯`)에
 * 넣을 판 몸통만도 내준다. 줄 하나의 막음 규칙은 `condition-row`가,
 * 숫자와 걸린 조건 글은 부르는 화면이 정한다.
 */
'use client';

import { type ReactNode, useId } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ConditionRow, type ConditionRowView } from '@/shared/ui/condition-row';
import { Icons } from '@/shared/ui/icons';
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
  /** 판 아래 줄 앞부분(`지금 조건 공고 N건`). 뜻 한 줄은 꼴에서 붙인다. */
  readonly footer: ReactNode;
  readonly onChange: (change: ConditionChange) => void;
  readonly align?: 'start' | 'end';
  /**
   * `neutral`은 걸린 조건이어도 늘 회색 칩에 여닫이 표지(⌄)를 단다. 차트 판 띠의 조건 단추가 쓴다 — 차트 판 하나에 파랑은 하한 위 내 점뿐이라
   * 걸린 조건을 파랑으로 칠하지 않는다(screen-system §9.6, 사장님 결정 2026-12-16). 기본 `applied`는 걸리면 파랑이다.
   */
  readonly tone?: 'applied' | 'neutral';
}

export function ConditionPanel({
  label,
  applied,
  groups,
  layout,
  footer,
  onChange,
  align = 'start',
  tone = 'applied'
}: ConditionPanelProps) {
  const neutral = tone === 'neutral';
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        title={label}
        render={
          <Button
            variant={applied && !neutral ? 'chip-brand' : 'chip'}
            className={cn('max-w-full', neutral && 'pr-1')}
          />
        }
      >
        <span className='truncate'>{label}</span>
        {neutral ? <Icons.chevronDown aria-hidden='true' className='size-4 text-ink-3' /> : null}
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
        <ConditionPanelBody groups={groups} layout={layout} footer={footer} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * 조건 판의 몸통(묶음들과 판 아래 뜻 한 줄)이다. 칩이 여는 판과, 좁은 그림 띠가 조건 칩을 접어 넣는 `⋯` 판이 같은 몸통을 쓴다(screen-system §9.6).
 */
export function ConditionPanelBody({
  groups,
  layout,
  footer,
  onChange
}: Pick<ConditionPanelProps, 'groups' | 'layout' | 'footer' | 'onChange'>) {
  return (
    <>
      {/* 폭 질의는 틀 자신이 아니라 안쪽만 고친다 — 틀(@container)과 칸 배치(grid)를 두 겹으로 둔다. */}
      <div className={cn(layout === 'columns' && '@container/conditions')}>
        <div className={cn(layout === 'columns' && 'grid gap-x-2 @xl/conditions:grid-cols-3')}>
          {groups.map((group, index) => (
            <ConditionGroup
              key={group.id}
              group={group}
              divided={layout === 'columns' && index > 0}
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
    </>
  );
}

function ConditionGroup({
  group,
  divided,
  onChange
}: {
  readonly group: ConditionGroupView;
  readonly divided: boolean;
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
    <fieldset
      className={cn(
        'min-w-0',
        // 세 칸 묶음은 넓으면 칸 사이 세로 선, 좁아 한 줄로 쌓이면 묶음 사이 가로 선이다.
        divided &&
          'border-t border-line @xl/conditions:border-t-0 @xl/conditions:border-l @xl/conditions:pl-2'
      )}
    >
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
