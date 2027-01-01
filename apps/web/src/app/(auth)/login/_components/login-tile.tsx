/** @module 책임: 그림 자리를 꽉 채우는 파란 칸 하나를 그린다. 첫 로고와 이용 신청 단계가 이 칸 위에 선다. */
import type { ReactNode } from 'react';

export function LoginTile({ children }: { readonly children?: ReactNode }) {
  return <div className='login-tile'>{children}</div>;
}
