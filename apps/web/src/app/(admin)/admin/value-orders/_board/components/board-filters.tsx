/** @module 책임: 표 위의 지역 고르기, `두 곳 이상 연 공고만`, 고른 사업장 풀기를 한 줄에 놓는다. */
'use client';

import type { OperatorValueOrderArea } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Toggle } from '@/shared/ui/toggle';

import { areaName } from '../utils/present-value-orders';

const EVERY_AREA = 'all';

export function AreaSelect({
  areas,
  area,
  onArea
}: {
  readonly areas: readonly OperatorValueOrderArea[];
  readonly area: string | null;
  readonly onArea: (area: string | null) => void;
}) {
  const known = areas.flatMap((row) => (row.area === null ? [] : [row.area]));
  const items = {
    [EVERY_AREA]: '모든 지역',
    ...Object.fromEntries(known.map((entry) => [entry.codeValueId, areaName(entry)])),
    // 주소로 들어온 지역에 이 달의 공고가 없으면 고르기 글이 번호로 보인다.
    ...(area === null || known.some((entry) => entry.codeValueId === area)
      ? {}
      : { [area]: '이 달에 공고가 없는 지역' })
  };
  return (
    <Select
      items={items}
      value={area ?? EVERY_AREA}
      onValueChange={(next) => onArea(next === null || next === EVERY_AREA ? null : next)}
    >
      <SelectTrigger size='sm' aria-label='지역'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={EVERY_AREA}>모든 지역</SelectItem>
        {known.map((entry) => (
          <SelectItem key={entry.codeValueId} value={entry.codeValueId}>
            {areaName(entry)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MultipleToggle({
  pressed,
  onPressed
}: {
  readonly pressed: boolean;
  readonly onPressed: (pressed: boolean) => void;
}) {
  return (
    <Toggle
      variant='outline'
      pressed={pressed}
      onPressedChange={onPressed}
      className='h-10 rounded-control bg-panel px-3 aria-pressed:border-ink-1 aria-pressed:bg-ink-1 aria-pressed:text-panel'
    >
      두 곳 이상 연 공고만
    </Toggle>
  );
}

export function PickedBusiness({
  name,
  onClear
}: {
  readonly name: string;
  readonly onClear: () => void;
}) {
  return (
    <Button variant='link' size='sm' className='px-1' onClick={onClear}>
      {name}만 보는 중 · 모두 보기
    </Button>
  );
}
