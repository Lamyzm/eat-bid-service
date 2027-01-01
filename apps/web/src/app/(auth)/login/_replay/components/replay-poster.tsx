/** @module 책임: 그림이 움직이기 전의 첫 모습 — 파란 칸과 그 안의 흰 로고 — 을 첫 HTML에 싣는다. 이어 그리는 canvas와 같은 수를 써서 이어받아도 튀지 않는다. */
import { LoginTile } from '@/app/(auth)/login/_components/login-tile';
import { LOGO, LOGO_PARTS, LOGO_SHARE } from '../utils/logo-shape';

export function ReplayPoster() {
  return (
    <LoginTile>
      <svg
        aria-hidden
        viewBox={`0 0 ${LOGO.width} ${LOGO.height}`}
        className='login-poster'
        style={{ width: `${LOGO_SHARE.width * 100}%`, height: `${LOGO_SHARE.height * 100}%` }}
      >
        {LOGO_PARTS.map(({ radius, ...part }) => (
          <rect key={part.x} {...part} rx={radius} />
        ))}
      </svg>
    </LoginTile>
  );
}
