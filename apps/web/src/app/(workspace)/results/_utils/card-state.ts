/** @module 책임: 고른 공고 카드가 고를 상태의 꼴과, 고른 공고가 없을 때의 글을 정한다. */
import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

export type CardState =
  | { readonly kind: 'none'; readonly text: string }
  | { readonly kind: 'pending' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly row: ResultAuctionRowWire; readonly refreshing: boolean };

export const PICK_NOTE: CardState = { kind: 'none', text: '공고를 고르면 값이 여기에 나와요.' };
