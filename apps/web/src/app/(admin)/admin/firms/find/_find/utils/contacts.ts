/** @module 책임: 통화 목록 답에서 업체마다의 마지막 연락 날짜와 다시 연락할 날을 꺼내고, 그것으로 업체를 거르고 적을 글을 만든다(#1689). */
import type { OperatorCallListV1Response } from '@/api/operator-calls';
import { nextContactText } from '@/app/(admin)/admin/firms/_call-firm/utils/contact-text';
import type { ContactFilter } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { dateText } from '@/shared/lib/kst-text';

/** 날짜는 KST의 `YYYY-MM-DD`다. 글자로 견주어도 차례가 맞는다. */
export interface FirmContact {
  readonly contacted: boolean;
  /** 연락한 적이 없거나, 배포가 겹치는 동안 옛 서버가 날짜 없이 답했으면 null이다. */
  readonly lastOn: string | null;
  readonly nextOn: string | null;
  /** 다시 연락할 날이 오늘이거나 지났다. */
  readonly due: boolean;
}

/** 연락한 적이 있거나 연락할 날을 정한 업체만 들어 있다. */
export type Contacts = ReadonlyMap<string, FirmContact>;

export function contactsOf(
  firms: OperatorCallListV1Response['contactedFirms'],
  today: string
): Contacts {
  return new Map(
    firms.map(({ supplierPartyId, contacted, lastContactedOn, nextContactOn: nextOn }) => [
      supplierPartyId,
      {
        contacted,
        lastOn: lastContactedOn ?? null,
        nextOn,
        due: nextOn !== null && nextOn <= today
      }
    ])
  );
}

const FITS: Readonly<Record<ContactFilter, (contact: FirmContact) => boolean>> = {
  contacted: ({ contacted }) => contacted,
  due: ({ due }) => due
};

export function fitsContact(
  contact: FirmContact | null,
  filters: readonly ContactFilter[]
): boolean {
  return filters.every((filter) => contact !== null && FITS[filter](contact));
}

/** `12월 29일 연락`과 `오늘 다시 연락`. */
export function contactNote({ lastOn, nextOn }: FirmContact, today: string): readonly string[] {
  return [
    ...(lastOn === null ? [] : [`${dateText(lastOn)} 연락`]),
    ...(nextOn === null ? [] : [nextContactText(nextOn, today)])
  ];
}
