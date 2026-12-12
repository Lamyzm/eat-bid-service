/**
 * @module 책임: 앱에 하나뿐인 토스트 관리자를 지시자 없는 모듈에 둔다. 틀(`toast.tsx`, 'use client')과 입구(`notify.ts`, 서버·클라이언트
 * 양쪽에서 import)가 같은 관리자를 쓰되, 입구가 client 모듈의 값을 가져와 client reference로 바뀌지 않게 한다(#881).
 */
import { Toast } from '@base-ui/react/toast';

export const toastManager = Toast.createToastManager();
