/** @module 책임: 운영 설정 route를 처음 불러오는 동안 화면과 같은 틀의 뼈대를 보인다. */
import { SettingsScreenSkeleton } from './_components/settings-screen-skeleton';

export default function AdminSettingsLoading() {
  return <SettingsScreenSkeleton />;
}
