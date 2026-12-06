/**
 * @module 책임: 사이드 패널이 eaT 읽기와 Server 사실을 judge가 정한 순서대로 모으고, 바뀔 때마다 다시 모아 그리는 panel 칸의 흐름을
 * 소유한다. 크롬 API와 메시지는 진입점이 `PanelPorts`로 넘긴다.
 */
import { parseEatPageReading } from '../judge/eat-page';
import { nextRequest, panelView, type PanelFacts } from '../judge/panel-view';
import { bidValueFact, matchBusiness, sessionFact, type ServerResult } from '../judge/server-facts';
import { renderPanel } from './render';

export interface PanelPorts {
  /** 지금 창에서 보고 있는 탭의 eaT 읽기다. eaT 탭이 아니거나 답이 없으면 null이다. */
  readEatPage(): Promise<unknown>;
  session(): Promise<ServerResult>;
  businesses(): Promise<ServerResult>;
  bidValue(businessId: string, bidNo: string): Promise<ServerResult>;
  openSite(page: 'login' | 'setup' | 'home', businessNumber?: string): void;
  openPractice(): void;
  /** 다시 모을 때다(탭 바뀜, eaT 화면 바뀜, 사이트 로그인 탭 닫힘, 패널이 다시 보임). */
  onRefresh(listener: () => void): void;
  readonly version: string;
}

/**
 * 한 번 모으기는 judge의 `nextRequest`가 "없음"을 낼 때까지 한 단계씩 묻는다. 앞 단계가 막히면 뒤 요청을 보내지 않는다.
 *
 * 모으는 사이에 다시 모으기가 시작되면 앞의 결과는 버린다. 늦게 끝난 옛 요청이 새 업체·새 공고 화면을 덮으면 다른 업체의 값이 보인다.
 */
export function startPanel(root: Element, ports: PanelPorts): void {
  let generation = 0;
  const draw = (facts: PanelFacts) => renderPanel(root, panelView(facts), ports.version, {
    openPractice: ports.openPractice,
    signIn: () => ports.openSite('login'),
    openSetup: () => ports.openSite('setup'),
    register: (businessNumber) => ports.openSite('setup', businessNumber),
    signOutOnSite: () => ports.openSite('home'),
    retry: () => void collect(),
  });

  async function collect(): Promise<void> {
    generation += 1;
    const mine = generation;
    const current = () => mine === generation;
    let facts: PanelFacts = { reading: parseEatPageReading(await ports.readEatPage().catch(() => null)), session: undefined };
    if (!current()) return;
    draw(facts);
    for (;;) {
      const next = nextRequest(facts);
      if (next.kind === 'none') break;
      if (next.kind === 'session') facts = { ...facts, session: sessionFact(await ports.session()) };
      else if (next.kind === 'businesses') facts = { ...facts, match: matchBusiness(await ports.businesses(), next.businessNumber) };
      else facts = { ...facts, value: bidValueFact(await ports.bidValue(next.businessId, next.bidNo)) };
      if (!current()) return;
    }
    draw(facts);
  }

  ports.onRefresh(() => void collect());
  void collect();
}
