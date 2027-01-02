import { describe, expect, test } from 'bun:test';

import { accountRoutes, isCurrentRoute } from '@/routing/current-route';
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';

import {
  accountTabs,
  adminMenu,
  adminNavGroups,
  groupMenus,
  isCurrentNavItem,
  mainMenu,
  menuGroups,
  operatorMenuGroup,
  ownerHome,
  upcomingTabs
} from './nav-config';

describe('위 머리 메뉴', () => {
  test('메뉴는 홈·결과·넣을 공고 셋이고 홈이 맨 앞이다', () => {
    expect(mainMenu.map((item) => item.title)).toEqual(['홈', '결과', '넣을 공고']);
  });

  test('메뉴 홈과 운영 틀의 사장님 화면은 로그인 뒤 첫 화면과 같은 주소를 연다', () => {
    expect(mainMenu[0]?.url).toBe(DASHBOARD_HOME_PATH);
    expect(ownerHome.url).toBe(DASHBOARD_HOME_PATH);
  });

  test('메뉴와 단축키는 서로 겹치지 않는다', () => {
    const shortcuts = mainMenu.map((item) => item.shortcut?.join(' '));
    expect(new Set(shortcuts).size).toBe(mainMenu.length);
  });

  test('옛 메뉴 이름은 메뉴 묶음 어디에도 없다', () => {
    const titles = menuGroups.flatMap((group) => [
      group.label,
      ...group.items.map((item) => item.title)
    ]);
    for (const old of [
      '오늘',
      '복기',
      '하한선 자리',
      '시장 자리',
      '내 사업자',
      '성적',
      '사업장별 성적',
      '심화 분석',
      '오늘 수집'
    ])
      expect(titles).not.toContain(old);
  });

  test('내 계정 탭은 사업장이 맨 앞이고 계정 자리가 쓰는 주소와 같은 주소를 가리킨다', () => {
    expect(accountTabs[0]?.title).toBe('사업장');
    expect(accountTabs.map((tab) => tab.url)).toEqual([...accountRoutes]);
  });
});

describe('메뉴 묶음(#997 안 1+2)', () => {
  test('묶음은 위 메뉴, 찾기에만 두는 화면, 내 계정 차례이고 메뉴 묶음 첫 줄은 그 메뉴의 주소다', () => {
    expect(menuGroups.map((group) => group.label)).toEqual([
      '홈',
      '결과',
      '넣을 공고',
      '전국 개찰',
      '업체 찾기',
      '확장 설치',
      '도움말',
      '내 계정'
    ]);
    for (const menu of mainMenu) {
      const group = menuGroups.find((entry) => entry.label === menu.title);
      expect(group?.items[0]?.url).toBe(menu.url);
    }
  });

  test('화면 바로 가기에 나오는 줄의 이름·주소·차례가 정해진 아홉 줄이다', () => {
    expect(
      menuGroups.flatMap((group) => group.items.map((item) => [group.label, item.title, item.url]))
    ).toEqual([
      ['홈', '홈', '/home'],
      ['결과', '내 공고', '/results'],
      ['결과', '내 지역 최근 30일 낙찰', '/results/others'],
      ['넣을 공고', '넣을 공고', '/work'],
      ['전국 개찰', '전국 개찰', '/openings'],
      ['업체 찾기', '업체 찾기', '/firms'],
      ['확장 설치', '확장 설치', '/help/install'],
      ['도움말', '도움말', '/help'],
      ['내 계정', '사업장', '/account']
    ]);
  });

  test('위 메뉴에서 빼고 찾기에만 둔 화면도 탭까지 그대로 나오고, 새 화면은 한 줄로 더한다', () => {
    const top = mainMenu.filter((menu) => menu.title !== '결과');
    const results = mainMenu.filter((menu) => menu.title === '결과');
    const added = { title: '새 화면', url: '/help' } as const;
    const groups = groupMenus(top, [...results, added]);
    expect(groups.find((group) => group.label === '결과')).toEqual(
      menuGroups.find((group) => group.label === '결과')
    );
    expect(groups.at(-2)).toEqual({ label: '새 화면', items: [added] });
  });

  test('주소가 아직 없는 탭은 묶음에 없고, 그 탭의 묶음 이름은 있는 묶음이다', () => {
    const titles = menuGroups.flatMap((group) => group.items.map((item) => item.title));
    for (const upcoming of upcomingTabs) {
      expect(titles).not.toContain(upcoming.title);
      expect(menuGroups.map((group) => group.label)).toContain(upcoming.group);
    }
  });

  test('운영 묶음은 운영 왼쪽 메뉴와 같은 줄이고 사용자 화면에 운영자 표지를 달지 않는다', () => {
    expect(operatorMenuGroup.note).toBeUndefined();
    expect(operatorMenuGroup.items).toEqual(adminMenu.flatMap((group) => group.items));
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

  test('운영 명령 검색은 운영 메뉴 다음에 사장님 화면 메뉴를 둔다', () => {
    expect(adminNavGroups.map((group) => group.label)).toEqual(['운영', '사장님 화면']);
    expect(adminNavGroups.at(-1)?.items).toEqual(mainMenu);
  });
});
