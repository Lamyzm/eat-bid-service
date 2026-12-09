/** @module 책임: 운영 설정 화면을 운영자에게는 연락처·입금 계좌 두 칸으로, 운영자가 아니면 볼 수 없음 한 덩이로 그린다(#401). */
import type { OperatorContactSettingRead } from '@/api/operator';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import {
  ContactSettingPanes,
  SETTINGS_TITLE_ID
} from '../_contact-setting/components/contact-setting-panes';

export function SettingsScreen({ read }: { readonly read: OperatorContactSettingRead }) {
  if (read.kind === 'forbidden') {
    return (
      <PageFrame labelledBy={SETTINGS_TITLE_ID} slot='admin-settings'>
        <PageHeader id={SETTINGS_TITLE_ID} title='설정' />
        <EmptyState size='page' title='운영자만 볼 수 있는 화면이에요' />
      </PageFrame>
    );
  }
  return (
    <PageFrame labelledBy={SETTINGS_TITLE_ID} slot='admin-settings'>
      <ContactSettingPanes initial={read.setting} />
    </PageFrame>
  );
}
