/** @module 책임: 그림·지도 같은 덩이의 가로세로 비율을 고정하는 공식 Aspect Ratio 상자를 제공한다. */
import { cn } from '@/shared/lib/cn';

function AspectRatio({
  ratio,
  className,
  ...props
}: React.ComponentProps<'div'> & { ratio: number }) {
  return (
    <div
      data-slot='aspect-ratio'
      style={
        {
          '--ratio': ratio
        } as React.CSSProperties
      }
      className={cn('relative aspect-(--ratio)', className)}
      {...props}
    />
  );
}

export { AspectRatio };
