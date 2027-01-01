/** @module 책임: 다음에 나올 장면이 기다리는 좁은 칸을 누르는 단추로 그린다. 칸의 색과 작은 그림은 뒤의 canvas가 칠하고, 여기에는 이름만 있다. */
import type { ComponentProps } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import type { ReplayScene } from '../utils/replay-data';

interface ReplaySlotProps extends Pick<ComponentProps<typeof Button>, 'ref' | 'inert' | 'onClick'> {
  readonly scene: ReplayScene;
  /** 칸이 제자리에 서서 이름과 올림 색을 보일 때인지다. */
  readonly named: boolean;
  /** 키보드로 이 칸에 와 있는지가 바뀌면 부른다. */
  readonly onFocusVisible: (focused: boolean) => void;
}

export function ReplaySlot({ scene, named, onFocusVisible, ...button }: ReplaySlotProps) {
  return (
    <Button
      {...button}
      type='button'
      variant='ghost'
      interaction='quiet'
      aria-label={`${scene.name} 보기`}
      data-ground={scene.id}
      className={cn('login-slot', named && 'login-slot-standing')}
      // 키보드로 칸에 와 있는 동안은 지금 장면에 머문다. 마우스나 손가락으로 누른 칸은 초점이 남아도 붙들지 않는다.
      onFocus={(event) => onFocusVisible(event.currentTarget.matches(':focus-visible'))}
      onBlur={() => onFocusVisible(false)}
    >
      {/* 이름이 바뀌면 새로 그린다. 글자만 갈아 끼우면 폭이 달라져 밀린 것으로 센다. */}
      <span key={scene.id} className='login-slot-name'>
        {scene.name}
      </span>
    </Button>
  );
}
