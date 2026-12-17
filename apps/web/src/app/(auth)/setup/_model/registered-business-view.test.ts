import { describe, expect, test } from 'bun:test';
import type { RegisteredBusiness } from '@eatbid/contracts/api/v1/me';

import {
  businessAccessibleName,
  businessNameText,
  businessNumberDisplay,
  checkBusinessNumberInput,
  supplierStatusText
} from './registered-business-view';

function business(supplier: RegisteredBusiness['supplier']): RegisteredBusiness {
  return {
    businessId: '7',
    businessNumber: '1248100998',
    registeredAt: '2026-09-09T00:00:00Z',
    supplier,
    location: null
  };
}

describe('등록 사업자 표시', () => {
  test('표기는 사람이 읽는 형태로 만들고 저장 값은 그대로 둔다', () => {
    expect(businessNumberDisplay('1248100998')).toBe('124-81-00998');
  });

  test('미관측을 미참여로 바꿔 말하지 않고 내부 말(수집 원본)을 쓰지 않는다', () => {
    expect(supplierStatusText(business({ kind: 'evidence-conflict' }))).toBe(
      '같은 번호로 업체가 둘 나와서 담당자가 확인하고 있어요'
    );
    expect(supplierStatusText(business({ kind: 'unobserved' }))).toBe(
      '이 사업자번호의 투찰 기록을 아직 못 찾았어요'
    );
    expect(supplierStatusText(business({ kind: 'linked', supplierPartyId: '9' }))).toBe(
      'eaT 투찰 기록을 찾았어요'
    );
  });
});

describe('등록 사업자 업체명', () => {
  const linked = business({ kind: 'linked', supplierPartyId: '9' });

  test('원본 명단의 업체명을 번호 앞에 두고 읽기 이름에도 넣는다', () => {
    const named = { ...linked, supplierLabel: '(주)오뚜기축산' };
    expect(businessNameText(named)).toBe('(주)오뚜기축산');
    expect(businessAccessibleName(named)).toBe('등록 사업자 (주)오뚜기축산 124-81-00998');
  });

  test('연결된 업체의 이름이 관측되지 않았으면 미확인이라고 말하고, 옛 서버가 이름을 싣지 않았으면 아무것도 보이지 않는다', () => {
    expect(businessNameText({ ...linked, supplierLabel: null })).toBe('업체 이름 없음');
    expect(businessNameText(linked)).toBeNull();
    expect(businessAccessibleName(linked)).toBe('등록 사업자 124-81-00998');
  });
});

describe('아직 연결되지 않은 번호의 업체명', () => {
  test('기록을 못 찾은 번호 앞에는 업체 이름 없음을 두지 않는다', () => {
    const unobserved = { ...business({ kind: 'unobserved' }), supplierLabel: null };
    expect(businessNameText(unobserved)).toBeNull();
    expect(businessAccessibleName(unobserved)).toBe('등록 사업자 124-81-00998');
  });
});

describe('사업자번호 입력 검증', () => {
  test('하이픈 표기와 공백을 계약이 canonical 숫자로 정규화한다', () => {
    expect(checkBusinessNumberInput(' 124-81-00998 ')).toEqual({
      ok: true,
      businessNumber: '1248100998'
    });
  });

  test('검증번호가 맞지 않는 번호와 자릿수 오류를 거른다', () => {
    for (const value of ['124-81-00997', '12481009', '', 'abcdefghij']) {
      expect(checkBusinessNumberInput(value).ok).toBe(false);
    }
  });

  test('합성 검증 통과 번호는 그대로 canonical 값이 된다', () => {
    expect(checkBusinessNumberInput('9000000016')).toEqual({
      ok: true,
      businessNumber: '9000000016'
    });
    expect(checkBusinessNumberInput('9000000020')).toEqual({
      ok: true,
      businessNumber: '9000000020'
    });
  });
});
