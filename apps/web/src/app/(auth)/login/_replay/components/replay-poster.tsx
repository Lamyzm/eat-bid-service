/**
 * @module 책임: 그림의 첫 순간을 서버가 SVG로 그려 첫 HTML에 싣는다. 이어 그리는 canvas와 같은 함수에서 나온 모양이라 canvas가 이어받아도 튀지 않는다.
 */
import { replayFrame } from '../utils/replay-frame';
import { FACE_RADIUS, HOUR_HAND, MINUTE_HAND, PIN_RADIUS } from '../utils/replay-layout';

const NOON = { hour: 0, minute: 0 } as const;

const rounded = (value: number) => Number(value.toFixed(2));

export function ReplayPoster() {
  const { boxes } = replayFrame(0, NOON, true);
  return (
    <svg aria-hidden viewBox='0 0 200 200' className='login-figure'>
      <circle cx='100' cy='100' r={FACE_RADIUS} className='login-face' />
      {boxes.map(({ x, y, width, height, radius, rotation }) => (
        <rect
          key={rotation}
          x={rounded(x - width / 2)}
          y={rounded(y - height / 2)}
          width={width}
          height={height}
          rx={radius}
          transform={`rotate(${rotation} ${rounded(x)} ${rounded(y)})`}
          className='login-ray'
        />
      ))}
      {[HOUR_HAND, MINUTE_HAND].map(({ length, width }) => (
        <path
          key={length}
          d={`M100 100V${100 - length}`}
          strokeWidth={width}
          className='login-hand'
        />
      ))}
      <circle cx='100' cy='100' r={PIN_RADIUS} className='login-hand-pin' />
    </svg>
  );
}
