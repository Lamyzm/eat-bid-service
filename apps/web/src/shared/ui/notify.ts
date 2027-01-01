/**
 * @module 책임: 토스트로 알리는 결과의 유일한 입구다. 토스트는 누른 자리가 이미 사라진 뒤에도 알려야 하는 결과(로그인 시작 실패·
 * 요청 실패)에만 쓰고, 복사됨·저장됨처럼 누른 자리에서 보이는 결과는 그 자리가 말한다(#240). 토스트가 뜨는 자리(`Toaster`)도 여기서
 * 내보내 루트 layout이 공식 Toast 틀(`toast.tsx`)을 직접 부르지 않게 한다 — 그 틀과 관리자(`toast-manager.ts`)를 import하는 곳은
 * 이 파일과 틀뿐이며 architecture:check(`toast-owner`)가 지킨다(#881).
 */
import { toastTimeout } from '@/shared/lib/time-policy';
import { toastManager } from '@/shared/ui/toast-manager';

export { Toaster } from '@/shared/ui/toast';

/**
 * 실패는 `priority: 'high'`로 띄워 낭독기가 하던 일을 끊고 바로 읽게 한다(알림 역할 `alert`). 같은 `id`는 한 장으로 겹쳐 쌓이지 않고
 * 그 자리에서 고쳐 쓴다. `description`은 상태 사전의 둘째 줄(할 일)이다 — 제목과 이어 붙여 한 문장으로 만들지 않고 토스트의 둘째
 * 줄로 둔다(state-words §1 결정 4 "무슨 일 + 할 일" 두 줄).
 */
export function notifyFailure(
  message: string,
  options?: { readonly id?: string; readonly description?: string }
): void {
  toastManager.add({
    title: message,
    type: 'error',
    priority: 'high',
    timeout: toastTimeout.failure,
    ...(options?.id === undefined ? {} : { id: options.id }),
    ...(options?.description === undefined ? {} : { description: options.description })
  });
}

/** 누른 자리와 함께 사라진 것을 잘못 눌렀을 때 되돌리는 단추를 함께 띄운다. 같은 `id`로 이어 띄우면 마지막 것만 되돌릴 수 있다. */
export function notifyUndo(
  message: string,
  {
    id,
    label,
    description,
    onUndo
  }: {
    readonly id: string;
    readonly label: string;
    /** 되돌려도 돌아오지 않는 것이 있으면 적는다. */
    readonly description?: string;
    readonly onUndo: () => void;
  }
): void {
  toastManager.add({
    id,
    title: message,
    description,
    timeout: toastTimeout.undo,
    actionProps: {
      children: label,
      onClick: () => {
        toastManager.close(id);
        onUndo();
      }
    }
  });
}

/** 떠 있는 알림을 닫는다. 그 알림의 단추가 더는 맞지 않게 됐을 때 쓴다. */
export function closeNotice(id: string): void {
  toastManager.close(id);
}
