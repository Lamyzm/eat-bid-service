/** @module 책임: 재생이 결과 장면에 이르면 그 공고의 결과를 낭독기에 한 문장으로 읽어 준다. 그림은 낭독기가 읽지 못한다. */
'use client';

import { usePlayer } from '../hooks/use-player';
import { spokenResult } from '../utils/headline';
import type { Player } from '../utils/player';
import type { Film } from '../utils/replay-picture';

/** 읽어 주는 자리는 늘 있어야 한다. 글과 함께 생기면 낭독기가 놓친다. */
export function ReplayVoice({
  film,
  school
}: {
  readonly film: Film | null;
  readonly school: string;
}) {
  return (
    <p aria-live='polite' className='sr-only'>
      {film === null ? null : <Result film={film} school={school} />}
    </p>
  );
}

function Result({ film, school }: { readonly film: Film; readonly school: string }) {
  const ended = usePlayer(film.player, hasEnded);
  return ended ? spokenResult(film.replay, school) : null;
}

const hasEnded = ({ ended }: Player) => ended;
