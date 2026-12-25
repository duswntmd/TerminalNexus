// 이 글을 "관련 글"로 걸어 둔 실무 절차서·명령 연습. 화면(RelatedPractice.jsx)과 미리 만들기(prerender.mjs)가 같이 쓴다
export const practiceFor = (slug, PLAYBOOKS, DRILLS) => [
  ...PLAYBOOKS.filter((p) => p.related?.learn?.includes(slug)).map((p) => ({ to: `/playbook/${p.slug}`, title: p.title, kind: 'playbook' })),
  ...DRILLS.filter((d) => d.related?.learn?.includes(slug)).map((d) => ({ to: `/drill/${d.slug}`, title: d.title, kind: 'drill' })),
];
