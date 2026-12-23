// YAML ↔ JSON 변환과 문법 검사. js-yaml(YAML 1.2)을 쓰고, YAML 1.1 도구에서 뜻이 바뀌는 값은 따로 알려 준다.
import yaml from 'js-yaml';

const errInfo = (e) => ({
  message: e.reason || e.message,
  line: e.mark ? e.mark.line + 1 : null,
  column: e.mark ? e.mark.column + 1 : null,
  snippet: e.mark?.snippet || '',
});

// YAML 1.1(PyYAML, Go yaml.v2 등)에서는 참·거짓이나 8진수·60진수로 읽힐 수 있는 따옴표 없는 값
const V11_BOOL = /^(y|Y|yes|Yes|YES|n|N|no|No|NO|on|On|ON|off|Off|OFF)$/;
const V11_NUM = /^(0[0-7]+|[0-9]+(:[0-5]?[0-9])+)$/;

/** 따옴표 없이 쓴 값 중 YAML 1.1 에서 다르게 읽힐 수 있는 것: [{ line, value, kind }] */
export const yaml11Gotchas = (text) => {
  const out = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, '');
    if (/^\s*#/.test(line)) return;
    const m = /^\s*(?:-\s+)?(?:[^:'"#\s][^:#]*?:\s+|-\s+)?([^'"\s[{][^#]*?)\s*$/.exec(line);
    if (!m) return;
    const v = m[1];
    if (V11_BOOL.test(v)) out.push({ line: i + 1, value: v, kind: 'bool' });
    else if (V11_NUM.test(v)) out.push({ line: i + 1, value: v, kind: 'number' });
  });
  return out;
};

/** YAML(여러 문서 가능) → JSON 문자열 */
export const yamlToJson = (text, indent = 2) => {
  try {
    const docs = [];
    yaml.loadAll(text, (d) => docs.push(d));
    const data = docs.length === 1 ? docs[0] : docs;
    return { ok: true, output: JSON.stringify(data, null, indent) ?? 'null', docs: docs.length, gotchas: yaml11Gotchas(text) };
  } catch (e) {
    return { ok: false, error: errInfo(e) };
  }
};

/** JSON → YAML 문자열 */
export const jsonToYaml = (text, indent = 2) => {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    // "at position 12" → 줄·칸
    const pos = /position (\d+)/.exec(e.message);
    let line = null;
    let column = null;
    if (pos) {
      const before = text.slice(0, Number(pos[1]));
      line = before.split('\n').length;
      column = before.length - before.lastIndexOf('\n');
    }
    return { ok: false, error: { message: e.message, line, column, snippet: '' } };
  }
  return { ok: true, output: yaml.dump(data, { indent, lineWidth: -1, noRefs: true, quotingType: '"' }) };
};
