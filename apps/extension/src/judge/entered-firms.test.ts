import { describe, expect, test } from 'bun:test';

import { enteredFirms } from './entered-firms';
import type { BusinessMatch, PanelNoticeFact } from './server-facts';

const business = (businessId: string, label: string | null) => ({ businessId, label });
const matched = (businesses: { businessId: string; label: string | null }[], businessId = '42'): BusinessMatch => ({ kind: 'matched', businessId, label: null, businesses });
const THREE = [business('41', '이든식품'), business('42', '큰들유통'), business('43', null)];
const record = (enteredBusinessIds?: string[]) => ({ kind: 'answered', response: { state: 'open', enteredBusinessIds } }) as unknown as PanelNoticeFact;

describe('넣은 사업장', () => {
  test('등록 순서 그대로 넣음과 지금 로그인한 사업장을 표시하고 넣은 수를 센다', () => {
    expect(enteredFirms(matched(THREE), record(['41', '43']), '큰들유통', false)).toEqual({
      state: 'known',
      count: 2,
      firms: [
        { name: '이든식품', entered: true, me: false },
        { name: '큰들유통', entered: false, me: true },
        { name: '업체 이름 모름', entered: true, me: false },
      ],
    });
  });

  test('사업장이 하나거나 등록되지 않은 사업장이면 칸이 없다', () => {
    expect(enteredFirms(matched([business('42', '큰들유통')]), record(['42']), null, false)).toBeNull();
    expect(enteredFirms({ kind: 'unregistered' }, undefined, null, false)).toBeNull();
    expect(enteredFirms(undefined, undefined, null, false)).toEqual({ state: 'pending' });
  });

  test('eaT 화면이 투찰을 받았다고 하면 서버가 아직 몰라도 지금 사업장을 넣음으로 센다', () => {
    expect(enteredFirms(matched(THREE), record([]), null, true)).toMatchObject({ count: 1 });
    // 기록을 아직 묻는 중이거나 이 칸을 모르는 옛 서버면 확인한 곳이 없는 것이다.
    expect(enteredFirms(matched(THREE), undefined, null, false)).toMatchObject({ count: 0 });
    expect(enteredFirms(matched(THREE), record(), null, false)).toMatchObject({ count: 0 });
  });
});
