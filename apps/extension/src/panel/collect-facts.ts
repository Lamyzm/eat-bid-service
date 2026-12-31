/**
 * @module 책임: 사이드 패널이 Server 사실을 judge가 정한 순서대로 하나씩 묻는 고리와, 공고를 옮겨도 다시 묻지 않을 두 답(사업장의 최근 1년, 계정의 오늘
 * 넣을 공고)을 얼마 동안 들고 있을지를 소유한다. 그리는 때와 사용자가 누른 일은 controller가 맡는다.
 */
import type { PanelRecentYearWire } from '@eatbid/contracts/api/v1/me';

import { nextRequest, type NextRequest, type PanelFacts } from '../judge/panel-facts';
import { recentYearIn } from '../judge/recent-year';
import {
  bidValueFact, matchBusiness, panelNoticeFact, panelTodayFact, passFact, sessionFact, type PanelTodayFact, type ServerResult,
} from '../judge/server-facts';

export interface FactPorts {
  session(): Promise<ServerResult>;
  businesses(): Promise<ServerResult>;
  bidValue(businessId: string, bidNo: string): Promise<ServerResult>;
  /** 보는 공고의 지난 낙찰, 넣은 사업장과 개찰 결과다(`getMyPanelNotice`). `recentYear`면 최근 1년도 묻는다. */
  panelNotice(businessId: string, bidNo: string, recentYear: boolean): Promise<ServerResult>;
  /** 계정의 오늘 넣을 공고다(`listMyPanelTodayNotices`). */
  panelToday(): Promise<ServerResult>;
  /** 계정 이용권의 기간이다(`getMyReadiness`). */
  readiness(): Promise<ServerResult>;
}

/** 결과 화면의 숫자는 개찰 결과가 들어올 때만 바뀐다. 공고를 몇 건 넘겨 보는 동안은 같은 숫자다. */
const RECENT_YEAR_KEPT_MS = 10 * 60_000;
/** 목록 화면과 공고 상세를 오갈 때마다 다시 묻지 않을 만큼만 든다. 넣고 돌아오면 `넣음`이 곧 붙어야 해 짧다. */
const TODAY_KEPT_MS = 60_000;

/** 답 하나를 그 주인(사업장이나 계정)과 함께 정한 시간만 든다. 주인이 바뀌면 버린다 — 다른 사업장의 숫자를 보이지 않는다. */
class Kept<Value> {
  private held: { readonly owner: string; readonly value: Value; readonly until: number } | null = null;

  constructor(private readonly forMs: number, private readonly clock: () => number) {}

  get(owner: string): Value | undefined {
    return this.held !== null && this.held.owner === owner && this.clock() < this.held.until ? this.held.value : undefined;
  }

  put(owner: string, value: Value): void {
    this.held = { owner, value, until: this.clock() + this.forMs };
  }
}

/** `elapsedMs`는 흐른 시간만 재는 시계다. 날짜를 읽지 않는다. */
export function createFactCollector(ports: FactPorts, elapsedMs: () => number) {
  const years = new Kept<PanelRecentYearWire>(RECENT_YEAR_KEPT_MS, elapsedMs);
  const lists = new Kept<PanelTodayFact>(TODAY_KEPT_MS, elapsedMs);

  /** 목록의 주인은 로그인한 계정이다. 이름 없는 계정끼리는 가를 수 없어 들고 있지 않는다. */
  const accountOf = ({ session }: PanelFacts): string | null => (session?.kind === 'signed-in' ? session.account : null);

  /** 들고 있는 답을 먼저 끼운다. 그러면 judge가 그것을 다시 묻지 않는다. */
  function withKept(facts: PanelFacts): PanelFacts {
    const businessId = facts.match?.kind === 'matched' ? facts.match.businessId : null;
    const account = accountOf(facts);
    const recentYear = facts.recentYear ?? (businessId === null ? undefined : years.get(businessId));
    const today = facts.today ?? (account === null ? undefined : lists.get(account));
    return { ...facts, ...(recentYear === undefined ? {} : { recentYear }), ...(today === undefined ? {} : { today }) };
  }

  async function ask(request: Exclude<NextRequest, { kind: 'none' }>, facts: PanelFacts): Promise<Partial<PanelFacts>> {
    switch (request.kind) {
      case 'session': return { session: sessionFact(await ports.session()) };
      case 'businesses': return { match: matchBusiness(await ports.businesses(), request.businessNumber) };
      case 'bid-value': return { value: bidValueFact(await ports.bidValue(request.businessId, request.bidNo)) };
      case 'pass': return { pass: passFact(await ports.readiness()) };
      case 'panel-notice': {
        const record = panelNoticeFact(await ports.panelNotice(request.businessId, request.bidNo, request.recentYear));
        const year = recentYearIn(record);
        if (year !== undefined) years.put(request.businessId, year);
        return { record };
      }
      case 'panel-today': {
        const today = panelTodayFact(await ports.panelToday());
        const account = accountOf(facts);
        // 실패는 들고 있지 않는다. 다음에 다시 모을 때 바로 다시 묻는다.
        if (account !== null && today.kind !== 'unavailable') lists.put(account, today);
        return { today };
      }
    }
  }

  return {
    /** 다음에 물을 것이다. 들고 있는 답을 끼운 사실과 함께 낸다. */
    next(facts: PanelFacts): { readonly facts: PanelFacts; readonly request: NextRequest } {
      const filled = withKept(facts);
      return { facts: filled, request: nextRequest(filled) };
    },
    ask,
  };
}
