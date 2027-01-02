/** @module 책임: 좁은 창의 첫 화면이 누구의 값을 보이는지의 갈래를 정한다. */
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';

export type ViewedFirm =
  | { readonly kind: 'pending' }
  /** 사업장 목록을 못 읽었다. 값을 읽었어도 누구의 것인지 모른다. */
  | { readonly kind: 'failed'; readonly retry: () => void }
  /** 등록한 사업장이 없다. 값은 어느 사업장의 것도 아닌 한 줄이다. */
  | { readonly kind: 'none' }
  | {
      readonly kind: 'firm';
      /** 고를 수 있는, 등록한 모든 사업장이다. */
      readonly firms: readonly NoticeBusiness[];
      readonly firm: NoticeBusiness;
      readonly choose: (businessId: string) => void;
    };

export const viewedId = (viewed: ViewedFirm): string | null =>
  viewed.kind === 'firm' ? viewed.firm.businessId : null;
