/** @module 책임: 이 화면에서 방금 한 일(등록·빼기) 하나와 그 알림 글을 정한다. 알림이 둘 함께 서지 않도록 마지막 일만 가진다. */
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

export interface BusinessChange {
  readonly kind: 'registered' | 'removed';
  readonly businessNumber: string;
}

/** 새로 등록하거나 빼기를 시작하면 null로 앞 알림을 거둔다. */
export type AnnounceChange = (change: BusinessChange | null) => void;

export function changeText({ kind, businessNumber }: BusinessChange): string {
  return `${businessNumberDisplay(businessNumber)} 사업장을 ${kind === 'registered' ? '등록했어요' : '뺐어요'}`;
}
