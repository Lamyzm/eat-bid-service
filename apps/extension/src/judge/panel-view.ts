/**
 * @module 책임: 사이드 패널이 지금 보일 한 장(업체 이름, 계정, 몸, 공고 머리, 지난 낙찰, 넣은 사업장, 최근 1년, 오늘 넣을 공고)을 모은 사실에서
 * 조립하고, 몸마다 어느 칸을 함께 둘지 정하는 규칙을 소유한다. 몸 하나를 고르는 규칙은 panel-body, 무엇을 물을지는 panel-facts가 맡는다.
 */
import type { MyPanelNoticeV1Response } from '@eatbid/contracts/api/v1/me';
import type { Temporal } from '@eatbid/domain';

import { bidAccepted, type EatBidAbility, type EatScreen } from './eat-page';
import { enteredFirms, type EnteredFirms } from './entered-firms';
import { noticeFacts, type NoticeFacts } from './notice-facts';
import { bodyOf, type PanelBody } from './panel-body';
import type { PanelFacts } from './panel-facts';
import { pastAwards, type AwardBase, type PastAwards } from './past-awards';
import { recentYear, type RecentYear } from './recent-year';
import { todayNotices, type TodayNotices } from './today-notices';
import { fixedRate } from './value-gap';

/**
 * eaT가 그 화면에서 말한 것이다: 넣을 수 있는 화면인지(내공고현황에서 연 상세만 금액 칸이 있다)와 eaT의 넣을 수 있음 판정.
 * 패널은 아직 이것을 그리지 않는다 — 시안에 이 문구가 없어 시안이 정해지면 그린다(#280).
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
  /** 바닥에 보일 사이트 계정이다. 로그인하지 않았으면 null이다. */
  readonly account: string | null;
  /** 공고 상세 화면이 아니면 null이다. */
  readonly bidPlace: EatBidPlace | null;
  readonly body: PanelBody;
  /** 공고 머리다. 있으면 공고 화면, null이면 안내 화면이다. 아래 칸 셋은 공고 화면에만, `todayNotices`는 안내 화면에만 있다. */
  readonly notice: NoticeFacts | null;
  /** 이 학교 지난 낙찰이다. 칸을 두지 않을 때는 null이다. */
  readonly past: PastAwards | null;
  readonly firms: EnteredFirms | null;
  readonly year: RecentYear | null;
  readonly todayNotices: TodayNotices | null;
}

/** 공고보다 먼저 풀 일이 있어 공고 머리와 칸을 두지 않는 몸이다. */
const GUIDES: ReadonlySet<PanelBody['kind']> = new Set([
  'update-required', 'eatbid-sign-in', 'eatbid-setup', 'eat-sign-in', 'unregistered', 'eat-open-detail', 'forbidden',
]);

/** 로그인한 계정인데 지금 eaT 화면에 볼 공고가 없는 몸이다. 이때 오늘 넣을 공고를 보인다. */
const WITH_TODAY: ReadonlySet<PanelBody['kind']> = new Set(['checking', 'eat-sign-in', 'unregistered', 'eat-open-detail']);

/** 읽지 못했거나 막힌 몸에는 칸을 두지 않는다. 값을 못 읽은 공고에서 낙찰 이력만 보이면 다시 불러오라는 말이 묻힌다. */
const hasSections = (body: PanelBody): boolean => body.kind !== 'unavailable';

/** 다섯 건을 견줄 기준이다. 넣은 값을 알면 넣은 값이고, 아니면 추천이다. */
function awardBase(body: PanelBody, record: MyPanelNoticeV1Response | null): AwardBase | null {
  switch (body.kind) {
    case 'value':
    case 'closed': return { label: '추천', percent: body.percent };
    case 'mine': {
      if (body.entered !== null) return { label: '넣은 값', percent: body.entered.percent };
      return body.advice?.state === 'value' ? { label: '추천', percent: body.advice.percent } : null;
    }
    case 'result': {
      if (record?.state !== 'opened') return null;
      if (record.own?.value != null) return { label: '넣은 값', percent: fixedRate(record.own.value.rate.value) };
      return record.eatbid.state === 'value' ? { label: '추천', percent: fixedRate(record.eatbid.value.rate.value) } : null;
    }
    default: return null;
  }
}

/** 개찰했거나 취소된 공고에는 넣을 일이 없어 넣은 사업장을 두지 않는다. */
const FINISHED: ReadonlySet<PanelBody['kind']> = new Set(['result', 'cancelled']);

export function panelView(facts: PanelFacts): PanelView {
  const firm = facts.reading?.firm ?? null;
  const matchedLabel = facts.match?.kind === 'matched' ? facts.match.label : null;
  const session = facts.session;
  const screen = facts.reading?.screen ?? null;
  const bodyNow = bodyOf(facts);
  const body: PanelBody = bodyNow.kind === 'checking' && facts.stalled === true ? { kind: 'unavailable', referenceId: null } : bodyNow;
  const response = facts.value?.kind === 'answered' ? facts.value.response : null;
  const record = facts.record?.kind === 'answered' ? facts.record.response : null;
  const firmName = firm === null ? null : firm.name ?? matchedLabel;
  const today = facts.now.toPlainDate();
  const notice = GUIDES.has(body.kind) ? null : noticeFacts(facts.reading, response, record, facts.now);
  const sections = notice !== null && hasSections(body);
  // 세션을 아직 묻는 중이면 로그인한 것으로 보고 목록의 자리를 지킨다. 로그인하지 않았다는 답이 오면 목록 없이 안내만 남는다.
  const listed = notice === null && WITH_TODAY.has(body.kind) && (session === undefined || session.kind === 'signed-in');
  return {
    firmName,
    today,
    eatSignedIn: firm !== null,
    eatbidSignedIn: session?.kind === 'signed-in' || session?.kind === 'needs-setup',
    account: session?.kind === 'signed-in' || session?.kind === 'needs-setup' ? session.account : null,
    bidPlace: screen === null ? null : { screen, ability: facts.reading?.ability ?? null },
    body,
    notice,
    past: sections ? pastAwards(facts.record, today, awardBase(body, record)) : null,
    firms: sections && !FINISHED.has(body.kind) ? enteredFirms(facts.match, facts.record, firmName, bidAccepted(facts.reading)) : null,
    year: sections ? recentYear(facts.record, facts.recentYear) : null,
    todayNotices: listed ? todayNotices(facts.today, facts.now) : null,
  };
}

const WAITS_FOR_SITE: ReadonlySet<PanelBody['kind']> = new Set(['eatbid-sign-in', 'eatbid-setup', 'unregistered', 'forbidden']);

/** 사이트에서 로그인이나 등록을 마쳐야 풀리는 화면인지다. */
export function waitsForSite(facts: PanelFacts): boolean {
  return WAITS_FOR_SITE.has(panelView(facts).body.kind);
}
