/** @module 책임: 서버에서 늦게(읽기 마감만큼) 오는 기본 모습과 읽기에 실패한 기본 모습의 표본을 그린다. 실제 화면의 칸도 이처럼 서버가 그린 내용을 받는다. */
import type { ElapsedMilliseconds } from '@eatbid/domain';
import { connection } from 'next/server';

import { requestBudget } from '@/shared/lib/time-policy';
import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

const SLOW: ElapsedMilliseconds = requestBudget.serverRead;

export async function SlowFace() {
  await connection();
  await new Promise((resolve) => setTimeout(resolve, SLOW));
  return (
    <>
      <TileNumber unit='건'>42</TileNumber>
      <TileCaption>10곳이 넣을 수 있는 공고</TileCaption>
    </>
  );
}

export async function FailedFace(): Promise<never> {
  await connection();
  throw new Error('미리 보기: 칸 자료를 읽지 못했을 때');
}
