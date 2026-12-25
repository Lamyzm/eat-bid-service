/**
 * @module 책임: `eaT에서 열기`를 누르면 무엇을 할지를 브라우저 갈래, 확장의 답, 연결한 적 있는지로 정한다(#1438 상태 표). 모르는 동안에는 확장이 없다고 말하지
 * 않고 eaT 첫 화면을 여는 쪽을 고른다.
 */
import { eatNoticeIdSchema } from '@eatbid/contracts/site-extension';

import type { BrowserKind } from '@/entities/extension-support/utils/browser-kind';

import type { ExtensionPresence } from './extension-presence';

/** 단추가 가리키는 공고다. */
export interface EatNotice {
  /** eaT가 공고에 붙인 번호다. 확장이 이것으로 공고를 연다. */
  readonly externalBidId: string | null;
  /** 사람이 eaT 찾기 칸에 넣는 공고번호다. */
  readonly displayBidNo: string | null;
  readonly school: string;
}

/**
 * - `notice`: 확장이 그 공고를 연다.
 * - `install`: 확장을 더하는 말풍선을 연다.
 * - `front`: eaT 첫 화면을 열고 공고번호를 복사해 준다.
 * - `number`: 공고번호만 복사한다. 확장을 쓸 수 없는 휴대폰과 다른 브라우저다.
 */
export type OpenWay =
  | { readonly kind: 'notice'; readonly noticeId: string }
  | { readonly kind: 'install' }
  | { readonly kind: 'front' }
  | { readonly kind: 'number'; readonly bidNo: string };

export interface OpenWayFacts {
  readonly notice: EatNotice;
  readonly browser: BrowserKind | 'unknown';
  readonly extension: ExtensionPresence;
  /** 이 계정이 확장으로 eaT에 연결한 적이 있는가다. 읽지 못했으면 `null`이다. */
  readonly connectedBefore: boolean | null;
  /** 스토어에서 확장을 받을 수 있는가다. */
  readonly inStore: boolean;
}

export function openWayOf(facts: OpenWayFacts): OpenWay {
  const { notice, browser, extension, connectedBefore, inStore } = facts;
  if (browser === 'not-pc' || browser === 'other-desktop')
    return notice.displayBidNo === null
      ? { kind: 'front' }
      : { kind: 'number', bidNo: notice.displayBidNo };
  const noticeId = eatNoticeIdSchema.safeParse(notice.externalBidId);
  if (extension === 'ready' && noticeId.success) return { kind: 'notice', noticeId: noticeId.data };
  if (extension === 'none' && connectedBefore === false && inStore) return { kind: 'install' };
  return { kind: 'front' };
}
