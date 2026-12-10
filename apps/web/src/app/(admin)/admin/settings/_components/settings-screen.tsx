/** @module 책임: 운영 설정 화면을 운영자에게는 연락처·입금 계좌 두 칸으로, 운영자가 아니면 다른 계정으로 로그인하게 하는 한 덩이로 그린다(#401). */
import type { OperatorContactSettingRead } from '@/api/operator';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { SETTINGS_TITLE_ID } from '@/app/(admin)/admin/settings/_utils/settings-title';

import { ContactSettingPanes } from '../_contact-setting/components/contact-setting-panes';
import { SwitchAccountButton } from './switch-account-button';

export function SettingsScreen({ read }: { readonly read: OperatorContactSettingRead }) {
  if (read.kind === 'forbidden') {
    return (
      <PageFrame width='narrow' labelledBy={SETTINGS_TITLE_ID} slot='admin-settings'>
        <PageHeader id={SETTINGS_TITLE_ID} title='설정' />
        <EmptyState
          size='page'
          title='이 계정으로는 볼 수 없어요'
          action={<SwitchAccountButton />}
        />
      </PageFrame>
    );
  }
  return (
    <PageFrame width='narrow' labelledBy={SETTINGS_TITLE_ID} slot='admin-settings'>
      <ContactSettingPanes initial={read.setting} />
    </PageFrame>
  );
}
