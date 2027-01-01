/**
 * @module 책임: 통화 화면을 조립한다. 왼쪽 칸에는 번호 출처 고르기, 대본, 통화 결과 가운데 지금 할 것 하나를, 오른쪽에는 그 업체의 기록과 지난 연락을
 * 놓는다(#1693).
 */
'use client';

import Link from 'next/link';
import { useState } from 'react';

import type {
  OperatorCallResult,
  OperatorCallScript,
  OperatorCallSheetV1Response
} from '@/api/operator-calls';
import { useCallList } from '@/app/(admin)/admin/firms/_call-list/hooks/use-call-list';
import {
  presentCallFirm,
  presentCallList,
  type CallFirm
} from '@/app/(admin)/admin/firms/_call-list/utils/present-call-list';
import { useCallSheet } from '@/app/(admin)/admin/firms/[supplierPartyId]/_firm/hooks/use-call-sheet';
import { DiscardDialog } from '@/app/(admin)/admin/firms/_components/discard-dialog';
import { CALL_SCRIPT_ROUTE } from '@/routing/admin';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import { PastContactsPanel } from '../_past/components/past-contacts-panel';
import { ResultPanel } from '../_result/components/result-panel';
import { useFinishCall } from '../_result/hooks/use-finish-call';
import { useResultForm } from '../_result/hooks/use-result-form';
import { isWritten, promisedDay } from '../_result/utils/result-draft';
import { PhoneSourceForm } from '../_talk/components/phone-source-form';
import { TalkPanel } from '../_talk/components/talk-panel';
import { scriptValues } from '../_talk/utils/script-values';
import { TALK_START } from '../_talk/utils/talk-position';
import { callAccess } from '../_utils/call-access';
import { callStage, type CallSide } from '../_utils/call-stage';
import { nextFirmAfter } from '../_utils/next-firm';
import { CallBar } from './call-bar';
import { CallClosed } from './call-closed';
import { FirmFacts } from './firm-facts';
import { CallColumns, CallFrame } from './call-frame';

const TITLE_ID = 'call-title';

interface CallScreenProps {
  readonly callId: string;
  readonly sheet: OperatorCallSheetV1Response;
  /** 아직 쓴 대본이 없으면 null이다. */
  readonly script: OperatorCallScript | null;
}

export function CallScreen({ callId, sheet, script }: CallScreenProps) {
  // 들어올 때 한 번만 정한다. 결과를 저장하고 다음 화면으로 넘어가는 사이에 `이미 저장한 통화`로 바뀌지 않게 한다.
  const [access] = useState(() => callAccess(sheet, callId));
  return access.kind === 'open' ? (
    <OpenCall callId={callId} initial={sheet} script={script} />
  ) : (
    <CallClosed titleId={TITLE_ID} firm={presentCallFirm(sheet.firm, sheet)} access={access} />
  );
}

function useNextFirm(supplierPartyId: string): CallFirm | null {
  const list = useCallList();
  return list.kind === 'ready'
    ? nextFirmAfter(presentCallList(list.response), supplierPartyId, list.response.today)
    : null;
}

function OpenCall({
  callId,
  initial,
  script
}: {
  readonly callId: string;
  readonly initial: OperatorCallSheetV1Response;
  readonly script: OperatorCallScript | null;
}) {
  const sheet = useCallSheet(initial);
  const { supplierPartyId, phone } = sheet.firm;
  const firm = presentCallFirm(sheet.firm, sheet);
  const next = useNextFirm(supplierPartyId);
  const [side, setSide] = useState<CallSide>('talk');
  const [position, setPosition] = useState(TALK_START);
  const [asking, setAsking] = useState(false);
  const draft = useResultForm({
    promised: promisedDay(initial.firm.nextContactOn, initial.today),
    today: initial.today,
    onSubmit: (command, to) =>
      finish.save({
        command,
        to,
        next:
          next === null
            ? null
            : { supplierPartyId: next.id, name: next.name, placeText: next.placeText }
      })
  });
  const finish = useFinishCall({ callId, supplierPartyId, onDayRefused: draft.clearDay });
  const end = (result: OperatorCallResult) => {
    draft.pickResult(result);
    setSide('result');
  };
  const stage = callStage(side, phone, script);
  const renderStage = () => {
    switch (stage.kind) {
      case 'result':
        return (
          <ResultPanel
            draft={draft}
            today={initial.today}
            next={next}
            saving={finish.saving}
            blocked={finish.leaving}
          />
        );
      case 'phone-source':
        // 다른 담당자가 번호를 바꾸면 그 번호의 출처를 처음부터 고른다.
        return (
          <PhoneSourceForm
            key={stage.phone.updatedAt}
            supplierPartyId={supplierPartyId}
            phone={stage.phone}
          />
        );
      case 'no-script':
        return <NoScript />;
      case 'talk':
        return (
          <TalkPanel
            script={stage.script}
            values={scriptValues(sheet)}
            position={position}
            onMove={setPosition}
            onEnd={end}
          />
        );
    }
  };
  return (
    <CallFrame
      titleId={TITLE_ID}
      bar={
        <CallBar
          titleId={TITLE_ID}
          firm={firm}
          place={sheet.place}
          side={side}
          onSide={setSide}
          leaving={finish.leaving}
          blocked={finish.saving || finish.leaving}
          onLeave={() => (isWritten(draft.form.state.values) ? setAsking(true) : finish.leave())}
        />
      }
    >
      <CallColumns
        talk={renderStage()}
        facts={
          <>
            <FirmFacts firm={firm} period={sheet.period} />
            <PastContactsPanel sheet={sheet} callId={callId} />
          </>
        }
      />
      <DiscardDialog
        title='통화 결과를 저장하지 않았어요'
        description='나가면 적던 내용이 사라져요.'
        stayLabel='계속 적기'
        leaveLabel='저장하지 않고 나가기'
        open={asking}
        onStay={() => setAsking(false)}
        onLeave={() => {
          setAsking(false);
          finish.leave();
        }}
      />
    </CallFrame>
  );
}

function NoScript() {
  return (
    <EmptyState
      title='저장한 통화 대본이 없어요'
      action={
        <Link href={CALL_SCRIPT_ROUTE} className={buttonVariants()}>
          대본 쓰기
        </Link>
      }
    />
  );
}
