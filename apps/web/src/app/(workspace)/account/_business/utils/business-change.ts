/** @module 책임: 이 화면에서 방금 한 일(등록·빼기·빼지 못함) 하나와 그 알림 글을 정한다. 알림이 둘 함께 서지 않도록 마지막 일만 가진다. */
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

export type BusinessChange =
  | { readonly kind: 'registered' | 'removed'; readonly businessNumber: string }
  | { readonly kind: 'remove-failed' };

/** 새로 등록하거나 빼기를 시작하면 null로 앞 알림을 거둔다. */
export type AnnounceChange = (change: BusinessChange | null) => void;

/** 끝난 일의 글이다. 빼지 못한 일은 표가 그 자리에서 오류로 말하므로 null이다. */
export function doneText(change: BusinessChange | null): string | null {
  if (change === null || change.kind === 'remove-failed') return null;
  return `${businessNumberDisplay(change.businessNumber)} 사업장을 ${change.kind === 'registered' ? '등록했어요' : '뺐어요'}`;
}
