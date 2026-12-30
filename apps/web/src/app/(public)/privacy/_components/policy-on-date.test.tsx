import { afterEach, describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { cleanup, render, within, type RenderResult } from '@testing-library/react';

import { POLICY_EDITIONS } from '../_utils/policy-editions';
import { policyDateText } from '../_utils/present-policy';

import { PolicyOnDate } from './policy-on-date';

const [first, second] = POLICY_EDITIONS;
if (second === undefined) throw new Error('견줄 방침이 둘 있어야 한다');
const midnight = Temporal.Instant.from(`${second.effectiveDate}T00:00:00+09:00`);
const noticeTitle = `${policyDateText(second.effectiveDate)}부터 개인정보처리방침이 바뀝니다`;

function itemRows(screen: RenderResult) {
  const table = screen.getByRole('table', { name: '처리하는 개인정보 항목' });
  return within(table)
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent);
}

function section(screen: RenderResult, title: string): HTMLElement {
  const element = screen.getByRole('heading', { level: 2, name: title }).parentElement;
  if (element === null) throw new Error(`${title} 절이 없다`);
  return element;
}

/** 변경 전·후 표에도 같은 문장이 있어, 본문을 볼 때는 그 절의 제목 다음 글만 읽는다. */
function sectionText(screen: RenderResult, title: string) {
  return section(screen, title).children[1]?.textContent ?? '';
}

afterEach(cleanup);

describe('방침 화면(/privacy)', () => {
  test('시행일 0시 직전까지는 지금 방침을 보이고 그 위에서 바뀔 내용과 새 방침을 알린다', () => {
    const screen = render(<PolicyOnDate now={midnight.subtract({ milliseconds: 1 })} />);
    expect(screen.getByText(`시행일 ${policyDateText(first.effectiveDate)}`)).toBeDefined();
    const notice = screen.getByRole('region', { name: noticeTitle });
    const change = within(notice).getByRole('table', { name: '절별 변경 내용' });
    const rows = within(change)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent));
    expect(rows).toContainEqual(['추가', '이용권 발급 전 가입 정보 확인을 위한 연락']);
    expect(rows).toContainEqual(['변경 전', first.extensionEatPermission]);
    expect(rows).toContainEqual(['변경 후', second.extensionEatPermission]);
    expect(
      within(notice).getByRole('link', { name: '개정 방침 전문 보기' }).getAttribute('href')
    ).toBe(`/privacy/${second.effectiveDate}`);
    expect(sectionText(screen, '1. 개인정보를 처리하는 목적')).toStartWith(
      first.signupPurposes.join(', ')
    );
    expect(itemRows(screen)).toEqual([
      '회원 가입·로그인',
      '사업장 등록',
      '도입 문의',
      '서비스 이용 중 자동 생성'
    ]);
    expect(sectionText(screen, '13. 방침 변경')).toEndWith(first.previousPolicies);
    expect(screen.queryByRole('link', { name: /^이전 방침/ })).toBeNull();
  });

  test('시행일 0시(서울)부터는 안내를 내리고 새 방침과 이전 방침 링크를 보인다', () => {
    const screen = render(<PolicyOnDate now={midnight} />);
    expect(screen.queryByRole('region', { name: noticeTitle })).toBeNull();
    expect(sectionText(screen, '1. 개인정보를 처리하는 목적')).toStartWith(
      second.signupPurposes.join(', ')
    );
    expect(itemRows(screen)).toEqual([
      '회원 가입·로그인',
      ...second.signupItems.map(([name]) => name),
      '사업장 등록',
      '도입 문의',
      '서비스 이용 중 자동 생성'
    ]);
    const change = section(screen, '13. 방침 변경');
    expect(sectionText(screen, '13. 방침 변경')).toEndWith(second.previousPolicies);
    expect(
      within(change)
        .getByRole('link', { name: /^이전 방침/ })
        .getAttribute('href')
    ).toBe(`/privacy/${first.effectiveDate}`);
    expect(within(change).getByRole('table', { name: '절별 변경 내용' })).toBeDefined();
  });
});
