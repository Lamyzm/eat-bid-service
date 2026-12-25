/**
 * @module 책임: 재생 한 편의 시각표를 정한다. 단계가 언제 끝나는지, 그 안에서 장면이 언제 바뀌는지, 시각 하나가 어느 단계인지를 이 파일만 안다(PDR-0040 결정 10).
 */
/** 뽑힌 번호가 하나씩 밝아지는 시각이다. 큰 글씨와 번호 칸이 함께 쓴다. */
export const BALL = { lead: 150, step: 400 };
/** 하한미달이 가라앉는 시간이다. 점과 명단이 옅어지고 큰 글씨가 그 수를 센다. */
export const SINK = 700;

export type StageName = 'bids' | 'draw' | 'floor' | 'award';

export interface ReplayStage {
  readonly name: StageName;
  readonly label: string;
  readonly start: number;
  /** 끝 장면에서 쉬는 시간까지 센 시각이다. 이 시각의 장면이 단계를 눌렀을 때 멈추는 장면이다. */
  readonly end: number;
  /** 낙찰 표시가 없는 공고의 마지막 단계는 누를 수 없다. */
  readonly reachable: boolean;
}

export interface Timeline {
  readonly stages: readonly ReplayStage[];
  /** 낙찰을 보이는 공고인가다. 아니면 하한까지만 재생한다. */
  readonly awarded: boolean;
  readonly bidsPlaced: number;
  readonly drawStart: number;
  readonly drawEnd: number;
  /** 뽑힌 번호가 모여 예정가격이 되는 시각이다. */
  readonly planned: number;
  readonly floorLine: number;
  readonly belowFloor: number;
  /** 번호 칸이 결과 장면의 모습으로 돌아가기 시작하는 시각이다. */
  readonly drawRests: number;
  readonly awardStart: number;
  readonly awardRing: number;
  readonly headline: number;
  readonly roster: number;
  /** 확대에서 결과 장면으로 물러나기 시작하는 시각이다. */
  readonly pullBack: number;
  readonly end: number;
}

const PER_BID = 52;
const BIDS = { base: 900, least: 1_300, most: 4_600, rest: 800 };
const DRAW = { move: 1_800, rest: 800 };
const FLOOR = { planned: 900, line: 1_900, below: 350, settle: 1_050, rest: 1_200 };
/** 후보 금액이 없으면 번호가 모이는 0.8초가 빠진다. */
const WITHOUT_DRAW = 800;
const AWARD = { ring: 900, headline: 500, roster: 500, pullBack: 3_000, total: 3_800 };
/** 결과 모름은 하한 단계가 끝나기 전에 번호 칸이 돌아온다. */
const RESTS_EARLY = 1_100;

export function timelineOf({
  bidCount,
  withDraw,
  awarded
}: {
  readonly bidCount: number;
  readonly withDraw: boolean;
  readonly awarded: boolean;
}): Timeline {
  const bidsPlaced = Math.min(BIDS.most, Math.max(BIDS.least, BIDS.base + bidCount * PER_BID));
  const drawStart = bidsPlaced + BIDS.rest;
  const drawEnd = drawStart + (withDraw ? DRAW.move + DRAW.rest : 0);
  const skipped = withDraw ? 0 : WITHOUT_DRAW;
  const floorLine = drawEnd + FLOOR.line - skipped;
  const awardStart = floorLine + FLOOR.settle + FLOOR.rest;
  const awardRing = awardStart + AWARD.ring;
  const headline = awardRing + AWARD.headline;
  const end = awardStart + (awarded ? AWARD.total : 0);
  return {
    stages: [
      stage('bids', '넣은 값', 0, drawStart),
      ...(withDraw ? [stage('draw', '고른 번호', drawStart, drawEnd)] : []),
      stage('floor', '하한', drawEnd, awardStart),
      stage('award', awarded ? '낙찰' : '결과 모름', awardStart, end)
    ],
    awarded,
    bidsPlaced,
    drawStart,
    drawEnd,
    planned: drawEnd + FLOOR.planned - skipped,
    floorLine,
    belowFloor: floorLine + FLOOR.below,
    drawRests: awarded ? awardStart : awardStart - RESTS_EARLY,
    awardStart,
    awardRing,
    headline,
    roster: headline + AWARD.roster,
    pullBack: awardStart + AWARD.pullBack,
    end
  };
}

const stage = (name: StageName, label: string, start: number, end: number): ReplayStage => ({
  name,
  label,
  start,
  end,
  reachable: end > start
});

/** 그 시각의 단계다. 단계의 끝 장면은 그 단계에 든다. */
export function stageAt({ stages }: Timeline, time: number): ReplayStage {
  const stage = stages.find(({ end }) => time <= end) ?? stages.at(-1);
  if (stage === undefined) throw new RangeError('단계가 없는 시각표입니다.');
  return stage;
}

/** 단계가 얼마나 지났는가다(0~1). */
export function stageProgress({ start, end }: ReplayStage, time: number): number {
  return end > start ? Math.min(1, Math.max(0, (time - start) / (end - start))) : 0;
}

/** 그 시각까지 찍힌 값의 수다. 점마다 차례대로 같은 간격으로 찍힌다. */
export function placedBids({ bidsPlaced }: Timeline, bidCount: number, time: number): number {
  return Math.min(bidCount, Math.floor((Math.max(0, time) / bidsPlaced) * bidCount + 1e-9));
}

/** 그 차례의 점이 찍히는 시각이다. */
export const bidAppears = ({ bidsPlaced }: Timeline, bidCount: number, turn: number): number =>
  (turn / bidCount) * bidsPlaced;
