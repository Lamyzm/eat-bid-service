/** @module 책임: 브라우저 기록의 한 칸 뒤로 가는 단추를 소유한다. 상태 화면이 서버 부품이어도 이 단추만 브라우저에서 돈다. */
'use client';

import { useRouter } from 'next/navigation';

import { Button, type ButtonProps } from './button';

export function BackButton({
  label,
  variant = 'ghost'
}: {
  readonly label: string;
  readonly variant?: ButtonProps['variant'];
}) {
  const router = useRouter();
  return (
    <Button variant={variant} onClick={() => router.back()}>
      {label}
    </Button>
  );
}
