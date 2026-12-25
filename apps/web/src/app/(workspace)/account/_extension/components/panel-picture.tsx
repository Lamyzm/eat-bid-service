/** @module 책임: eaT 공고 상세 옆에 eatbid 패널이 서는 자리를 그림으로 보인다. 연결 전에는 비어 있는 점선 자리, 연결된 뒤에는 채운 면이다. 값은 지어내 그리지 않는다. */
import { cn } from '@/shared/lib/cn';

const ROWS = [
  { y: 64, width: 104 },
  { y: 84, width: 82 },
  { y: 104, width: 118 },
  { y: 124, width: 66 },
  { y: 144, width: 92 }
] as const;

export function PanelPicture({
  connected,
  className
}: {
  readonly connected: boolean;
  readonly className?: string;
}) {
  return (
    <svg viewBox='0 0 320 166' aria-hidden className={cn('block h-auto', className)}>
      <path d='M14 0h292a14 14 0 0 1 14 14v152H0V14A14 14 0 0 1 14 0z' className='fill-panel' />
      <path d='M14 0h292a14 14 0 0 1 14 14v14H0V14A14 14 0 0 1 14 0z' className='fill-line' />
      {[16, 27, 38].map((x) => (
        <circle key={x} cx={x} cy={14.5} r={3.5} className='fill-panel' />
      ))}
      <text x={16} y={50} fontSize={12} fontWeight={800} className='fill-ink-2'>
        eaT 공고 상세
      </text>
      {ROWS.map(({ y, width }) => (
        <g key={y} className='fill-line'>
          <rect x={16} y={y} width={44} height={9} rx={4.5} />
          <rect x={70} y={y} width={width} height={9} rx={4.5} opacity={0.6} />
        </g>
      ))}
      {connected ? (
        <g>
          <path d='M204 28h116v138H204z' className='fill-tile-ground' />
          <text x={216} y={50} fontSize={12} fontWeight={800} className='fill-tile-ink'>
            eatbid
          </text>
          <rect x={216} y={62} width={92} height={34} rx={8} className='fill-tile-mark' />
          <rect x={216} y={106} width={92} height={9} rx={4.5} className='fill-tile-track' />
          <rect x={216} y={124} width={64} height={9} rx={4.5} className='fill-tile-track' />
        </g>
      ) : (
        <g>
          <path
            d='M204.5 166V28.500H318.5V166'
            strokeWidth={1.8}
            strokeDasharray='5 5'
            className='fill-tile-ground/20 stroke-tile-mark'
          />
          <text
            x={261}
            y={108}
            fontSize={12}
            fontWeight={800}
            textAnchor='middle'
            className='fill-tile-sub'
          >
            eatbid 자리
          </text>
        </g>
      )}
    </svg>
  );
}
