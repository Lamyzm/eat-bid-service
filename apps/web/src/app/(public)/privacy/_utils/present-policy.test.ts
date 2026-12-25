import { describe, expect, test } from 'bun:test';

import { POLICY_EDITIONS, type PolicyEdition } from './policy-editions';
import {
  changesBetween,
  policyChanges,
  policyDateText,
  policyStartText,
  policyTermText,
  policyTitle
} from './present-policy';

const [first, second] = POLICY_EDITIONS;
if (second === undefined) throw new Error('견줄 방침이 둘 있어야 한다');

describe('방침의 날짜 글', () => {
  test('알린 날이 있는 방침은 공고일과 시행일을 함께 적는다', () => {
    expect(policyStartText(first)).toBe('시행일 2026년 12월 10일');
    expect(policyStartText(second)).toBe(
      `공고일 ${policyDateText(second.announcedDate ?? '')}, 시행일 ${policyDateText(second.effectiveDate)}`
    );
  });

  test('방침 하나를 따로 연 화면의 제목은 시행일로 서로 다르다', () => {
    expect(policyTitle(first)).toBe('개인정보처리방침(2026년 12월 10일 시행)');
    expect(policyTitle(second)).not.toBe(policyTitle(first));
  });

  test('끝나는 날이 정해진 방침은 적용 기간을 적고 마지막 방침은 시행일을 적는다', () => {
    const last = POLICY_EDITIONS.at(-1) ?? first;
    expect(policyTermText(first)).toMatch(/^2026년 12월 10일 ~ .+ 적용$/);
    expect(policyTermText(last)).toBe(policyStartText(last));
  });
});

describe('변경 전·후', () => {
  test('처음 낸 방침에는 바뀐 내용이 없다', () => {
    expect(policyChanges(first)).toEqual([]);
  });

  test('바뀐 문장은 앞 방침의 문장과 나란히, 더한 목적과 항목은 추가로 적는다', () => {
    expect(policyChanges(second)).toEqual([
      {
        section: '1. 개인정보를 처리하는 목적',
        rows: [{ label: '추가', sentences: ['이용권 발급 전 가입 정보 확인을 위한 연락'] }]
      },
      {
        section: '2. 처리하는 개인정보 항목과 수집 방법',
        rows: [
          {
            label: '추가',
            sentences: second.signupItems.map(
              ([name, items, method]) => `${name}: ${items} (${method})`
            )
          }
        ]
      },
      {
        section: '12. 크롬 확장: eatbid 서버로 보내는 값',
        rows: [{ label: '추가', sentences: second.extensionSentValues }]
      },
      {
        section: '12. 크롬 확장: eaT에서 하는 일',
        rows: [{ label: '추가', sentences: second.extensionOpenInEat }]
      },
      {
        section: '12. 크롬 확장: 확장이 쓰는 권한',
        rows: [
          { label: '변경 전', sentences: [first.extensionEatPermission] },
          { label: '변경 후', sentences: [second.extensionEatPermission] }
        ]
      },
      {
        section: '13. 방침 변경',
        rows: [
          { label: '변경 전', sentences: [first.previousPolicies] },
          { label: '변경 후', sentences: [second.previousPolicies] }
        ]
      }
    ]);
  });

  test('어느 방침의 변경 표에도 같은 절 이름이 두 번 나오지 않는다', () => {
    for (const edition of POLICY_EDITIONS) {
      const sections = policyChanges(edition).map(({ section }) => section);
      expect(new Set(sections).size).toBe(sections.length);
    }
  });

  const before: PolicyEdition = {
    ...first,
    signupItems: [
      ['가입 정보 입력', '이름, 전화번호', '직접 입력'],
      ['약관 동의', '동의 일시', '자동 기록']
    ]
  };

  test('항목의 이름은 그대로 두고 내용만 고쳐도 그 항목의 전과 후를 적는다', () => {
    const after: PolicyEdition = {
      ...before,
      signupItems: [
        ['가입 정보 입력', '이름', '직접 입력'],
        ['약관 동의', '동의 일시', '자동 기록']
      ]
    };
    expect(changesBetween(before, after)).toEqual([
      {
        section: '2. 처리하는 개인정보 항목과 수집 방법',
        rows: [
          { label: '변경 전', sentences: ['가입 정보 입력: 이름, 전화번호 (직접 입력)'] },
          { label: '변경 후', sentences: ['가입 정보 입력: 이름 (직접 입력)'] }
        ]
      }
    ]);
  });

  test('한 절에서 항목을 고치면서 새 항목도 더하면 둘 다 변경 후에 적는다', () => {
    const after: PolicyEdition = {
      ...before,
      signupItems: [
        ['가입 정보 입력', '이름', '직접 입력'],
        ['약관 동의', '동의 일시', '자동 기록'],
        ['추천인', '추천인 이름', '직접 입력']
      ]
    };
    expect(changesBetween(before, after)).toEqual([
      {
        section: '2. 처리하는 개인정보 항목과 수집 방법',
        rows: [
          { label: '변경 전', sentences: ['가입 정보 입력: 이름, 전화번호 (직접 입력)'] },
          {
            label: '변경 후',
            sentences: ['가입 정보 입력: 이름 (직접 입력)', '추천인: 추천인 이름 (직접 입력)']
          }
        ]
      }
    ]);
  });

  test('항목을 지우면 그 항목을 삭제로 적는다', () => {
    const after: PolicyEdition = { ...before, signupItems: before.signupItems.slice(0, 1) };
    expect(changesBetween(before, after)).toEqual([
      {
        section: '2. 처리하는 개인정보 항목과 수집 방법',
        rows: [{ label: '삭제', sentences: ['약관 동의: 동의 일시 (자동 기록)'] }]
      }
    ]);
  });

  test('시행일만 다른 방침 사이에는 바뀐 내용이 없다', () => {
    expect(changesBetween(before, { ...before, effectiveDate: '2027-03-01' })).toEqual([]);
  });
});
