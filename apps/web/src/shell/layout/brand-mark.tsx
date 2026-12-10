/**
 * @module 책임: 로고 1안(소수점 표지)의 화면용 꼴을 한 곳에 둔다. 세운 막대와 오른쪽 아래 점이 '89.4'의 정수부와 소수점을 닮았다.
 * 위 머리 로고와 랜딩 그림 속 확장 단추가 같은 꼴을 쓰고, 파비콘(`app/icon.svg`)·빌드 그림(`theme/brand-mark-image`)도 같은 32칸 격자다(#478).
 */
import { cn } from '@/shared/lib/cn';

export function BrandMark({ className }: { readonly className?: string }) {
  return (
    <svg aria-hidden viewBox='0 0 32 32' className={cn('shrink-0', className)}>
      <rect x='2' y='2' width='28' height='28' rx='7' className='fill-brand' />
      <rect x='6' y='6' width='8' height='20' rx='3' className='fill-on-brand' />
      <rect x='18' y='18' width='8' height='8' rx='2.5' className='fill-on-brand' />
    </svg>
  );
}
