/** 전국 지역의 이름이다. 마감 전 공고가 하나도 없는 지역(`WITHOUT_NOTICES`)도 들어 있다. 숫자는 화면이 읽지 않아 지역 상세 시험의 것을 그대로 쓴다. */
import { nationalAreasV1ResponseSchema } from '@eatbid/contracts/api/v1/analysis';

import { nationalAreasFixture } from '../../../src/app/(workspace)/analysis/areas/[eligibilityAreaId]/__fixtures__/areas';
import { WITHOUT_NOTICES, WORK_SIDOS } from './areas';

export function nationwideResponse() {
  const { sidos, ...rest } = nationalAreasFixture();
  const [sample] = sidos;
  const row = { ...sample!.areas[0]! };
  return nationalAreasV1ResponseSchema.parse({
    ...rest,
    ungrouped: [],
    sidos: WORK_SIDOS.map(({ name, shapeKeys, whole, sigungus }) => ({
      ...sample,
      sido: whole,
      shapeKeys,
      whole: { ...row, area: whole },
      areas: [
        ...sigungus.map(({ area }) => area),
        ...(WITHOUT_NOTICES.label.startsWith(`${name}/`) ? [WITHOUT_NOTICES] : [])
      ].map((area) => ({ ...row, area }))
    }))
  });
}
