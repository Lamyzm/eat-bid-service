/**
 * 다시 보기(#1294)가 보여야 할 상태를 공고 하나에 하나씩 담는다. 보통 공고를 만든 뒤 그 상태에 필요한 값만 바꾼다. 번호와 후보 금액은 `roster.ts`가
 * 만든다. 제품 코드는 import하지 않는다.
 */
import type { Fixed, OpeningBid, OpeningNoticeSource } from './notices';

export const REPLAY_SCENES = [
  'usual',
  'no-candidates',
  'single-bid',
  'unpicked-ball',
  'tied',
  'lower-lost',
  'unknown',
  'withdrawn',
  'unnamed',
  'far-values',
  'many-mine',
  'not-mine',
  'floor-88',
  'other-rate',
  'no-floor'
] as const;
export type ReplayScene = (typeof REPLAY_SCENES)[number];

const FIXED: Partial<Record<ReplayScene, Fixed>> = {
  'not-mine': { own: false },
  'floor-88': { floorRate: '88.000' },
  'other-rate': { floorRate: '80.495' },
  'no-floor': { own: false, floorRate: null }
};

export function staged(
  scene: ReplayScene,
  build: (fixed: Fixed) => OpeningNoticeSource
): OpeningNoticeSource {
  const source = build({ own: true, floorRate: '90.000', ...FIXED[scene] });
  return { ...source, ...changed(scene, source), scene };
}

function changed(
  scene: ReplayScene,
  { base, bids, floorWon, winner }: OpeningNoticeSource
): Partial<OpeningNoticeSource> {
  const above = bids.filter(({ won }) => floorWon === null || won >= floorWon);
  const [first, second, third] = above;
  if (first === undefined || second === undefined || third === undefined) return {};
  const replaced = (from: OpeningBid, to: OpeningBid) =>
    bids.map((bid) => (bid === from ? to : bid));
  switch (scene) {
    case 'single-bid':
      return { bids: [first] };
    case 'tied':
      return { bids: replaced(second, { ...second, won: first.won }) };
    case 'lower-lost':
      return { winner: third };
    case 'unknown':
      return { state: 'unknown', winner: null };
    case 'withdrawn': {
      const left = { ...first, withdrawn: true } as const;
      return { bids: replaced(first, left), winner: second };
    }
    case 'unnamed': {
      const hidden = { ...first, name: null };
      return {
        bids: replaced(first, hidden).map((bid, index) =>
          index % 6 === 0 ? { ...bid, name: null } : bid
        ),
        winner: hidden
      };
    }
    case 'far-values': {
      const far = [0.42, 0.79, 1.004, 1.31].map((times, index) => ({
        ...third,
        supplierPartyId: String(9_990 + index),
        name: `먼값식품 ${index + 1}`,
        won: Math.round(base * times)
      }));
      return { bids: [...bids, ...far].toSorted((left, right) => left.won - right.won), winner };
    }
    default:
      return {};
  }
}
