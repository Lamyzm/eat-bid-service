/**
 * @module 책임: 글이 뜬 모습을 그릴 때 글 말고 함께 보일 것 — 뜨는 화면, 둘째 문장, 누를 단추 — 을 정한다(#1713). 글자는 상태 사전에서 읽어 사용자가 보는 화면과 같게 둔다.
 */
import { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import type { HelpSign } from '@/app/(help)/help/_utils/help-signs';

export type SignLook =
  /** 추천 값이 그대로 나오고 사업장 이름 옆에 만료일만 붙는다. */
  | { readonly kind: 'chip'; readonly chip: string }
  /** 값 자리에 글이 크게 선다. */
  | { readonly kind: 'word'; readonly note: string }
  | {
      readonly kind: 'state';
      /** 확장이 아니라 사이트 화면에 뜨면 그 화면 이름이다. */
      readonly screen: string | null;
      readonly note: string | null;
      /** 누를 단추의 글이다. */
      readonly action: string | null;
    };

const SITE_SCREENS: Partial<Record<HelpAnchor, string>> = {
  'value-not-yet': '공고 상세',
  'value-not-offered': '공고 상세',
  'business-checking-some': '넣을 공고',
  'firm-unobserved': '내 계정'
};

/** 보기 번호와 날짜다. 실제 사업장의 것이 아니고, 그림을 미리 그려 두므로 오늘 날짜를 쓰지 않는다. */
const EXAMPLE_BUSINESS_NUMBER = '9000010023';
const EXAMPLE_TODAY = Temporal.PlainDate.from('2027-01-07');
const EXAMPLE_ENDS_ON = Temporal.PlainDate.from('2027-01-12');

const firstDetail = (detail: readonly string[]) => detail[0] ?? null;

const NOTES: Partial<Record<HelpAnchor, string | null>> = {
  'business-checking': firstDetail(customerStateCopy('business.checking').detail),
  'business-checking-some': firstDetail(customerStateCopy('business.checking').detail),
  'business-unregistered': firstDetail(
    customerStateCopy('business.unregistered', { businessNumber: EXAMPLE_BUSINESS_NUMBER }).detail
  )
};

export function signLook({ slug, code }: HelpSign): SignLook {
  switch (slug) {
    case 'value-pass-ending': {
      const facts = { expiresOn: EXAMPLE_ENDS_ON, today: EXAMPLE_TODAY };
      return { kind: 'chip', chip: customerStateCopy('value.pass-ending', facts).title };
    }
    case 'value-pass-ended': {
      const facts = { expiresOn: EXAMPLE_ENDS_ON, today: EXAMPLE_ENDS_ON };
      return {
        kind: 'word',
        note: firstDetail(customerStateCopy('value.pass-ended', facts).detail) ?? ''
      };
    }
    default:
      return {
        kind: 'state',
        screen: SITE_SCREENS[slug] ?? null,
        note: NOTES[slug] ?? null,
        action: CUSTOMER_STATES[code].actions[0]?.label ?? null
      };
  }
}
