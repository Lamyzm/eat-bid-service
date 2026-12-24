/**
 * @module 책임: 최근 찾은 것 한 곳의 꼴과 목록 규칙 — 무엇을 남기고, 몇 개까지 어떤 차례로 두고, 저장된 글을 어디까지 믿는지 — 을 정한다.
 * 저장소를 읽고 쓰는 일은 `hooks/use-recent-places`가 한다.
 */
import { z } from 'zod';

import { placeKinds } from './search-kinds';

/** 남기는 수다. 빈 칸 판의 왼쪽 단이 스크롤 없이 다 보이는 크기다. */
export const RECENT_LIMIT = 5;

/**
 * 한 곳이다. 주소가 아니라 종류와 숫자 id를 남긴다 — 주소 규칙이 바뀌어도 routing builder가 새 주소를 만들고, 저장된 글이 임의 주소로
 * 데려가지 못한다. `detail`은 시간이 지나도 바뀌지 않는 글(학교 지역·공고번호)만 둔다. 마감이나 넣은 공고 수를 남기면 낡은 값이 보인다.
 */
const recentPlaceSchema = z.strictObject({
  kind: z.enum(placeKinds),
  id: z.string().regex(/^[1-9]\d{0,18}$/u),
  label: z.string().min(1).max(512),
  detail: z.string().min(1).max(512).nullable()
});

export type RecentPlace = z.infer<typeof recentPlaceSchema>;

const recentPlacesSchema = z.array(recentPlaceSchema).max(RECENT_LIMIT);

/** 저장된 글을 읽는다. 없거나 꼴이 다르면 빈 목록이다 — 기록은 편의라 고치거나 알리지 않는다. */
export function parseRecentPlaces(raw: string | null): readonly RecentPlace[] {
  if (raw === null) return [];
  try {
    const parsed = recentPlacesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** 방금 고른 곳을 맨 앞에 둔다. 이미 있던 곳은 앞으로 옮기고 오래된 것부터 뺀다. */
export function withRecentPlace(
  places: readonly RecentPlace[],
  place: RecentPlace
): readonly RecentPlace[] {
  const rest = places.filter((entry) => entry.kind !== place.kind || entry.id !== place.id);
  return [place, ...rest].slice(0, RECENT_LIMIT);
}
