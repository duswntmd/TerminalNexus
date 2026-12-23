// YAML ↔ JSON 도구(src/pages/tools/yamlLogic.js) 확인. 실행: node scripts/yaml-test.mjs
import { jsonToYaml, yamlToJson, yaml11Gotchas } from '../src/pages/tools/yamlLogic.js';

let pass = 0;
let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };

let r = yamlToJson('services:\n  web:\n    image: nginx:1.27\n    ports:\n      - "8080:80"\n    environment:\n      DEBUG: "false"\n');
check(r.ok && JSON.parse(r.output).services.web.ports[0] === '8080:80', '기본 변환');
check(r.docs === 1 && r.gotchas.length === 0, '문서 1개, 주의 없음');

r = yamlToJson('a: 1\n---\nb: 2\n');
check(r.ok && r.docs === 2 && JSON.parse(r.output)[1].b === 2, '여러 문서');

r = yamlToJson('a:\n  b: 1\n c: 2\n');
check(!r.ok && r.error.line === 3, `들여쓰기 오류 줄 ${r.error?.line}`);
r = yamlToJson('a: 1\na: 2\n');
check(!r.ok && /duplicat/i.test(r.error.message), '중복 키');
r = yamlToJson('a:\n\tb: 1\n');
check(!r.ok, '탭 들여쓰기');

const g = yaml11Gotchas('debug: yes\nport: 22:22\nmode: 0755\nname: "yes"\n# x: no\nlist:\n  - on\n  - normal\n');
check(g.map((x) => `${x.line}${x.kind}`).join(',') === '1bool,2number,3number,7bool', `YAML 1.1 주의 ${JSON.stringify(g)}`);
check(JSON.parse(yamlToJson('debug: yes').output).debug === 'yes', 'js-yaml 은 yes 를 문자열로 (1.2)');

r = jsonToYaml('{"a":[1,"08",true,null],"b":{"c":"x: y"}}');
check(r.ok && r.output.includes('- "08"') && r.output.includes('c: "x: y"'), `JSON → YAML ${r.output}`);
check(JSON.stringify(JSON.parse(yamlToJson(r.output).output)) === '{"a":[1,"08",true,null],"b":{"c":"x: y"}}', '왕복');
r = jsonToYaml('{\n  "a": 1,\n}');
check(!r.ok && r.error.line != null, `JSON 오류 위치 ${JSON.stringify(r.error)}`);

console.log(`yaml-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
