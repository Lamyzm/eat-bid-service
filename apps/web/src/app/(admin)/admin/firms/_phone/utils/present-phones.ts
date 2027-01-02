/**
 * @module 책임: 출처마다 적은 번호를 화면의 칸으로 바꾼다. 네 곳은 번호가 없어도 늘 서고, 그 밖의 곳은 번호가 있을 때만 그 뒤에 선다(#1685).
 */
import type {
  OperatorFirmPhoneClearedReason,
  OperatorFirmPhoneEntry,
  OperatorFirmPhoneSourceKind
} from '@/api/operator';
import { dateText } from '@/shared/lib/kst-text';

import type { PhoneLinks } from './phone-links';
import {
  OTHER_SOURCES,
  phoneSourceText,
  SOURCE_ORDER,
  STANDING_SOURCES,
  writtenSourceOf,
  type WrittenSource
} from './phone-source';

const CLEARED: Readonly<Record<OperatorFirmPhoneClearedReason, string>> = {
  'wrong-number': '틀린 번호라 지웠어요',
  refused: '전화를 거절해서 지웠어요',
  removed: '지운 번호예요'
};

export type PhoneStanding =
  | { readonly kind: 'empty' }
  | { readonly kind: 'cleared'; readonly reason: string }
  | {
      readonly kind: 'saved';
      readonly phoneNumber: string;
      /** `12월 28일 확인`. 확인한 날을 적기 전의 번호는 null이다. */
      readonly confirmed: string | null;
      /** 전화에 쓰는 번호다. 업체마다 많아야 하나다. */
      readonly chosen: boolean;
    };

export interface PhoneCell {
  readonly source: OperatorFirmPhoneEntry['source'];
  /** 이 칸에 번호를 적을 때 보낼 출처다. 서버만 적는 칸이면 null이다. */
  readonly writable: WrittenSource | null;
  readonly name: string;
  /** 이 업체가 바로 나오는 화면이다. 그런 화면이 없으면 null이다. */
  readonly href: string | null;
  /** 화면에 보이는 이 칸이 바뀐 시각이다. 칸에 아무것도 적은 적이 없으면 null이다. */
  readonly seenUpdatedAt: string | null;
  readonly standing: PhoneStanding;
}

function standingOf(entry: OperatorFirmPhoneEntry | undefined): PhoneStanding {
  if (entry === undefined) return { kind: 'empty' };
  if (entry.state === 'cleared') return { kind: 'cleared', reason: CLEARED[entry.reason] };
  return {
    kind: 'saved',
    phoneNumber: entry.phoneNumber,
    confirmed: entry.confirmedOn === null ? null : `${dateText(entry.confirmedOn)} 확인`,
    chosen: entry.chosen
  };
}

const entryOf = (
  entries: readonly OperatorFirmPhoneEntry[],
  kind: OperatorFirmPhoneSourceKind
): OperatorFirmPhoneEntry | undefined => entries.find(({ source }) => source.kind === kind);

/** 그 칸이 바뀐 시각이다. 아무것도 적은 적이 없으면 null이다. */
export const updatedAtOf = (
  entries: readonly OperatorFirmPhoneEntry[],
  kind: OperatorFirmPhoneSourceKind
): string | null => entryOf(entries, kind)?.updatedAt ?? null;

export function presentPhones(
  entries: readonly OperatorFirmPhoneEntry[],
  links: PhoneLinks
): readonly PhoneCell[] {
  return SOURCE_ORDER.flatMap((kind) => {
    const entry = entryOf(entries, kind);
    if (entry?.state !== 'saved' && !STANDING_SOURCES.has(kind)) return [];
    // `기타`는 어디인지 적은 글이 있어야 서고, 그 글은 적은 번호에 함께 있다.
    const source = entry?.source ?? (kind === 'other' ? null : { kind });
    if (source === null) return [];
    return {
      source,
      writable: writtenSourceOf(source),
      name: phoneSourceText(source),
      href: links[kind] ?? null,
      seenUpdatedAt: entry?.updatedAt ?? null,
      standing: standingOf(entry)
    };
  });
}

/** 번호 칸에 없는 곳이다. 이미 번호를 적은 곳은 제 칸에서 고친다. */
export const freeSourcesOf = (entries: readonly OperatorFirmPhoneEntry[]) =>
  OTHER_SOURCES.filter(({ value }) => entryOf(entries, value)?.state !== 'saved');

export const hasChosen = (cells: readonly PhoneCell[]): boolean =>
  cells.some(({ standing }) => standing.kind === 'saved' && standing.chosen);
