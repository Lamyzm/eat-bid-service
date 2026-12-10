/** @module 책임: 토스트가 뜨는 틀(셸 안 자리·명암·떠 있는 판 모양)을 둔다. 토스트를 띄우는 입구는 `notify.ts` 하나다(#240). */
'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = 'system' } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      className='toaster group'
      toastOptions={{ className: 'rounded-panel! shadow-float! text-body!' }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'transparent'
        } as React.CSSProperties
      }
      // 아래 가운데에 띄운다(#569, #570 합의). 위 가운데는 늘 붙어 있는 위 머리(메뉴·계정 자리)를 덮고, 오른쪽 위·아래는
      // xl 보조 패널(320px)과, 왼쪽은 운영 왼쪽 메뉴와 겹친다. 띄우는 때·지속 시간은 notify.ts가 정한다.
      position='bottom-center'
      {...props}
    />
  );
};

export { Toaster };
