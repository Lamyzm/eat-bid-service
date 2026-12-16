/**
 * @module 책임: 학교 지난 공고 점 그림의 낱 표지 — 낙찰 점·내 점, 차이 보기의 짝 선과 차이 글, 짚은 점의 팁 내용 — 을 그린다. 그림 틀·축·
 * 짚기는 `past-plot`이 맡는다.
 */
import { diffSentence, ownMinusAward, type PastDot, type PastPair } from '../utils/past-plot';

/** 차이 글끼리 이만큼(px) 안이면 뒤 글을 빼고 팁에 맡긴다 — 한 달에 두 건이면 글이 겹친다. */
const DIFF_LABEL_GAP = 52;
/** 오른쪽 끝에서 이만큼(px) 안의 차이 글은 선 왼쪽에 둔다 — 글 폭(`−0.080%p` 약 64px)과 하한선 이름표 자리를 함께 비킨다. */
const DIFF_FLIP_PX = 110;
/** 이보다 좁은 그림에서는 차이 글을 그리지 않고 팁에 맡긴다 — 375에서 글이 점과 하한선 글자 위에 얹혔다. */
const DIFF_LABEL_MIN_PLOT_PX = 480;

export function PairLines({
  pairs,
  plotRight
}: {
  readonly pairs: readonly PastPair[];
  readonly plotRight: number;
}) {
  let lastLabelX = Number.NEGATIVE_INFINITY;
  return pairs.map((pair) => {
    const showLabel = plotRight >= DIFF_LABEL_MIN_PLOT_PX && pair.x - lastLabelX >= DIFF_LABEL_GAP;
    if (showLabel) lastLabelX = pair.x;
    return (
      <g key={pair.id} aria-hidden='true'>
        <line
          x1={pair.x}
          x2={pair.x}
          y1={pair.awardY}
          y2={pair.ownY}
          className='stroke-ink-3'
          strokeWidth={1.5}
        />
        {showLabel ? (
          <text
            // 하한선·가운데 점선 위에 걸려도 읽히게 판 색 테두리를 글 뒤에 깐다. 오른쪽 끝 가까이는 선 왼쪽에 둔다.
            x={pair.x > plotRight - DIFF_FLIP_PX ? pair.x - 7 : pair.x + 7}
            y={(pair.awardY + pair.ownY) / 2 + 4}
            textAnchor={pair.x > plotRight - DIFF_FLIP_PX ? 'end' : 'start'}
            paintOrder='stroke'
            strokeWidth={3}
            strokeLinejoin='round'
            className='fill-ink-2 stroke-panel text-label font-semibold tabular-nums'
          >
            {pair.diffText}
          </text>
        ) : null}
      </g>
    );
  });
}

export function Tip({
  dot,
  businessName
}: {
  readonly dot: PastDot;
  readonly businessName: string;
}) {
  const { row } = dot;
  const diff = ownMinusAward(row, dot.own);
  // 첫 줄은 사장님이 eaT에서 보는 기초금액 대비 % 값이다. 하한선과의 차(%p)는 세로축이 말하므로 아랫줄로 둔다.
  if (dot.kind === 'own')
    return (
      <div className='grid gap-0.5 text-table tabular-nums'>
        <span className='font-semibold text-ink-1'>
          {businessName} 내 값 {dot.own?.valueText ?? '–'}
        </span>
        <span>{row.dateText} 개찰</span>
        <span>{dot.below ? '하한미달' : '하한선 위'}</span>
        {diff === null ? null : <span>{diffSentence(diff)}</span>}
      </div>
    );
  return (
    <div className='grid gap-0.5 text-table tabular-nums'>
      <span className='font-semibold text-ink-1'>낙찰 값 {row.winningText ?? '–'}</span>
      <span>{row.dateText} 개찰</span>
      <span>하한선과 차이 {row.gapText}</span>
      <span>참여 {row.biddersText}</span>
      {row.winnerName === null ? null : <span>낙찰 업체 {row.winnerName}</span>}
    </div>
  );
}

export function Dot({ dot, active }: { readonly dot: PastDot; readonly active: boolean }) {
  if (dot.kind === 'own')
    return (
      <circle
        cx={dot.x}
        cy={dot.y}
        r={active ? 6.5 : 5}
        // 내 점은 하한 위면 파랑, 하한미달이면 빨강으로 채운다(사장님 결정 2026-12-16·확정 시안 core9, screen-system §9.3).
        className={dot.below ? 'fill-danger stroke-panel' : 'fill-brand stroke-panel'}
        strokeWidth={active ? 2.5 : 1.5}
      />
    );
  return (
    <circle
      cx={dot.x}
      cy={dot.y}
      r={active ? 6 : 4.5}
      className='fill-ink-1 stroke-panel'
      strokeWidth={2}
    />
  );
}
