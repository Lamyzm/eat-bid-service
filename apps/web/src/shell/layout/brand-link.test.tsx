import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';

import { BrandLink } from './brand-link';

afterEach(cleanup);

describe('위 머리 로고(brand-link)', () => {
  test('업무 화면의 로고는 대시보드 첫 주소를 열고 이름이 가는 곳을 말한다', () => {
    const screen = render(<BrandLink to='dashboard' />);
    expect(screen.getByRole('link', { name: 'eatbid 내 홈으로' }).getAttribute('href')).toBe(
      DASHBOARD_HOME_PATH
    );
  });

  test('공개 화면과 로그인 화면의 로고는 랜딩을 연다', () => {
    const screen = render(<BrandLink to='landing' />);
    expect(screen.getByRole('link', { name: 'eatbid 처음으로' }).getAttribute('href')).toBe('/');
  });
});
