/** @module 책임: 이용 신청 상태를 읽는 동안 글 없는 같은 무대를 세워 자리를 지킨다. 받았는지 확인하기 전에는 `받았어요`라고 말하지 않는다. */
import { LoginStage } from '@/app/(auth)/login/_components/login-stage';
import { LoginTile } from '@/app/(auth)/login/_components/login-tile';

export function ReceivedScreenSkeleton() {
  return <LoginStage figure={<LoginTile />}>{null}</LoginStage>;
}
