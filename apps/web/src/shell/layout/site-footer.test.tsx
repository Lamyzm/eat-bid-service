import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { SiteFooter } from './site-footer';

afterEach(cleanup);

describe('바닥글(site-footer)', () => {
  test('업무 화면과 공개 문서의 바닥글에는 랜딩으로 가는 `eatbid 소개`가 있다', () => {
    const screen = render(<SiteFooter />);
    expect(screen.getByRole('link', { name: 'eatbid 소개' }).getAttribute('href')).toBe('/');
  });

  test('랜딩의 바닥글에는 자기 자신으로 가는 링크를 두지 않고 약관과 방침은 그대로 둔다', () => {
    const screen = render(<SiteFooter introLink={false} />);
    expect(screen.queryByRole('link', { name: 'eatbid 소개' })).toBeNull();
    expect(screen.getByRole('link', { name: '이용약관' }).getAttribute('href')).toBe('/terms');
    expect(screen.getByRole('link', { name: '개인정보처리방침' }).getAttribute('href')).toBe(
      '/privacy'
    );
  });
});
