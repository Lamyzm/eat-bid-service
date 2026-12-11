import { describe, expect, test } from 'bun:test';

import { accountRoutes, isCurrentRoute } from '@/routing/current-route';

import { accountTabs, adminMenu, adminNavGroups, isCurrentNavItem, mainMenu } from './nav-config';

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
