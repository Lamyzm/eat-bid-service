/**
 * @module 책임: 통화 화면을 조립한다. 왼쪽 칸에는 번호 출처 고르기, 대본, 통화 결과 가운데 지금 할 것 하나를, 오른쪽에는 그 업체의 기록, 카톡으로 보낼 글, 지난
 * 연락을 놓는다(#1693, #1737).
 */
'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import type {
  OperatorCallResult,
  OperatorCallScript,
  OperatorCallSheetV1Response
} from '@/api/operator-calls';
import {
  presentCallFirm,
  type CallFirm
} from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import type { FirmToAdd } from '@/app/(admin)/admin/firms/_call-list/hooks/use-add-firm';
import { useCallSheet } from '@/app/(admin)/admin/firms/[supplierPartyId]/_firm/hooks/use-call-sheet';
import { KakaoPanel } from '@/app/(admin)/admin/firms/_kakao/components/kakao-panel';
import { DiscardDialog } from '@/app/(admin)/admin/firms/_components/discard-dialog';
import { useDropRepeatAfter } from '@/app/(admin)/admin/firms/_hooks/use-repeat-press';
import { useUnloadWarning } from '@/app/(admin)/admin/firms/_hooks/use-unload-warning';
import { CALL_SCRIPT_ROUTE } from '@/routing/admin';
import { dropHeldEnter } from '@/shared/lib/use-click-guard';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import { useNextFirm } from '../_hooks/use-next-firm';
import { useStageFocus } from '../_hooks/use-stage-focus';
import { PastContactsPanel } from '../_past/components/past-contacts-panel';
import { ResultPanel } from '../_result/components/result-panel';
import { useFinishCall } from '../_result/hooks/use-finish-call';
import { useResultForm } from '../_result/hooks/use-result-form';
import { callPhone } from '../_result/utils/call-phone';
import { isWritten, promisedDay } from '../_result/utils/result-draft';
import { TalkPanel } from '../_talk/components/talk-panel';
import { scriptValues } from '../_talk/utils/script-values';
import { TALK_START, talkButtons } from '../_talk/utils/talk-position';
import { callAccess } from '../_utils/call-access';
import { callStage, type CallSide } from '../_utils/call-stage';
import { CallBar } from './call-bar';
import { CallClosed } from './call-closed';
import { FirmFacts } from './firm-facts';
import { CallColumns, CallFrame, CallPanels } from './call-frame';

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
  const { supplierPartyId } = sheet.firm;
  const firm = presentCallFirm(sheet.firm, sheet);
  const next = useNextFirm(supplierPartyId);
  const [side, setSide] = useState<CallSide>('talk');
  const [position, setPosition] = useState(TALK_START);
  const [asking, setAsking] = useState(false);
  const finish = useFinishCall({ callId, supplierPartyId, firmName: firm.name });
  const draft = useResultForm({
    promised: promisedDay(initial.firm.nextContactOn, initial.today),
    today: initial.today,
    onSubmit: (command, to, onDayRefused) =>
      finish.save({
        command,
        to,
        next: next.kind === 'firm' ? toAdd(next.firm) : null,
        onDayRefused
      })
  });
  const unsaved = () => isWritten(draft.form.state.values);
  useUnloadWarning(unsaved);
  const end = (result: OperatorCallResult) => {
    draft.pickResult(result);
    setSide('result');
  };
  const stage = callStage(side, script);
  const talk = useRef<HTMLDivElement>(null);
  useStageFocus({ titleId: TITLE_ID, panel: talk, stage: stage.kind });
  // 칸이나 글이 바뀌면 누른 자리에 다른 단추가 온다. 두 번 누르기가 그 단추까지 누르지 않게 한다.
  const dropRepeat = useDropRepeatAfter(
    stage.kind === 'talk' ? talkButtons(stage.script, position) : stage.kind,
    position.step
  );
  const renderStage = () => {
    switch (stage.kind) {
      case 'result':
        return (
          <ResultPanel
            draft={draft}
            today={initial.today}
            phone={callPhone(sheet, callId)}
            next={next}
            notSaved={finish.notSaved}
            saving={finish.saving}
            blocked={finish.leaving}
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
      onPressCapture={dropRepeat}
      onKeyDown={dropHeldEnter}
      bar={
        <CallBar
          titleId={TITLE_ID}
          firm={firm}
          place={sheet.place}
          side={side}
          onSide={setSide}
          leaving={finish.leaving}
          blocked={finish.saving || finish.leaving}
          onLeave={() => (unsaved() ? setAsking(true) : finish.leave())}
        />
      }
    >
      <CallColumns
        talkRef={talk}
        talk={renderStage()}
        facts={
          <>
            <FirmFacts firm={firm} period={sheet.period} />
            <CallPanels>
              <KakaoPanel
                supplierPartyId={supplierPartyId}
                firmLabel={sheet.firm.supplierLabel}
                className='shadow-panel'
              />
              <PastContactsPanel sheet={sheet} callId={callId} />
            </CallPanels>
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

const toAdd = ({ id, name, placeText }: CallFirm): FirmToAdd => ({
  supplierPartyId: id,
  name,
  placeText
});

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
