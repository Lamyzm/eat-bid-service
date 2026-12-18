/**
 * @module 책임: 서버 분포 구간(하한선 아래 한 칸·0~+0.3%p 0.01%p 칸·그 위 한 칸, `bins=fine`)을 분포 그림 표시 모델로 옮긴다 — 축
 * 범위, 그림 밖 건수, 가운데 선, 우리 사업장이 넣은 자리 점.
 *
 * 구간 경계는 응답이 싣고 화면은 다시 선언하지 않는다(계약 `areaDistributionBinSchema`). 그림은 고른 폭의 칸만 막대로 두고, 폭이 다른
 * 칸(1%p 위 넓은 칸)은 건수 글로만 말한다 — 폭이 다른 막대를 나란히 두면 높이가 거짓말을 한다.
 */
import type {
  AreaDistributionBin,
  AreaDistributionV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type {
  DistributionBin,
  DistributionMark,
  DistributionView
} from './distribution-view';

/**
 * 축 오른쪽 끝(하한선 위 %p)이다. 확정 시안 core9가 0~+0.3%p를 그리고 그 위는 건수 글로 접는다 — 낙찰 값이 하한선 바로 위에 몰려 1%p까지
 * 펴면 막대 하나에 몰리고 나머지가 바닥에 붙는다(#1109). 서버의 고운 칸(0.01%p)이 여기까지다.
 */
const AXIS_MAX = '0.3';
/**
 * 축 왼쪽 끝이다. 하한선 아래 칸은 고른 칸 폭 하나지만 축은 그보다 넓게 연다 — 하한미달 면이 축의 1/7쯤 돼야 `하한선`·`하한미달`
 * 이름표가 면 안에 든다(시안의 하한미달 면 비율과 같다). 이보다 아래로 넣은 값은 맨 왼쪽에 모아 그린다.
 */
const AXIS_MIN = '-0.05';
/** 눈금은 넷이다(시안 `0 · +0.1%p · +0.2%p · +0.3%p`). */
const TICKS = ['0', '0.1', '0.2', '0.3'] as const;

const num = (text: string) => Number(text);

/** 그림 안 막대가 되는 칸인가: 양끝이 있고 0~1%p 안이다. */
function inAxis(bin: AreaDistributionBin): bin is AreaDistributionBin & {
  fromPp: NonNullable<AreaDistributionBin['fromPp']>;
  toPp: NonNullable<AreaDistributionBin['toPp']>;
} {
  return (
    bin.fromPp !== null &&
    bin.toPp !== null &&
    num(bin.fromPp.value) >= 0 &&
    num(bin.toPp.value) <= num(AXIS_MAX)
  );
}

export function presentAreaDistribution(input: {
  readonly response: AreaDistributionV1Response;
  /** 낙찰 값 가운데(하한선 위 %p)다. 표본이 모자라 비웠으면 null이다. */
  readonly medianPp: string | null;
  /** 우리 사업장이 넣은 자리(하한선과의 차 %p와 누가·언제 넣었는지)다. */
  readonly marks: readonly DistributionMark[];
}): DistributionView {
  const bins = input.response.bins;
  const inside = bins.filter(inAxis);
  const first = inside[0];
  // 하한선 아래 칸은 아래 끝이 없다. 그림에는 고른 칸 하나 폭으로 하한선 바로 왼쪽에 둔다 — 하한미달 낙찰도 막대로 보이게.
  const width = first === undefined ? 0.01 : num(first.toPp.value) - num(first.fromPp.value);
  const minPp = AXIS_MIN;
  const below = bins.find((bin) => bin.fromPp === null);
  const viewBins: DistributionBin[] = [
    ...(below === undefined
      ? []
      : [{ fromPp: (-width).toFixed(2), toPp: '0', count: below.count }]),
    ...inside.map((bin) => ({ fromPp: bin.fromPp.value, toPp: bin.toPp.value, count: bin.count }))
  ];
  const total = bins.reduce((sum, bin) => sum + bin.count, 0);
  const shown = viewBins.reduce((sum, bin) => sum + bin.count, 0);
  return {
    axis: { minPp, maxPp: AXIS_MAX, ticksPp: TICKS },
    bins: viewBins,
    total,
    overflowCount: total - shown,
    medianPp: input.medianPp,
    marks: input.marks
  };
}
