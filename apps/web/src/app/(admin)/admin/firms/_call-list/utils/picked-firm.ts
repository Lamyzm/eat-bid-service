/**
 * @module 책임: 위 칸에 펼칠 업체를 정한다. 한 번 펼친 업체는 다른 담당자가 목록을 바꿔도 그대로 있고, 목록에서 빠지면 다른 업체로 바꾸지 않고 빠졌다고
 * 알린다. 번호를 보며 전화하는 사이 칸이 바뀌면 다른 업체에 전화하게 된다(#1689).
 */
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';

/** 목록에 있는 업체와 그 차례(1부터)다. */
export interface PlacedFirm {
  readonly firm: CallFirm;
  readonly at: number;
}

export type PickedFirm =
  | ({ readonly kind: 'shown' } & PlacedFirm)
  | {
      readonly kind: 'gone';
      readonly firm: CallFirm;
      /** 빠진 자리로 올라온 업체다. */
      readonly next: CallFirm;
    }
  /** 주소의 업체가 아직 없다. 방금 담아서 새 목록에 있을 수 있어, 다른 업체를 펴지 않고 기다린다. */
  | { readonly kind: 'awaiting' }
  | { readonly kind: 'none' };

export interface PickInput {
  /** 주소에 적힌 업체다. */
  readonly wantedId: string | null;
  /** 주소가 그 업체로 바뀐 뒤에 목록을 다시 읽었다. */
  readonly reread: boolean;
  /** 바로 앞에 펼쳐 있던 업체다. */
  readonly last: PlacedFirm | null;
  /** 이 화면에서 빼는 중인 업체들이다. 직접 뺐으면 묻지 않고 다음 업체를 편다. */
  readonly leaving: ReadonlySet<string>;
}

export function pickedFirm(
  firms: readonly CallFirm[],
  { wantedId, reread, last, leaving }: PickInput
): PickedFirm {
  const placed = (id: string | undefined): PickedFirm | null => {
    const index = firms.findIndex((firm) => firm.id === id);
    const firm = firms[index];
    return firm === undefined ? null : { kind: 'shown', firm, at: index + 1 };
  };
  const wanted = placed(wantedId ?? undefined);
  if (wanted !== null) return wanted;
  if (wantedId !== null && wantedId !== last?.firm.id && !reread) return { kind: 'awaiting' };
  const kept = placed(last?.firm.id);
  if (kept !== null) return kept;
  const at = last === null ? 1 : Math.min(last.at, firms.length);
  const firm = firms[at - 1];
  if (firm === undefined) return { kind: 'none' };
  if (last === null || leaving.has(last.firm.id)) return { kind: 'shown', firm, at };
  return { kind: 'gone', firm: last.firm, next: firm };
}
