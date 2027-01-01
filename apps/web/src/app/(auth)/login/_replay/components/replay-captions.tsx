/** @module 책임: 세 장면의 제목과 설명을 같은 자리에 겹쳐 두고 지금 장면의 것만 보인다. 줄이 갈라져도 되는 곳은 덩이 사이뿐이다. */
import { cn } from '@/shared/lib/cn';

import { REPLAY_SCENES } from '../utils/replay-data';
import type { SceneIndex } from '../utils/replay-shapes';

/** 물결표 뒤에는 빈칸 없이 줄만 나뉠 수 있다. */
const gapAfter = (part: string) => (part.endsWith('~') ? <wbr /> : ' ');

function Line({ parts }: { readonly parts: readonly string[] }) {
  return parts.map((part) => (
    <span key={part}>
      <span className='login-unbroken'>{part}</span>
      {gapAfter(part)}
    </span>
  ));
}

/** `shown`이 null이면 그림이 자리를 잡는 중이라 글을 모두 감춘다. */
export function ReplayCaptions({ shown }: { readonly shown: SceneIndex | null }) {
  return (
    <div className='login-captions'>
      {REPLAY_SCENES.map(({ id, title, detail, example }, index) => (
        <div
          key={id}
          aria-hidden={shown !== index}
          className={cn('login-caption', shown === index && 'login-caption-on')}
        >
          <p className='login-caption-title'>
            {title.map((line) => (
              <span key={line} className='login-caption-line'>
                {line}{' '}
              </span>
            ))}
          </p>
          <p className='login-caption-detail'>
            {detail.map((parts, line) => (
              <span key={parts.join(' ')} className='login-caption-line'>
                {example && line === 0 ? <span className='login-example'>예시</span> : null}
                <Line parts={parts} />
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}
