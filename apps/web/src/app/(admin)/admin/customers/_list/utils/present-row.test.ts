import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { customerRow, listBusiness } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { businessesInView, businessFlagsOf, rowExpiryOf, rowStateOf } from './present-row';

const today = Temporal.PlainDate.from('2026-12-30');
const nameOf = (workspaceId: string) => (workspaceId === '9' ? '가나푸드' : null);
/** 끝은 만료일 다음 날 한국 0시다. */
const endsAfter = (expiresOn: string) =>
  Temporal.PlainDate.from(expiresOn)
    .add({ days: 1 })
    .toZonedDateTime('Asia/Seoul')
    .toInstant()
    .toString();

describe('상태 태그', () => {
  test('만료 7일 전 고객은 남은 날을, 만료일 당일은 오늘 만료를 말한다', () => {
    const ending = (expiresOn: string) =>
      rowStateOf(customerRow({ pass: { state: 'ending', endsAt: endsAfter(expiresOn) } }), today);
    expect(ending('2027-01-02')).toEqual({ text: '만료 3일 전', tone: 'caution' });
    expect(ending('2026-12-30').text).toBe('오늘 만료');
  });

  test('새 고객·이용 중·만료·꺼짐을 한 낱말로 말한다', () => {
    const states = [
      customerRow({ isNew: true, pass: { state: 'none', endsAt: null } }),
      customerRow(),
      customerRow({ pass: { state: 'expired', endsAt: endsAfter('2026-12-20') } }),
      customerRow({ pass: { state: 'none', endsAt: null } })
    ].map((customer) => rowStateOf(customer, today).text);
    expect(states).toEqual(['새 고객', '이용 중', '만료', '꺼짐']);
  });
});

describe('만료일 칸', () => {
  test('이용 중이면 남은 날을, 만료면 지난 날을 붙인다', () => {
    expect(rowExpiryOf(customerRow({ pass: { endsAt: endsAfter('2027-01-31') } }), today)).toEqual({
      kind: 'expiry',
      text: '2027-01-31',
      note: '32일 남음',
      late: false
    });
    const expired = customerRow({ pass: { state: 'expired', endsAt: endsAfter('2026-12-20') } });
    expect(rowExpiryOf(expired, today)).toMatchObject({
      text: '12-20',
      note: '10일 지남',
      late: true
    });
  });

  test('곧 만료되는 줄은 태그가 남은 날을 말하므로 날짜만 보인다', () => {
    const ending = customerRow({ pass: { state: 'ending', endsAt: endsAfter('2027-01-02') } });
    expect(rowExpiryOf(ending, today).note).toBeNull();
  });

  test('새 고객은 만료일 대신 신청한 시각을 보인다', () => {
    const fresh = customerRow({
      isNew: true,
      createdAt: '2026-12-29T23:05:00Z',
      pass: { state: 'none', endsAt: null }
    });
    expect(rowExpiryOf(fresh, today)).toMatchObject({
      kind: 'applied',
      text: '12-30 08:05',
      note: '신청'
    });
  });
});

describe('사업장에서 살펴볼 것', () => {
  test('같은 번호를 등록한 고객이 화면에 있으면 이름으로, 없으면 고객 번호로 짚는다', () => {
    const textOf = (ids: readonly string[]) =>
      businessFlagsOf(listBusiness({ sameNumberWorkspaceIds: [...ids] }), nameOf)[0]?.text;
    expect(textOf(['9'])).toBe('가나푸드도 등록');
    expect(textOf(['11'])).toBe('고객 11도 등록');
    expect(textOf(['9', '11', '12'])).toBe('가나푸드 외 2명도 등록');
  });

  test('값이 나가지 않는 까닭은 갈색 태그로 말한다', () => {
    const flags = (['unobserved', 'conflict', 'expired'] as const).map((status) =>
      businessFlagsOf(listBusiness({ status }), () => null).map((flag) => flag.text)
    );
    expect(flags).toEqual([['투찰 기록 못 찾음'], ['eaT 업체가 둘'], []]);
  });

  test('살펴볼 것이 있는 사업장이 앞에 오고 나머지는 등록한 차례다', () => {
    const shown = businessesInView([
      listBusiness({ registeredBusinessId: '1' }),
      listBusiness({ registeredBusinessId: '2' }),
      listBusiness({ registeredBusinessId: '3', status: 'unobserved' })
    ]);
    expect(shown.map((business) => business.registeredBusinessId)).toEqual(['3', '1', '2']);
  });
});
