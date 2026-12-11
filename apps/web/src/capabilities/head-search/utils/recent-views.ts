/**
 * @module 책임: 머리 검색에서 연 최근 다섯 곳(학교·지역·공고)을 브라우저 저장소에 읽고 쓰는 꼴을 소유한다(#321).
 *
 * 이 기록은 이 기기만의 편의다. 서버에 남기지 않으므로 업무 사실도 사용자 작성 상태도 아니고, 깨졌거나 모르는 꼴이면 버린다.
 * 이름은 연 순간의 라벨이라 정체성이 아니다 — 다시 열 때는 숫자 id로 간다(AGENTS 2).
 */
export const RECENT_VIEWS_KEY = 'eatbid.head-search.recent';
export const MAX_RECENT_VIEWS = 5;

export type RecentKind = 'organization' | 'area' | 'auction';

export interface RecentView {
  readonly kind: RecentKind;
  /** 기관 id·참가제한지역 코드값 id·공고 시도 id다. 선행 0 없는 양의 10진 문자열이다. */
  readonly id: string;
  readonly label: string;
}

const KINDS: readonly string[] = ['organization', 'area', 'auction'];
const ID = /^[1-9][0-9]{0,18}$/;

function isRecentView(value: unknown): value is RecentView {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.kind === 'string' &&
    KINDS.includes(entry.kind) &&
    typeof entry.id === 'string' &&
    ID.test(entry.id) &&
    typeof entry.label === 'string' &&
    entry.label.length > 0 &&
    entry.label.length <= 512
  );
}

export function parseRecentViews(text: string | null): readonly RecentView[] {
  if (text === null) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.filter(isRecentView).slice(0, MAX_RECENT_VIEWS) : [];
  } catch {
    return [];
  }
}

/** 새로 연 것을 맨 앞에 두고 같은 것은 한 번만 남긴다. */
export function withRecentView(
  views: readonly RecentView[],
  opened: RecentView
): readonly RecentView[] {
  const rest = views.filter((view) => view.kind !== opened.kind || view.id !== opened.id);
  return [opened, ...rest].slice(0, MAX_RECENT_VIEWS);
}
