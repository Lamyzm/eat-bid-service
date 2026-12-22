// 시험(`flow-number.test.tsx`)이 따로 띄운 bun 프로세스에서 굴러가는 숫자를 서버로 그려 HTML을 JSON 한 줄로 낸다. 이 프로세스에는 시험의 DOM
// 준비(happy-dom)가 없어 Next 서버가 그리는 것과 같은 조건(window 없음)이다.
import { renderToString } from 'react-dom/server';

import { FlowNumber } from '../flow-number';

const cases = {
  percent: <FlowNumber value='88.6419' kind={{ kind: 'value-percent' }} />,
  bid: <FlowNumber value='88.5859' kind={{ kind: 'bid-value-percent' }} />,
  count: <FlowNumber value={1234} kind={{ kind: 'count', unit: '건' }} />
};

process.stdout.write(
  `${JSON.stringify(
    Object.fromEntries(
      Object.entries(cases).map(([key, element]) => [key, renderToString(element)])
    )
  )}\n`
);
