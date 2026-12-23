import { afterEach, describe, expect, mock, test } from 'bun:test';
import { cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// 읽기 실패 덩이의 "다시 시도"는 Next 라우터를 부른다. 여기서는 숫자 카드 자리에 그 덩이가 서는지만 본다.
const real = await import('next/navigation');
mock.module('next/navigation', () => ({ ...real, useRouter: () => ({ refresh: () => {} }) }));

const { StatCards } = await import('./stat-cards');
type StatItem = import('./stat-cards').StatItem;

afterEach(cleanup);

const NAMES = [
  '해들푸드',
  '도란축산',
  '여우비축산',
  '부경축산',
  '한빛푸드',
  '대동유통',
  '가람식품',
  '새벽푸드',
  '동해수산',
  '우리농산',
  '명가식품',
  '다온식자재'
];

function breakdown(count: number) {
  return NAMES.slice(0, count).map((name, index) => ({
    key: String(index),
    name,
    value: `${index}건`
  }));
}

function homeItems(value: StatItem['value'], businesses = 1): readonly StatItem[] {
  return [
    {
      key: 'today',
      label: '오늘 내 개찰',
      value,
      sub: '개찰 완료 14 · 대기 중 40',
      figure: 'calendar',
      meaning: 'mine',
      breakdown: breakdown(businesses)
    },
    {
      key: 'eatbid',
      label: 'eatbid 값이었다면 낙찰 · 8~11월',
      value,
      sub: '같은 공고에 지금의 eatbid 값을 넣었다면',
      figure: 'sparkles',
      meaning: 'eatbid',
      breakdown: breakdown(businesses),
      href: '/results'
    }
  ];
}

const COUNT = { kind: 'number', value: 54, format: { kind: 'count', unit: '건' } } as const;

describe('숫자 카드(stat-cards)', () => {
  test('다 읽은 홈 머리: 칸마다 3D 그림·이름표·숫자·보조 글이 서고, eatbid 숫자는 청록, 갈 곳이 있는 칸만 누르는 링크다', () => {
    const screen = render(<StatCards layout='joined' items={homeItems(COUNT)} />);
    const cells = screen.container.querySelectorAll('[data-slot="stat-card"]');
    expect(cells).toHaveLength(2);
    expect(cells[0]?.tagName).toBe('DIV');
    expect(cells[1]?.tagName).toBe('A');
    expect(cells[1]?.className).toContain('pressable');
    expect(cells[0]?.className).not.toContain('pressable');
    expect(cells[0]?.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(cells[0]?.querySelector('[data-figure="calendar"]')).toBeTruthy();
    expect(cells[1]?.querySelector('.text-stat.font-extrabold')?.className).toContain(
      'text-eatbid'
    );
    expect(screen.container.querySelector('.text-stat.font-extrabold')?.className).toContain(
      'tabular-nums'
    );
    // 보조 글은 두 줄 자리를 늘 잡아 읽는 중과 높이가 같다.
    expect(cells[0]?.lastElementChild?.className).toContain('min-h-[2lh]');
  });

  test('읽는 중: 같은 칸·같은 이름표에 숫자와 보조 글 자리만 같은 줄 높이의 뼈대로 둔다', () => {
    const screen = render(<StatCards layout='joined' items={homeItems({ kind: 'loading' })} />);
    const cells = screen.container.querySelectorAll('[data-slot="stat-card"]');
    expect(cells).toHaveLength(2);
    expect(cells[0]?.textContent).toBe('오늘 내 개찰');
    const bones = cells[0]?.querySelectorAll('[data-slot="skeleton"]') ?? [];
    expect(bones).toHaveLength(2);
    expect(bones[0]?.className).toContain('h-[1lh]');
    expect(bones[0]?.parentElement?.className).toContain('text-stat');
    // 숫자 줄은 늘 큰 숫자 글자 한 줄 높이라 읽는 중에서 다 읽음으로 바뀌어도 카드가 자라지 않는다.
    expect(bones[0]?.closest('.h-\\[1lh\\]')).toBeTruthy();
  });

  test('빈 칸: 값이 없으면 숫자 자리에 –를 두고 보조 글은 그대로다', () => {
    const screen = render(<StatCards layout='joined' items={homeItems({ kind: 'none' })} />);
    const dash = screen.container.querySelector('.text-stat.font-extrabold');
    expect(dash?.textContent).toBe('–');
    expect(dash?.closest('.h-\\[1lh\\]')).toBeTruthy();
    expect(screen.getAllByText('개찰 완료 14 · 대기 중 40')).toHaveLength(1);
  });

  test('읽기 실패(색조 카드): 보이지 않는 읽는 중 칸이 높이를 잡고 그 위에 읽기 실패 한 덩이와 다시 시도를 둔다', () => {
    const screen = render(
      <StatCards
        layout='tiles'
        items={homeItems(COUNT)}
        failure={{ subject: '숫자' }}
        cellClassName='h-37.5'
      />
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('숫자를 불러오지 못했어요');
    expect(within(alert).getByRole('button', { name: '다시 시도' })).toBeTruthy();
    // 읽는 중과 같은 칸(높이 150)이 보이지 않게 깔려 줄 높이가 읽는 중과 같다. 숨은 칸에는 링크·팁이 없다.
    const ghosts = screen.container.querySelectorAll('[data-slot="stat-card"]');
    expect(ghosts).toHaveLength(2);
    for (const ghost of ghosts) {
      expect(ghost.className).toContain('invisible');
      expect(ghost.className).toContain('h-37.5');
      expect(ghost.querySelector('a, button')).toBeNull();
    }
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('읽기 실패(홈 머리): 같은 카드 안에 읽는 중 칸을 숨겨 깔고 가운데에 실패 덩이를 겹친다', () => {
    const screen = render(
      <StatCards layout='joined' items={homeItems(COUNT, 10)} failure={{ subject: '숫자' }} />
    );
    const card = screen.container.querySelector('[data-slot="stat-cards"]');
    expect(card?.className).toContain('relative');
    expect(card?.querySelectorAll(':scope > .invisible')).toHaveLength(2);
    expect(screen.getByRole('alert').closest('.absolute.inset-0')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /사업장별/ })).toBeNull();
  });

  test('읽는 중(색조 카드): 자리가 준 높이는 그대로이고 숫자 자리만 뼈대다', () => {
    const screen = render(
      <StatCards layout='tiles' items={homeItems({ kind: 'loading' })} cellClassName='h-34' />
    );
    const cells = screen.container.querySelectorAll('[data-slot="stat-card"]');
    expect(cells).toHaveLength(2);
    for (const cell of cells) {
      expect(cell.className).toContain('h-34');
      expect(cell.querySelector('[data-slot="skeleton"]')).toBeTruthy();
    }
  });

  test('업체 1곳: 사업장별 숫자가 한 곳뿐이면 팁 손잡이를 두지 않는다', () => {
    const screen = render(<StatCards layout='joined' items={homeItems(COUNT, 1)} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('업체 10곳: 숫자에 초점을 두면 사업장별 숫자 열 줄이 어두운 말풍선 하나에 모두 보인다', async () => {
    const screen = render(<StatCards layout='joined' items={homeItems(COUNT, 10)} />);
    const handle = screen.getByRole('button', { name: /사업장별/ });
    expect(handle.className).toContain('cursor-pointer');
    // 팁은 화면 읽기에 이어지지 않아, 사업장별 숫자를 손잡이 안의 숨은 글로 늘 읽힌다.
    expect(handle.querySelector('.sr-only')?.textContent).toContain('사업장별 해들푸드 0건');
    await userEvent.tab();
    expect(document.activeElement).toBe(handle);
    await screen.findByText('우리농산');
    const bubble = document.querySelector('[data-slot="tooltip-content"]');
    expect(bubble?.getAttribute('data-variant')).toBe('default');
    expect(bubble?.querySelectorAll(':scope > span')).toHaveLength(10);
    expect(bubble?.textContent).toContain('우리농산9건');
    expect(bubble?.textContent).not.toContain('다온식자재');
  });

  test('업체 12곳을 넘으면 팁을 두 단으로 나눠 화면 높이를 넘지 않게 한다', async () => {
    const items = homeItems(COUNT, 12).map((item) => ({
      ...item,
      breakdown: [...breakdown(12), { key: 'x', name: '열세째상회', value: '0건' }]
    }));
    const screen = render(<StatCards layout='joined' items={items} />);
    await userEvent.hover(screen.getByRole('button', { name: /사업장별/ }));
    const bubble = await screen.findByText('열세째상회');
    expect(bubble.closest('[data-slot="tooltip-content"]')?.getAttribute('style')).toContain(
      'repeat(7, auto)'
    );
  });

  test('공고 상세 색조 카드: 높이는 자리가 정하고 색조는 뜻을 따르며, 이름 값은 두 줄까지 줄인 글로 선다', () => {
    const tiles: readonly StatItem[] = [
      { ...homeItems(COUNT)[0]!, meaning: 'others', breakdown: undefined },
      {
        key: 'last',
        label: '직전 낙찰',
        value: { kind: 'name', text: '주식회사다올푸드' },
        sub: '10월 26일 · 90.622%',
        figure: 'trophy',
        meaning: 'won'
      },
      { ...homeItems(COUNT)[1]!, key: 'eb', href: undefined, breakdown: undefined },
      { ...homeItems(COUNT)[0]!, key: 'plain', meaning: undefined, breakdown: undefined }
    ];
    const screen = render(<StatCards layout='tiles' items={tiles} cellClassName='h-34' />);
    const cells = screen.container.querySelectorAll('[data-slot="stat-card"]');
    expect(cells[0]?.className).toContain('h-34');
    expect(cells[0]?.className).not.toContain('h-37.5');
    expect(cells[0]?.className).toContain('stat-tint-others');
    expect(cells[1]?.className).toContain('stat-tint-won');
    expect(cells[2]?.className).toContain('stat-tint-eatbid');
    expect(cells[3]?.className).toContain('bg-panel');
    const name = within(cells[1] as HTMLElement).getByText('주식회사다올푸드');
    expect(name.className).toContain('text-stat-name');
    expect(name.className).toContain('line-clamp-2');
  });

  test('이름표가 두 줄이어도 숫자 기준선이 옆 칸과 맞도록 숫자·보조 글은 카드 바닥에, 이름표는 위에 붙는다', () => {
    const screen = render(
      <StatCards
        layout='tiles'
        items={homeItems(COUNT).map((item) => ({ ...item, href: undefined, breakdown: undefined }))}
      />
    );
    const body = screen.container.querySelector('[data-slot="stat-card"] > span.relative');
    expect(body?.className).toContain('grid-rows-[auto_minmax(0,1fr)_auto_auto]');
    expect(body?.className).toContain('h-full');
    expect(body?.firstElementChild?.className).toContain('self-start');
  });

  test('3D 그림은 고를 수 있다: 없으면 그림 자리도 이름표의 오른쪽 비움도 없다', () => {
    const items = homeItems(COUNT).map((item) => ({
      ...item,
      figure: undefined,
      href: undefined,
      breakdown: undefined
    }));
    const tiles = render(<StatCards layout='tiles' items={items} />);
    expect(tiles.container.querySelector('img')).toBeNull();
    const label = tiles.getAllByText('오늘 내 개찰')[0];
    expect(label?.className).not.toContain('pr-22');
    tiles.unmount();
    const joined = render(<StatCards layout='joined' items={items} />);
    expect(joined.container.querySelector('img')).toBeNull();
    expect(joined.container.querySelector('[data-slot="stat-card"]')?.className).toContain(
      'grid-cols-1'
    );
  });
});
