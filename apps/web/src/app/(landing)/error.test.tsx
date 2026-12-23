import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, within } from '@testing-library/react';

import LandingError from './error';
import SignedInLandingError from './landing-signed-in/error';

afterEach(cleanup);

const FAILURE = { error: new Error('랜딩을 그리지 못했다'), retry: () => undefined };

/** 머리의 단추, 본문의 오류, 바닥글이 함께 있는지 본다. */
function expectFailureInsideShell(screen: ReturnType<typeof render>, entry: string) {
  expect(within(screen.getByRole('banner')).getByRole('link', { name: entry })).toBeTruthy();
  expect(within(screen.getByRole('main')).getByRole('alert')).toBeTruthy();
  expect(
    within(screen.getByRole('contentinfo')).getByRole('link', { name: '이용약관' })
  ).toBeTruthy();
}

describe('랜딩의 오류 화면', () => {
  test('처음 온 사람의 랜딩이 실패해도 이용 신청 단추가 있는 머리와 바닥글이 남는다', () => {
    expectFailureInsideShell(render(<LandingError {...FAILURE} />), '이용 신청하기');
  });

  test('로그인한 사람의 랜딩이 실패해도 내 홈으로 단추가 있는 머리와 바닥글이 남는다', () => {
    expectFailureInsideShell(render(<SignedInLandingError {...FAILURE} />), '내 홈으로');
  });
});
