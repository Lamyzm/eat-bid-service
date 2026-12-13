import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { type ConditionChange, type ConditionGroupView, ConditionPanel } from './condition-panel';

afterEach(cleanup);

const listGroups: ConditionGroupView[] = [
  {
    id: 'period',
    legend: '기간',
    kind: 'radio',
    rows: [
      { value: '12', label: '지난 1년', count: 41, checked: true },
      { value: '6', label: '지난 6달', count: 18, checked: false }
    ]
  },
  {
    id: 'filters',
    legend: '같이 거를 조건',
    kind: 'checkbox',
    rows: [
      { value: 'floor', label: '하한율 87.745%', count: 52, checked: true },
      { value: 'same-day', label: '같은 날 낸 공고', count: 0, checked: false }
    ]
  }
];

async function openPanel(
  changes: ConditionChange[],
  layout: 'list' | 'columns' = 'list',
  groups = listGroups
) {
  const screen = render(
    <ConditionPanel
      label='1년 · 하한율 87.745%'
      applied
      groups={groups}
      layout={layout}
      footer='지금 조건 공고 41건'
      onChange={(change) => changes.push(change)}
    />
  );
  await userEvent.click(screen.getByRole('button', { name: '1년 · 하한율 87.745%' }));
  return screen;
}

describe('조건 판(condition-panel)', () => {
  test('칩 하나가 판을 열고, 걸린 조건이 있으면 파랑 칩이다', async () => {
    const screen = await openPanel([]);
    const trigger = screen.getByRole('button', { name: '1년 · 하한율 87.745%' });
    expect(trigger.className).toContain('bg-brand-weak');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('group', { name: '기간' })).toBeTruthy();
  });

  test('한 줄 목록은 판 아래에 "숫자는 고르면 나오는 공고 수"를 붙인다', async () => {
    const screen = await openPanel([]);
    expect(screen.getByText('지금 조건 공고 41건 · 숫자는 고르면 나오는 공고 수')).toBeTruthy();
  });

  test('세 칸 묶음은 판 아래에 "숫자는 조건마다 해당하는 공고 수"를 붙인다', async () => {
    const screen = await openPanel([], 'columns');
    expect(screen.getByText('지금 조건 공고 41건 · 숫자는 조건마다 해당하는 공고 수')).toBeTruthy();
  });

  test('누르면 0건이 되는 칸만 막고, 0건이어도 목록이 줄지 않는 칸은 막지 않는다', async () => {
    const groups: ConditionGroupView[] = [
      {
        id: 'business',
        legend: '값 받는 곳',
        kind: 'checkbox',
        rows: [
          // 공고 없는 사업장: 걸리는 공고 0건이지만 눌러도 목록은 그대로 12건이라 막지 않는다
          { value: 'b1', label: '사업장 1', count: 0, resultCount: 12, checked: false },
          { value: 'b2', label: '사업장 2', count: 5, resultCount: 0, checked: false }
        ]
      }
    ];
    const screen = await openPanel([], 'columns', groups);
    const [noNotices, emptiesList] = screen.getAllByRole('checkbox');
    expect(
      noNotices?.getAttribute('aria-disabled') ?? noNotices?.hasAttribute('data-disabled')
    ).toBeFalsy();
    expect(emptiesList?.hasAttribute('data-disabled')).toBe(true);
  });

  test('줄을 바꾸면 묶음·값·켜짐을 부르는 자리에 알린다', async () => {
    const changes: ConditionChange[] = [];
    const screen = await openPanel(changes);
    await userEvent.click(screen.getByText('지난 6달'));
    await userEvent.click(screen.getByText('하한율 87.745%'));
    expect(changes).toEqual([
      { groupId: 'period', value: '6', checked: true },
      { groupId: 'filters', value: 'floor', checked: false }
    ]);
  });

  test('건수는 줄 끝에 "N건"으로 보인다', async () => {
    const screen = await openPanel([]);
    expect(screen.getByText('41건')).toBeTruthy();
    expect(screen.getByText('0건').className).toContain('text-ink-3');
  });
});
