/**
 * @module 책임: 학교 이름 옆에서 그 공고가 무엇인지 말하는 한마디를 정한다. 공고가 적은 품목이고, 품목이 없으면 공고 제목이다. 제목에서 품목을 추측하지 않는다.
 */
export interface NoticeSubject {
  readonly kind: 'item' | 'title' | 'unknown';
  readonly text: string;
  /** 줄인 글을 짚었을 때 보일 전체다. */
  readonly full: string;
}

export interface NoticeSubjectSource {
  /** 학교 이름이다. 제목이 같은 이름으로 시작하면 두 번 읽히므로 제목에서 뺀다. */
  readonly organization: string | null;
  readonly itemLabel: string | null | undefined;
  readonly title: string | null | undefined;
}

const UNKNOWN: NoticeSubject = { kind: 'unknown', text: '품목 미표시', full: '품목 미표시' };

export function noticeSubject({
  organization,
  itemLabel,
  title
}: NoticeSubjectSource): NoticeSubject {
  if (itemLabel != null) {
    // 원천은 품목 여럿을 `농산물 , 수산물`처럼 띄운 쉼표로 잇는다.
    const items = itemLabel.split(/\s*,\s*/u).join(', ');
    return { kind: 'item', text: items, full: items };
  }
  if (title == null) return UNKNOWN;
  return { kind: 'title', text: withoutName(title, organization), full: title };
}

/** 학교 이름을 빼고 남은 빈 괄호와 겹친 칸을 정리한다. 이름뿐인 제목이면 그대로 둔다. */
function withoutName(title: string, name: string | null): string {
  if (name === null) return title;
  const rest = title
    .replaceAll(name, ' ')
    .replace(/\(\s*\)|\[\s*\]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return rest === '' ? title : rest;
}
