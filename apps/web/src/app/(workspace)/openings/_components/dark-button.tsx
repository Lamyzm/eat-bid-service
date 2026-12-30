/** @module 책임: 이 화면에서 지금 누를 것 하나를 알리는 검은 단추의 모양이다(새 결과 보기, 다시 시도, 사업장 등록). */
import { Button, type ButtonProps } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';

export const DARK_BUTTON = 'bg-ink-1 text-panel hover:bg-ink-2';

export function DarkButton({ className, ...props }: Omit<ButtonProps, 'variant'>) {
  return <Button size='sm' className={cn(DARK_BUTTON, 'h-11', className)} {...props} />;
}
