/**
 * @module 책임: 사업장 하나의 넣을 지역과 그 출처(최근 12개월 투찰·운영자가 정함·모름)를 한 묶음으로 그리고, 투찰 기록이 없는 사업장에 지역을
 * 정하는 단추를 둔다(#482, state-words §3.2 `area.unset`). 지난 투찰이 있는 사업장은 그 지역이 앞서므로 정하는 단추를 두지 않는다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import type { OperatorBusinessArea } from '@/api/operator';
import { Fold } from '@/app/(admin)/admin/customers/[workspaceId]/_components/fold';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { ToneTag } from '@/shared/ui/tone-tag';

import { useBusinessAreas } from '../hooks/use-business-areas';
import { areaLine, areaSummary, sourceTag, type SidoIndex } from '../utils/present-area';
import { AreaDialog } from './area-dialog';

const READ_FAILED = customerStateCopy('cell.read-failed', { subject: '넣을 지역' }).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

interface BusinessAreaLineProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 지역을 정하는 창의 제목이다. 상호를 모르면 사업자번호다. */
  readonly businessName: string;
}

export function BusinessAreaLine(props: BusinessAreaLineProps) {
  const state = useBusinessAreas(props.workspaceId);
  if (state.kind === 'reading') {
    return (
      <AreaFrame>
        <Skeleton className='h-5 w-2/3' />
      </AreaFrame>
    );
  }
  const area = state.kind === 'ready' ? state.areas.get(props.registeredBusinessId) : undefined;
  if (state.kind === 'failed' || area === undefined) {
    return (
      <AreaFrame>
        <p role='alert' className='flex items-center justify-between gap-2 text-ink-3'>
          {READ_FAILED}
          <Button variant='outline' size='sm' onClick={state.retry}>
            {RETRY_LABEL}
          </Button>
        </p>
      </AreaFrame>
    );
  }
  return <ReadyLine {...props} area={area} index={state.index} />;
}

function AreaFrame({
  tag,
  children
}: {
  readonly tag?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <section
      id='business-areas'
      aria-label='넣을 지역'
      className='grid min-h-30 scroll-mt-20 content-start gap-1.5'
    >
      <div className='flex min-h-7 items-center justify-between gap-3'>
        <h4 className='text-label font-semibold text-ink-2'>넣을 지역</h4>
        {tag}
      </div>
      {children}
    </section>
  );
}

function ReadyLine({
  workspaceId,
  registeredBusinessId,
  businessName,
  area,
  index
}: BusinessAreaLineProps & {
  readonly area: OperatorBusinessArea;
  readonly index: SidoIndex;
}) {
  const tag = sourceTag(area.source);
  const { head, rest } = areaSummary(area.eligibilityAreas, index);
  return (
    <AreaFrame tag={<ToneTag tone={tag.tone}>{tag.text}</ToneTag>}>
      {head.length === 0 ? null : (
        <p className='text-body font-semibold break-keep'>{areaLine(head)}</p>
      )}
      {rest.length === 0 ? null : (
        // 지난 투찰 지역은 수십 개일 수 있다. 접어 두되 키보드로도 펼친다(title은 마우스로만 닿는다).
        <Fold label={`외 ${rest.length}곳`}>
          <p className='text-pretty text-ink-2'>{areaLine(rest)}</p>
        </Fold>
      )}
      {area.source === 'past-bids' ? null : (
        <AreaDialog
          workspaceId={workspaceId}
          registeredBusinessId={registeredBusinessId}
          businessName={businessName}
          current={area.eligibilityAreas}
          trigger={area.source === 'unset' ? '지역 정하기' : '지역 바꾸기'}
        />
      )}
    </AreaFrame>
  );
}
