/**
 * @module 책임: 문구가 뜬 모습을 그릴 때 문구 말고 함께 보일 것 — 뜨는 화면, 둘째 줄, 누를 단추 — 을 정한다(#1596). 글자는 상태 사전에서 읽어
 * 사장님이 보는 패널과 같게 둔다.
 */
import { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import type { HelpSign } from './help-groups';

export type HelpLook =
  /** 추천 값이 그대로 나오고 칩만 붙는다. */
  | { readonly kind: 'value' }
  /** 값 자리에 문구가 크게 선다. */
  | { readonly kind: 'word'; readonly note: string | null }
  | {
      readonly kind: 'state';
      /** 패널이 아니라 사이트 화면에 뜨면 그 화면 이름이다. */
      readonly screen: string | null;
      readonly note: string | null;
      /** 누를 단추의 글이다. */
      readonly action: string | null;
    };

const SITE_SCREENS: Partial<Record<HelpAnchor, string>> = {
  'value-not-yet': '공고 상세',
  'value-not-offered': '공고 상세',
  'value-area-unset': '넣을 공고',
  'business-checking-some': '넣을 공고',
  'firm-unobserved': '내 계정'
};

const CHECKING_NOTE = customerStateCopy('business.checking').detail[0] ?? null;

/** 보기 번호와 날짜다. 실제 사업장의 것이 아니다. */
const EXAMPLE_BUSINESS_NUMBER = '1234567890';
const EXAMPLE_ENDED_ON = Temporal.PlainDate.from('2026-12-28');

const NOTES: Partial<Record<HelpAnchor, string | null>> = {
  'business-checking': CHECKING_NOTE,
  'business-checking-some': CHECKING_NOTE,
  'business-unregistered':
    customerStateCopy('business.unregistered', { businessNumber: EXAMPLE_BUSINESS_NUMBER })
      .detail[0] ?? null,
  'value-pass-ended':
    customerStateCopy('value.pass-ended', { expiresOn: EXAMPLE_ENDED_ON, today: EXAMPLE_ENDED_ON })
      .detail[0] ?? null
};

export function helpLook({ id, code }: HelpSign): HelpLook {
  const note = NOTES[id] ?? null;
  switch (id) {
    case 'value-pass-ending':
      return { kind: 'value' };
    case 'value-pass-waiting':
    case 'value-pass-ended':
      return { kind: 'word', note };
    default:
      return {
        kind: 'state',
        screen: SITE_SCREENS[id] ?? null,
        note,
        action: CUSTOMER_STATES[code].actions[0]?.label ?? null
      };
  }
}
