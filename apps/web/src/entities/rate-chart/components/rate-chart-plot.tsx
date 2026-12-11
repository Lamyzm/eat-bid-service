/** @module 책임: 투찰률 그래프 표시 모델의 좌표를 SVG 표지(눈금·달 칸·띠·선·점·축 밖 세모·하한선·라벨·달별 칸 줄)로 옮긴다. 셈은 하지 않는다. */
import type { Dot, RateChartView } from '../utils/present-rate-chart';

/** 점 색 뜻: 낙찰 값 파랑, 내 값 검정, 하한미달 붉음, 넣은 공고 하나(심화 분석) 옅은 회색. */
const DOT_CLASS: Record<Dot['tone'], string> = {
  winning: 'fill-brand',
  mine: 'fill-ink-1',
  'mine-won': 'fill-ink-1',
  submitted: 'fill-ink-3 opacity-45',
  below: 'fill-danger'
};

/** 축 밖 점의 세모다. 축 가장자리 안쪽에 붙어 바깥(아래면 아래, 위면 위)을 가리킨다. 점 색 뜻은 둥근 점과 같다. */
function EdgeMark({ dot }: { readonly dot: Dot }) {
  const tip = dot.y;
  const base = dot.edge === 'low' ? dot.y - 9 : dot.y + 9;
  return (
    <g>
      <title>{dot.title}</title>
      <polygon
        points={`${dot.x - 6},${base} ${dot.x + 6},${base} ${dot.x},${tip}`}
        strokeWidth={dot.tone === 'submitted' ? 0 : 1.5}
        strokeLinejoin='round'
        className={`stroke-panel ${dot.tone === 'submitted' ? 'fill-ink-2' : DOT_CLASS[dot.tone]}`}
      />
    </g>
  );
}

function DotMark({ dot }: { readonly dot: Dot }) {
  if (dot.edge !== null) return <EdgeMark dot={dot} />;
  return (
    <g>
      <title>{dot.title}</title>
      {dot.tone === 'mine-won' ? (
        <circle cx={dot.x} cy={dot.y} r={dot.r + 2.5} className='fill-brand' />
      ) : null}
      <circle
        cx={dot.x}
        cy={dot.y}
        r={dot.r}
        strokeWidth={dot.tone === 'submitted' ? 0 : 2}
        className={`stroke-panel ${DOT_CLASS[dot.tone]}`}
      />
    </g>
  );
}

export function RateChartPlot({ view }: { readonly view: RateChartView }) {
  const { scale, columns } = view;
  const left = columns[0]?.x ?? 0;
  const bottomOfRows = view.rowsTop + view.rows.length * view.rowHeight;
  return (
    <svg
      viewBox={`0 0 ${view.width} ${view.height}`}
      role='img'
      aria-label={view.summary}
      className='block h-auto w-full overflow-visible font-sans tabular-nums'
    >
      {/* 세로 눈금과 이름 */}
      <text x={0} y={scale.top + 4} className='fill-ink-2 text-label'>
        <tspan x={0}>기초금액</tspan>
        <tspan x={0} dy={17}>
          대비 %
        </tspan>
      </text>
      {scale.ticks.map((tick) => (
        <g key={tick.value}>
          <line
            x1={left}
            x2={view.plotRight}
            y1={tick.y}
            y2={tick.y}
            className='stroke-line'
            strokeWidth={1}
          />
          <text x={left - 10} y={tick.y + 5} textAnchor='end' className='fill-ink-2 text-label'>
            {tick.text}
          </text>
        </g>
      ))}

      {/* 하한선 범위 띠(심화 분석) */}
      {view.bands.map((band) => (
        <rect
          key={band.key}
          x={band.x}
          y={band.y1}
          width={band.width}
          height={Math.max(band.y2 - band.y1, 2)}
          rx={4}
          className='fill-line'
        />
      ))}

      {/* 달 칸: 마우스를 올리면 안내선과 그 달 숫자 */}
      {columns.map((column) => (
        <g key={column.key} className='group'>
          <title>{column.title}</title>
          <rect
            x={column.x}
            y={scale.top}
            width={column.width}
            height={bottomOfRows - scale.top}
            className='fill-transparent'
          />
          <line
            x1={column.center}
            x2={column.center}
            y1={scale.top}
            y2={view.baseline}
            strokeDasharray='2 3'
            className='invisible stroke-ink-3 group-hover:visible'
          />
          {column.yearBoundary ? (
            <line
              x1={column.x}
              x2={column.x}
              y1={view.baseline}
              y2={view.height}
              className='stroke-line'
              strokeWidth={1}
            />
          ) : null}
        </g>
      ))}
      <line
        x1={left}
        x2={view.plotRight}
        y1={view.baseline}
        y2={view.baseline}
        className='stroke-ink-3'
        strokeWidth={1}
      />

      {/* 점: 하한미달은 맨 위에 */}
      {view.dots.map((dot) => (
        <DotMark key={dot.key} dot={dot} />
      ))}

      {/* 평균 선(심화 분석). 하한선 평균은 점선, 표본 적은 달에 닿는 구간도 점선이다. */}
      {view.lines.map((line) => (
        <g key={line.key} aria-hidden>
          {line.segments.map((segment) => (
            <line
              key={`${segment.from[0]}`}
              x1={segment.from[0]}
              y1={segment.from[1]}
              x2={segment.to[0]}
              y2={segment.to[1]}
              strokeWidth={line.key === 'floor' ? 1.5 : 2.5}
              strokeDasharray={line.key === 'floor' ? '5 4' : segment.sparse ? '4 4' : undefined}
              className={
                line.key === 'winning'
                  ? 'stroke-brand'
                  : line.key === 'mine'
                    ? 'stroke-ink-1'
                    : 'stroke-ink-2'
              }
            />
          ))}
          {line.key === 'floor'
            ? null
            : line.markers.map((marker) => (
                <circle
                  key={marker.key}
                  cx={marker.x}
                  cy={marker.y}
                  r={5}
                  strokeWidth={2}
                  className={
                    marker.sparse
                      ? `fill-panel ${line.key === 'winning' ? 'stroke-brand' : 'stroke-ink-1'}`
                      : `stroke-panel ${line.key === 'winning' ? 'fill-brand' : 'fill-ink-1'}`
                  }
                />
              ))}
        </g>
      ))}

      {/* 하한선: 공고마다 짧은 점선, 점보다 앞 층 */}
      {view.floorMarks.map((mark) => (
        <line
          key={mark.key}
          x1={mark.x1}
          x2={mark.x2}
          y1={mark.y}
          y2={mark.y}
          strokeWidth={2}
          strokeDasharray='4 3'
          className='stroke-ink-2'
        />
      ))}

      {/* 선 끝 이름 */}
      {view.endLabels.map((label) => (
        <g key={label.key}>
          <polyline
            points={`${label.anchor[0] + 6},${label.anchor[1]} ${view.plotRight + 8},${label.y} ${view.plotRight + 14},${label.y}`}
            fill='none'
            strokeWidth={1}
            className='stroke-ink-3'
          />
          <text x={view.plotRight + 18} y={label.y + 5} className='fill-ink-1 text-label font-bold'>
            {label.text}
          </text>
        </g>
      ))}

      {/* 하한미달 라벨: 점 밑 한 줄, 곧은 리더선 */}
      {view.floorLabels.map((label) => (
        <g key={label.key}>
          <line
            x1={label.x}
            x2={label.x}
            y1={label.pointY + label.pointR + 1}
            y2={label.labelY - 15}
            strokeWidth={1}
            className='stroke-danger'
          />
          <text
            x={label.center}
            y={label.labelY}
            textAnchor='middle'
            strokeWidth={4}
            strokeLinejoin='round'
            paintOrder='stroke'
            className='fill-danger stroke-panel text-label font-bold'
          >
            {label.text}
          </text>
        </g>
      ))}

      {/* 달 이름과 달별 칸 */}
      {columns.map((column) => (
        <text
          key={column.key}
          x={column.center}
          y={view.baseline + 22}
          textAnchor='middle'
          className='fill-ink-1 text-label font-bold'
        >
          {column.label}
        </text>
      ))}
      {view.rows.map((row, rowIndex) => (
        <g key={row.key}>
          <text
            x={0}
            y={view.rowsTop + rowIndex * view.rowHeight + 15}
            className='fill-ink-1 text-label font-semibold'
          >
            {row.label}
          </text>
          {row.cells.map((cell, index) => {
            return (
              <text
                key={columns[index]!.key}
                x={columns[index]!.center}
                y={view.rowsTop + rowIndex * view.rowHeight + 15}
                textAnchor='middle'
                className={`text-label ${cell.alert ? 'fill-danger font-bold' : 'fill-ink-1'}`}
              >
                {cell.text}
              </text>
            );
          })}
        </g>
      ))}
      {columns.map((column) =>
        column.yearLabel === null ? null : (
          <text
            key={`year-${column.key}`}
            x={column.center}
            y={bottomOfRows + 17}
            textAnchor='middle'
            className='fill-ink-2 text-label'
          >
            {column.yearLabel}
          </text>
        )
      )}
    </svg>
  );
}
