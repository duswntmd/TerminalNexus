// 오류 문구 사전이 가리키는 사이트 안 주소("learn/슬러그")를 제목과 함께 풀어 준다. 화면과 prerender 가 함께 쓴다.
import { ARTICLES } from './articles.js';
import { PLAYBOOKS } from './playbooks.js';
import { DRILLS } from './drills.js';
import { TOOL_IDS } from './searchIndex.js';

const LISTS = { learn: ['article', ARTICLES], playbook: ['playbook', PLAYBOOKS], drill: ['drill', DRILLS] };

/** { type, path, title } 또는 도구면 { type, path, titleKey }. 없는 주소면 null */
export const siteLink = (ref) => {
  const [base, id] = ref.split('/');
  if (base === 'tools') return TOOL_IDS.includes(id) ? { type: 'tool', path: `/tools/${id}`, titleKey: `tools.${id}.name` } : null;
  const [type, list] = LISTS[base] || [];
  const x = list?.find((v) => v.slug === id);
  return x ? { type, path: `/${base}/${id}`, title: x.title } : null;
};

export const errorMetaDesc = (e) => `${e.msg} 오류의 뜻과 해결 순서. ${e.ko} 흔한 원인: ${e.causes.map(([c]) => c.replace(/`/g, '')).join(', ')}`.slice(0, 160);
