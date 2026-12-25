/**
 * @module 책임: 사이드 패널이 지금 보일 한 장(업체 이름, 계정, 몸, 공고 확인표, 지난 낙찰)을 모은 사실에서 조립하고, 몸마다 어느 칸을 함께 둘지
 * 정하는 규칙을 소유한다. 몸 하나를 고르는 규칙은 panel-body, 무엇을 물을지는 panel-facts가 맡는다.
 */
import type { Temporal } from '@eatbid/domain';

import type { EatBidAbility, EatScreen } from './eat-page';
import { noticeFacts, type NoticeFacts } from './notice-facts';
import { lacksPass, bodyOf, type PanelBody } from './panel-body';
import type { PanelFacts } from './panel-facts';
import { pastAwards, type PastAwards } from './past-awards';

/**
 * eaT가 그 화면에서 말한 것이다: 넣을 수 있는 화면인지(내공고현황에서 연 상세만 금액 칸이 있다)와 eaT의 넣을 수 있음 판정.
 * 패널은 아직 이것을 그리지 않는다 — 아홉 상태 시안에 이 문구가 없어 시안이 정해지면 그린다(#280).
 */
export interface EatBidPlace {
  readonly screen: EatScreen;
  readonly ability: EatBidAbility | null;
}

export interface PanelView {
  readonly firmName: string | null;
  /** 오늘(한국 날짜)이다. 만료일을 `12-15`로 줄일지 연도까지 쓸지 정한다. */
  readonly today: Temporal.PlainDate;
  readonly eatSignedIn: boolean;
  readonly eatbidSignedIn: boolean;
  /** 설정 칸에 보일 사이트 계정이다. 로그인하지 않았으면 null이다. */
  readonly account: string | null;
  /** 공고 상세 화면이 아니면 null이다. */
  readonly bidPlace: EatBidPlace | null;
  readonly body: PanelBody;
  /**
   * 값 아래 확인표다. eaT 공고 상세를 읽었을 때만 있고, 새 버전이 필요하면 두지 않는다. 불러오는 중에는 지금 화면에서 읽은 기초금액과
   * 공고번호만 있고 나머지는 자리만 지킨다.
   */
  readonly notice: NoticeFacts | null;
  /** 이 학교 지난 낙찰이다. 칸을 두지 않을 때는 null이다. */
  readonly past: PastAwards | null;
}

/** 확인표를 두지 않는 몸이다. 공고 상세가 아닌 화면은 표에 끼울 공고가 없다. */
const NO_NOTICE: ReadonlySet<PanelBody['kind']> = new Set(['update-required', 'eat-open-detail']);

/** 지난 낙찰을 보이는 몸이다. 로그인·이용권처럼 먼저 풀 일이 있는 안내에는 두지 않는다. */
const WITH_PAST: ReadonlySet<PanelBody['kind']> = new Set(['checking', 'value', 'mine', 'closed', 'result', 'cancelled', 'no-value']);

export function panelView(facts: PanelFacts): PanelView {
  const firm = facts.reading?.firm ?? null;
  const matchedLabel = facts.match?.kind === 'matched' ? facts.match.label : null;
  const session = facts.session;
  const account = session?.kind === 'signed-in' || session?.kind === 'needs-setup' ? session.account : null;
  const screen = facts.reading?.screen ?? null;
  const base = {
    firmName: firm === null ? null : firm.name ?? matchedLabel,
    today: facts.now.toPlainDate(),
    eatSignedIn: firm !== null,
    eatbidSignedIn: session?.kind === 'signed-in' || session?.kind === 'needs-setup',
    account,
    bidPlace: screen === null ? null : { screen, ability: facts.reading?.ability ?? null },
  };
  const bodyNow = bodyOf(facts);
  const body: PanelBody = bodyNow.kind === 'checking' && facts.stalled === true ? { kind: 'unavailable', referenceId: null } : bodyNow;
  const response = facts.value?.kind === 'answered' ? facts.value.response : null;
  const record = facts.record?.kind === 'answered' ? facts.record.response : null;
  return {
    ...base,
    body,
    notice: NO_NOTICE.has(body.kind) ? null : noticeFacts(facts.reading, response, record, facts.now),
    past: WITH_PAST.has(body.kind) && !(body.kind === 'no-value' && lacksPass(body.state)) ? pastAwards(facts.record, base.today) : null,
  };
}

const WAITS_FOR_SITE: ReadonlySet<PanelBody['kind']> = new Set(['eatbid-sign-in', 'eatbid-setup', 'unregistered', 'forbidden']);

/** 사이트에서 로그인이나 등록을 마쳐야 풀리는 화면인지다. */
export function waitsForSite(facts: PanelFacts): boolean {
  return WAITS_FOR_SITE.has(panelView(facts).body.kind);
}
