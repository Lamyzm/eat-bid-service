/**
 * @module 책임: 운영 설정의 연락처 칸과 입금 계좌 칸이 마지막으로 저장된 값을 함께 쥐고, 한쪽을 저장할 때 다른 쪽 저장값을 같은 명령에
 * 실어 보내게 한다(#401).
 *
 * 서버 명령은 둘을 통째로 바꾸므로, 칸마다 따로 보내면 다른 칸의 적다 만 글이 아니라 저장된 값이 함께 가야 한다.
 */
'use client';

import { useState } from 'react';

import type { OperatorContactSettingV1Response } from '@/api/operator';
import { PageHeader } from '@/shared/ui/page-frame';

import { SETTINGS_TITLE_ID } from '@/app/(admin)/admin/settings/_utils/settings-title';
import { savedAtText } from '../utils/contact-form';
import { BankPane } from './bank-pane';
import { PhonePane } from './phone-pane';

export function ContactSettingPanes({
  initial
}: {
  readonly initial: OperatorContactSettingV1Response;
}) {
  const [saved, setSaved] = useState(initial);
  return (
    <>
      <PageHeader
        id={SETTINGS_TITLE_ID}
        title='설정'
        aside={saved.updatedAt === null ? null : savedAtText(saved.updatedAt)}
      />
      <div className='grid max-w-read gap-6'>
        <PhonePane saved={saved} onSaved={setSaved} />
        <BankPane saved={saved} onSaved={setSaved} />
      </div>
    </>
  );
}
