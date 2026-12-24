import { describe, expect, test } from 'bun:test';

import { accountRoutes, isCurrentRoute } from '@/routing/current-route';

import {
  accountTabs,
  adminMenu,
  analysisTabs,
  adminNavGroups,
  groupMenus,
  isCurrentNavItem,
  mainMenu,
  menuGroups,
  operatorMenuGroup,
  upcomingTabs
} from './nav-config';

describe('위 머리 메뉴', () => {
  test('메뉴는 결과·넣을 공고·성적·심화 분석 넷이고 결과가 맨 앞이다', () => {
    expect(mainMenu.map((item) => item.title)).toEqual(['결과', '넣을 공고', '성적', '심화 분석']);
  });

  test('옛 메뉴 이름(오늘·복기·하한선 자리·시장 자리)은 메뉴와 내 계정 탭에 없다', () => {
    const titles = [...mainMenu, ...accountTabs].map((item) => item.title);
    for (const old of ['오늘', '복기', '하한선 자리', '시장 자리', '내 사업자'])
      expect(titles).not.toContain(old);
  });

  test('내 계정 탭은 사업장이 맨 앞이고 계정 자리가 쓰는 주소와 같은 주소를 가리킨다', () => {
    expect(accountTabs[0]?.title).toBe('사업장');
    expect(accountTabs.map((tab) => tab.url)).toEqual([...accountRoutes]);
  });
});

describe('메뉴 묶음(#997 안 1+2)', () => {
  test('묶음은 위 메뉴 넷과 내 계정이고 묶음 첫 줄은 그 메뉴의 주소다', () => {
    expect(menuGroups.map((group) => group.label)).toEqual([
      '결과',
      '넣을 공고',
      '성적',
      '심화 분석',
      '내 계정'
    ]);
    for (const menu of mainMenu) {
      const group = menuGroups.find((entry) => entry.label === menu.title);
      expect(group?.items[0]?.url).toBe(menu.url);
    }
  });

  test('화면 바로 가기에 나오는 줄의 이름·주소·차례가 정해진 여덟 줄이다', () => {
    expect(
      menuGroups.flatMap((group) => group.items.map((item) => [group.label, item.title, item.url]))
    ).toEqual([
      ['결과', '내 공고', '/results'],
      ['결과', '내 지역 다른 공고', '/results/others'],
      ['넣을 공고', '넣을 공고', '/work'],
      ['성적', '사업장별 성적', '/review'],
      ['심화 분석', '오늘 수집', '/analysis/today'],
      ['심화 분석', '내 지역', '/analysis'],
      ['심화 분석', '전국', '/analysis/national'],
      ['내 계정', '사업장', '/account']
    ]);
  });

  test('위 메뉴에서 빼고 찾기에만 둔 화면도 탭까지 그대로 나오고, 새 화면은 한 줄로 더한다', () => {
    const top = mainMenu.filter((menu) => menu.title === '결과' || menu.title === '넣을 공고');
    const rest = mainMenu.filter((menu) => !top.includes(menu));
    expect(groupMenus(top, rest)).toEqual(menuGroups);
    const added = { title: '새 화면', url: '/help' } as const;
    expect(groupMenus(top, [...rest, added]).at(-2)).toEqual({ label: '새 화면', items: [added] });
  });

  test('주소가 아직 없는 탭은 묶음에 없고, 그 탭의 묶음 이름은 있는 묶음이다', () => {
    const titles = menuGroups.flatMap((group) => group.items.map((item) => item.title));
    for (const upcoming of upcomingTabs) {
      expect(titles).not.toContain(upcoming.title);
      expect(menuGroups.map((group) => group.label)).toContain(upcoming.group);
    }
  });

  test('업체 찾기는 메뉴나 탭으로 두지 않는다 — 머리 찾기 칸 하나가 길이다(#938)', () => {
    const titles = [...menuGroups, operatorMenuGroup].flatMap((group) =>
      group.items.map((item) => item.title)
    );
    expect(titles.some((title) => title.includes('업체'))).toBe(false);
  });

  test('운영 묶음은 운영 왼쪽 메뉴와 같은 줄이고 사용자 화면에 운영자 표지를 달지 않는다', () => {
    expect(operatorMenuGroup.note).toBeUndefined();
    expect(operatorMenuGroup.items).toEqual(adminMenu.flatMap((group) => group.items));
  });
});

describe('심화 분석 첫 자리(사장님 12-19, #1142)', () => {
  test('심화 분석 탭은 오늘 수집이 맨 앞이고 내 지역·전국이 뒤따른다', () => {
    expect(analysisTabs.map((tab) => tab.title)).toEqual(['오늘 수집', '내 지역', '전국']);
  });

  test('위 메뉴 심화 분석은 오늘 수집을 열고, 묶음 아래 어느 탭에서도 켜진다', () => {
    const analysis = mainMenu.find((item) => item.title === '심화 분석');
    expect(analysis?.url).toBe('/analysis/today');
    for (const pathname of [
      '/analysis',
      '/analysis/today',
      '/analysis/national',
      '/analysis/areas/12'
    ])
      expect(isCurrentNavItem(pathname, analysis!)).toBe(true);
    expect(isCurrentNavItem('/results', analysis!)).toBe(false);
  });
});

describe('지금 화면 판정', () => {
  test('같은 주소와 그 아래 주소는 그 메뉴의 화면이다', () => {
    expect(isCurrentRoute('/work', '/work')).toBe(true);
    expect(isCurrentRoute('/work/2026-12', '/work')).toBe(true);
  });

  test('앞 글자만 같은 주소와 아직 모르는 주소는 그 화면이 아니다', () => {
    expect(isCurrentRoute('/todayx', '/today')).toBe(false);
    expect(isCurrentRoute(null, '/today')).toBe(false);
  });
});

describe('운영 왼쪽 메뉴', () => {
  test('운영 메뉴는 할 일이 맨 앞이고 나머지 항목은 운영 주소 아래다', () => {
    const [first, ...rest] = adminMenu.flatMap((group) => group.items);
    expect([first?.title, first?.url]).toEqual(['할 일', '/admin']);
    for (const item of rest) expect(item.url.startsWith('/admin/')).toBe(true);
  });

  test('할 일은 /admin 그 주소에서만 켜지고 고객 메뉴는 고객 화면 아래에서도 켜진다', () => {
    const [tasks, customers] = adminMenu.flatMap((group) => group.items);
    expect(isCurrentNavItem('/admin', tasks!)).toBe(true);
    expect(isCurrentNavItem('/admin/customers', tasks!)).toBe(false);
    expect(isCurrentNavItem('/admin/customers/12', customers!)).toBe(true);
  });

  test('운영 명령 검색은 운영 메뉴 다음에 사장님 화면 메뉴 넷을 둔다', () => {
    expect(adminNavGroups.map((group) => group.label)).toEqual(['운영', '사장님 화면']);
    expect(adminNavGroups.at(-1)?.items).toEqual(mainMenu);
  });
});
