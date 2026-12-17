/** @module 책임: 내 계정 사업장 탭의 최초 진입 동안 실제 판과 같은 골격만 보여 준다. 틀·머리·탭 줄은 layout이 이미 그린다. */
import { AccountScreenSkeleton } from './_components/account-screen-skeleton';

export default function Loading() {
  return <AccountScreenSkeleton />;
}
