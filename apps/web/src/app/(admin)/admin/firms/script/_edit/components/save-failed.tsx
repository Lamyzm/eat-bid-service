/** @module 책임: 통화 대본을 저장하지 못했다고 누른 단추 곁에 알린다. 아래 저장 줄과 바뀐 대본을 고르는 창이 함께 쓴다(#1693). */
import { cn } from '@/shared/lib/cn';

export function SaveFailed({ className }: { readonly className?: string }) {
  return (
    <p role='alert' className={cn('text-label font-semibold break-keep text-danger', className)}>
      통화 대본을 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.
    </p>
  );
}
