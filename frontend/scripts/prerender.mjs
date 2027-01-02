// 빌드 뒤 공개 페이지마다 제목·설명·본문이 들어간 HTML을 만든다.
// 자바스크립트를 실행하지 않는 크롤러도 페이지 내용을 읽을 수 있게 하고, 화면이 뜨면 React가 대체한다.
// sitemap.xml도 같은 목록으로 생성한다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTICLES, ARTICLE_CATS } from '../src/content/articles.js';
import { RULE_GUIDES } from '../src/content/rules.js';
import { PLAYBOOKS, PLAYBOOK_AREAS } from '../src/content/playbooks.js';
import { DRILLS, DRILL_AREAS } from '../src/content/drills.js';
import { INCIDENT_LIST } from '../src/lib/rocky/incident.js';
import { INCIDENT_BY_ERROR } from '../src/content/incidentErrors.js';
import { practiceFor } from '../src/pages/learn/relatedPracticeList.js';
import { PATHS, pathsWith } from '../src/content/paths.js';
import { COMMANDS, COMMAND_CATS, catLabel } from '../src/content/commands.js';
import { usedIn } from '../src/content/commandRefs.js';
import { ERRORS, ERROR_CATS, errCatLabel, findError } from '../src/content/errors.js';
import { errorMetaDesc, siteLink } from '../src/content/errorLinks.js';
import { ALL_NAV, isHiddenPath } from '../src/nav.js';
import * as AR from '../src/content/arcRaiders.js';
import * as DB from '../src/content/arcRaidersDb.js';
import { PAGE_DETAILS, DESC_OVERRIDES, TOOL_DESC_SUFFIX } from './pageDetails.mjs';
import { PORTS } from '../src/pages/tools/portsData.js';
import { HTTP_STATUS } from '../src/pages/tools/httpStatusData.js';

const SITE = 'https://tnhub.kr';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const ko = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/locales/ko.json'), 'utf8'));
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');

const TOOL_IDS = ['json', 'yaml', 'encode', 'jwt', 'timestamp', 'regex', 'hash', 'diff', 'random', 'subnet', 'ports', 'http', 'logs', 'raid', 'cron', 'chmod', 'nginx', 'systemd', 'sshd', 'fstab', 'logrotate', 'avc', 'compose', 'transfer'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
const links = (items) => `<ul>${items.map(([href, text]) => `<li>${link(href, text)}</li>`).join('')}</ul>`;

const blockHtml = (b) => {
  if (b.h) return `<h2>${esc(b.h)}</h2>`;
  if (b.code) return `<pre><code>${esc(b.code)}</code></pre>`;
  if (b.list) return `<ul>${b.list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  if (b.q) return `<details><summary>${esc(b.q)}</summary><p>${esc(b.a)}</p></details>`;
  return `<p>${esc(b.p)}</p>`;
};

const crumbs = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + url })),
});

const siteLinks = `<nav>${links([
  ['/paths', ko.paths.title], ['/learn', ko.learn.title], ['/playbook', ko.playbook.title], ['/drill', ko.drill.title], ['/commands', ko.commands.title], ['/errors', ko.errors.title], ['/rules', ko.rules.title], ['/tools', ko.tools.title], ['/cert', ko.cert.title], ['/about', '사이트 소개와 운영 원칙'], ['/guide', '기능 안내'], ['/partner', ko.partner.title], ['/privacy', '개인정보처리방침'], ['/terms', '이용약관'],
])}</nav>`;

const pages = [];
const add = (page) => pages.push(page);

add({
  url: '/',
  file: 'home.html',
  title: template.match(/<title>([^<]*)/)[1],
  desc: ko.main.meta_desc,
  body: `<h1>${esc(ko.home.title_1)} ${esc(ko.home.title_2)}</h1><p>${esc(ko.home.lead)}</p>
<h2>${esc(ko.learn.title)}</h2>${links(ARTICLES.map((a) => [`/learn/${a.slug}`, a.title]))}
<h2>${esc(ko.playbook.title)}</h2>${links(PLAYBOOKS.map((x) => [`/playbook/${x.slug}`, x.title]))}
<h2>${esc(ko.drill.title)}</h2>${links(DRILLS.map((x) => [`/drill/${x.slug}`, x.title]))}
<h2>${esc(ko.commands.title)}</h2>${links(COMMANDS.map((c) => [`/commands/${c.name}`, c.name]))}
<h2>${esc(ko.errors.title)}</h2>${links(ERRORS.map((e) => [`/errors/${e.slug}`, e.msg]))}
<h2>${esc(ko.rules.title)}</h2>${links(RULE_GUIDES.filter((g) => !isHiddenPath(`/rules/${g.slug}`)).map((g) => [`/rules/${g.slug}`, g.title]))}
<h2>${esc(ko.tools.title)}</h2>${links(TOOL_IDS.map((id) => [`/tools/${id}`, ko.tools[id].name]))}`,
});

add({
  url: '/tools',
  title: ko.tools.meta_title,
  desc: ko.tools.meta_desc,
  body: `<h1>${esc(ko.tools.title)}</h1><p>${esc(ko.tools.subtitle)}</p>
<ul>${TOOL_IDS.map((id) => `<li>${link(`/tools/${id}`, ko.tools[id].name)}: ${esc(ko.tools[id].desc)}</li>`).join('')}</ul>`,
  jsonLd: [crumbs([[ko.tools.title, '/tools']])],
});

for (const id of TOOL_IDS) {
  const tool = ko.tools[id];
  const related = ARTICLES.filter((a) => a.tool === id);
  add({
    url: `/tools/${id}`,
    title: `${tool.name} | TerminalNexus`,
    desc: tool.desc,
    body: `<p>${link('/tools', ko.tools.title)}</p><h1>${esc(tool.name)}</h1><p>${esc(tool.desc)}</p>
${id === 'ports' ? `<table><thead><tr><th>포트</th><th>프로토콜</th><th>서비스</th><th>설명</th></tr></thead><tbody>${PORTS.map((p) => `<tr><td>${p[0]}</td><td>${p[1]}</td><td>${esc(p[2])}</td><td>${esc(p[3])}</td></tr>`).join('')}</tbody></table>` : ''}
${id === 'http' ? `<dl>${HTTP_STATUS.map((x) => `<dt>${x[0]} ${esc(x[1])}</dt><dd>${esc(x[2])}</dd>`).join('')}</dl>` : ''}
${(tool.guide || []).map((g) => `<h2>${esc(g.q)}</h2><p>${esc(g.a)}</p>`).join('')}
${related.length ? `<h2>관련 글</h2>${links(related.map((a) => [`/learn/${a.slug}`, a.title]))}` : ''}
<h2>${esc(ko.tools.others)}</h2>${links(TOOL_IDS.filter((x) => x !== id).map((x) => [`/tools/${x}`, ko.tools[x].name]))}`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'WebApplication', name: tool.name, description: tool.desc, url: `${SITE}/tools/${id}`, applicationCategory: 'DeveloperApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } },
      crumbs([[ko.tools.title, '/tools'], [tool.name, `/tools/${id}`]]),
    ],
  });
}

add({
  url: '/learn',
  title: ko.learn.meta_title,
  desc: ko.learn.meta_desc,
  body: `<h1>${esc(ko.learn.title)}</h1><p>${esc(ko.learn.subtitle)}</p>
${ARTICLE_CATS.map((cat) => `<h2>${esc(ko.learn[`cat_${cat}`])}</h2><ul>${ARTICLES.filter((a) => a.cat === cat).map((a) => `<li>${link(`/learn/${a.slug}`, a.title)}: ${esc(a.desc)}</li>`).join('')}</ul>`).join('')}`,
  jsonLd: [crumbs([[ko.learn.title, '/learn']])],
});

// 이 글을 관련 글로 건 절차서·연습 (화면의 RelatedPractice 와 같은 목록)
const practiceHtml = (slug) => {
  const list = practiceFor(slug, PLAYBOOKS, DRILLS).slice(0, 6);
  return list.length ? `<h2>${esc(ko.learn.practice)}</h2>${links(list.map((x) => [x.to, x.title]))}` : '';
};
// 학습 경로의 다음 단계 (화면의 PathNext 와 같은 목록)
const pathNextHtml = (kind, slug) => {
  const l = pathsWith(kind, slug).filter((x) => x.next);
  return l.length ? `<h2>${esc(ko.paths.next_step)}</h2>${links(l.map((x) => [`/${x.next[0]}/${x.next[1]}`, `${x.path.title}: ${x.next[2]}`]))}` : '';
};
for (const a of ARTICLES) {
  add({
    url: `/learn/${a.slug}`,
    lastmod: a.updated || a.date,
    title: `${a.title} | TerminalNexus`,
    desc: a.desc,
    type: 'article',
    body: `<article><p>${link('/learn', ko.learn.title)}</p><h1>${esc(a.title)}</h1><p>${esc(a.desc)}</p><p>글 에고수 · ${a.date}${a.updated ? ` · 수정 ${a.updated}` : ''}</p>
${a.body.map(blockHtml).join('')}${practiceHtml(a.slug)}${pathNextHtml('learn', a.slug)}${a.tool ? `<p>${link(`/tools/${a.tool}`, ko.tools[a.tool].name)}</p>` : ''}</article>`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'TechArticle', headline: a.title, description: a.desc, datePublished: a.date, dateModified: a.updated || a.date, inLanguage: 'ko', url: `${SITE}/learn/${a.slug}`, author: { '@type': 'Person', name: '에고수', url: `${SITE}/about` }, publisher: { '@type': 'Organization', name: 'TerminalNexus', logo: { '@type': 'ImageObject', url: `${SITE}/favicon-192.png` } } },
      crumbs([[ko.learn.title, '/learn'], [a.title, `/learn/${a.slug}`]]),
    ],
  });
}

// 학습 경로
{
  const T = {};
  ARTICLES.forEach((a) => { T[`learn/${a.slug}`] = a.title; });
  PLAYBOOKS.forEach((p) => { T[`playbook/${p.slug}`] = p.title; });
  DRILLS.forEach((d) => { T[`drill/${d.slug}`] = d.title; });
  add({
    url: '/paths',
    title: `${ko.paths.title} | TerminalNexus`,
    desc: ko.paths.meta_desc,
    body: `<h1>${esc(ko.paths.title)}</h1><p>${esc(ko.paths.desc)}</p>
${PATHS.map((p) => `<h2 id="${p.slug}">${esc(p.title)}</h2><p>${esc(p.desc)}</p><ol>${p.steps.map(([k, s, why]) => `<li>${link(`/${k}/${s}`, T[`${k}/${s}`])}: ${esc(why)}</li>`).join('')}</ol>`).join('')}`,
    jsonLd: [crumbs([[ko.paths.title, '/paths']])],
  });
}

// 실무 절차서
const pbItems = (items) => `<ul>${items.map((x) => `<li>${esc(x.text)}${x.code ? `<pre><code>${esc(x.code)}</code></pre>` : ''}</li>`).join('')}</ul>`;
add({
  url: '/playbook',
  title: ko.playbook.meta_title,
  desc: ko.playbook.meta_desc,
  body: `<h1>${esc(ko.playbook.title)}</h1><p>${esc(ko.playbook.subtitle)}</p>
${PLAYBOOK_AREAS.map((ar) => [ar, PLAYBOOKS.filter((x) => x.area === ar)]).filter(([, l]) => l.length).map(([ar, l]) => `<h2>${esc(ko.playbook.areas[ar])}</h2><ul>${l.map((x) => `<li>${link(`/playbook/${x.slug}`, x.title)}: ${esc(x.desc)}</li>`).join('')}</ul>`).join('')}`,
  jsonLd: [crumbs([[ko.playbook.title, '/playbook']])],
});
for (const x of PLAYBOOKS) {
  const P = ko.playbook;
  add({
    url: `/playbook/${x.slug}`,
    lastmod: x.updated || x.date,
    title: `${x.title} | ${P.title} | TerminalNexus`,
    desc: x.desc,
    type: 'article',
    body: `<article><p>${link('/playbook', P.title)}</p><h1>${esc(x.title)}</h1><p>${esc(x.desc)}</p><p>${esc(P.risk[x.risk])} · ${esc(P.minutes.replace('{{n}}', x.minutes))} · ${esc(x.env)}</p>
<h2>${esc(P.when)}</h2><ul>${x.when.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
<h2>${esc(P.before)}</h2>${pbItems(x.before)}
<h2>${esc(P.steps)}</h2><ol>${x.steps.map((st) => `<li><h3>${esc(st.title)}</h3><p>${esc(st.why)}</p><pre><code>${esc(st.code)}</code></pre>${st.expect ? `<p>${esc(P.expect)}: ${esc(st.expect)}</p>` : ''}</li>`).join('')}</ol>
<h2>${esc(P.verify)}</h2>${pbItems(x.verify)}
<h2>${esc(P.rollback)}</h2>${pbItems(x.rollback)}
<h2>${esc(P.pitfalls)}</h2><ul>${x.pitfalls.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>${pathNextHtml('playbook', x.slug)}</article>`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'HowTo', name: x.title, description: x.desc, totalTime: `PT${x.minutes}M`, inLanguage: 'ko', step: x.steps.map((st, i) => ({ '@type': 'HowToStep', position: i + 1, name: st.title, text: st.why })) },
      crumbs([[P.title, '/playbook'], [x.title, `/playbook/${x.slug}`]]),
    ],
  });
}

// 실무 명령 연습: 정적 HTML에는 명령 정리표를 넣는다
const D = ko.drill;
add({
  url: '/drill',
  title: D.meta_title,
  desc: D.meta_desc,
  body: `<h1>${esc(D.title)}</h1><p>${esc(D.subtitle)}</p><ol>${[1, 2, 3].map((l) => `<li>${esc(D[`level_${l}`])}: ${esc(D[`level_${l}_desc`])}</li>`).join('')}</ol>
${DRILL_AREAS.map((ar) => [ar, DRILLS.filter((x) => x.area === ar)]).filter(([, l]) => l.length).map(([ar, l]) => `<h2>${esc(D.areas[ar])}</h2><ul>${l.map((x) => `<li>${link(`/drill/${x.slug}`, x.title)}: ${esc(x.desc)}</li>`).join('')}</ul>`).join('')}`,
  jsonLd: [crumbs([[D.title, '/drill']])],
});
for (const x of DRILLS) {
  add({
    url: `/drill/${x.slug}`,
    lastmod: x.updated || x.date,
    title: `${x.title} | ${D.title} | TerminalNexus`,
    desc: x.desc,
    body: `<article><p>${link('/drill', D.title)}</p><h1>${esc(x.title)}</h1><p>${esc(x.desc)}</p><h2>${esc(D.sheet)}</h2><ol>${x.steps.map((st) => `<li><code>${esc(st.cmd)}</code> ${esc(st.desc)}${st.why ? `<br>${esc(st.why)}` : ''}</li>`).join('')}</ol>${pathNextHtml('drill', x.slug)}</article>`,
    jsonLd: [crumbs([[D.title, '/drill'], [x.title, `/drill/${x.slug}`]])],
  });
}

// 장애 대응 실전 모드: 상황별 접수 내용과 힌트, 단계별 연습 링크
const IC = ko.incident;
add({
  url: '/incident',
  title: IC.meta_title,
  desc: IC.meta_desc,
  body: `<article><p>${link('/drill', ko.drill.title)}</p><h1>${esc(IC.title)}</h1><p>${esc(IC.subtitle)}</p><ol><li>${esc(IC.how_1)}</li><li>${esc(IC.how_2)}</li><li>${esc(IC.how_3)}</li></ol><p>${link('/learn/incident-response-report', IC.guide)} · ${link('/paths#incident-ready', IC.path)}</p>
${INCIDENT_LIST.map((x) => `<section><h2>${esc(x.title)}</h2><p>${esc(x.ticket.join(' '))}</p><details><summary>${esc(IC.hints)}</summary><ol>${x.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ol></details><p>${link(`/drill/${x.drill}`, IC.drill)}</p></section>`).join('')}</article>`,
  jsonLd: [crumbs([[ko.drill.title, '/drill'], [IC.title, '/incident']])],
});

// 리눅스 명령어 사전
{
  const C = ko.commands;
  const tick = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  add({
    url: '/commands',
    title: C.meta_title,
    desc: C.meta_desc,
    body: `<h1>${esc(C.title)}</h1><p>${esc(C.subtitle.replace('{{n}}', COMMANDS.length))}</p>
${COMMAND_CATS.map(([k, label]) => `<h2>${esc(label)}</h2><ul>${COMMANDS.filter((c) => c.cat === k).map((c) => `<li>${link(`/commands/${c.name}`, c.name)}: ${esc(c.summary)}</li>`).join('')}</ul>`).join('')}`,
    jsonLd: [crumbs([[C.title, '/commands']])],
  });
  for (const c of COMMANDS) {
    const r = usedIn(c.name, { PLAYBOOKS, DRILLS, ARTICLES, ERRORS });
    const refs = [[C.ref_playbook, '/playbook', r.playbooks], [C.ref_drill, '/drill', r.drills], [C.ref_learn, '/learn', r.articles], [C.ref_error, '/errors', r.errors]].filter(([, , l]) => l.length);
    const title = C.detail_title.replace('{{name}}', c.name).replace('{{summary}}', c.summary.replace(/\.$/, ''));
    add({
      url: `/commands/${c.name}`,
      title: `${title} | TerminalNexus`,
      desc: `리눅스 ${c.name} 명령어 사용법과 실무 예시. ${c.summary} 예: ${c.ex.slice(0, 3).map(([cmd]) => cmd.split('\n')[0]).join(', ')}`.slice(0, 160),
      body: `<article><p>${link('/commands', C.title)} / ${esc(catLabel(c.cat))}</p><h1>${esc(c.name)}</h1><p>${esc(c.summary)}</p>
<h2>${esc(C.syntax)}</h2><pre><code>${esc(c.syntax)}</code></pre>
<h2>${esc(C.examples)}</h2><ul>${c.ex.map(([cmd, d]) => `<li>${esc(d)}<pre><code>${esc(cmd)}</code></pre></li>`).join('')}</ul>
<h2>${esc(C.tip)}</h2><p>${tick(c.tip)}</p>
${refs.length ? `<h2>${esc(C.used_in)}</h2>${refs.map(([h, base, l]) => `<h3>${esc(h)}</h3>${links(l.slice(0, 8).map((x) => [`${base}/${x.slug}`, x.title]))}`).join('')}` : ''}
${c.see?.length ? `<h2>${esc(C.see)}</h2>${links(c.see.map((n) => [`/commands/${n}`, n]))}` : ''}</article>`,
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'TechArticle', headline: title, description: c.summary, inLanguage: 'ko', url: `${SITE}/commands/${c.name}`, author: { '@type': 'Person', name: '에고수', url: `${SITE}/about` } },
        crumbs([[C.title, '/commands'], [c.name, `/commands/${c.name}`]]),
      ],
    });
  }
}

// 오류 문구 사전
{
  const E = ko.errors;
  const tick = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  add({
    url: '/errors',
    title: E.meta_title,
    desc: E.meta_desc,
    body: `<h1>${esc(E.title)}</h1><p>${esc(E.subtitle.replace('{{n}}', ERRORS.length))}</p>
${ERROR_CATS.map(([k, label]) => `<h2>${esc(label)}</h2><ul>${ERRORS.filter((e) => e.cat === k).map((e) => `<li>${link(`/errors/${e.slug}`, e.msg)}: ${esc(e.ko)}</li>`).join('')}</ul>`).join('')}`,
    jsonLd: [crumbs([[E.title, '/errors']])],
  });
  for (const e of ERRORS) {
    const title = E.detail_title.replace('{{msg}}', () => e.msg);
    const more = e.links.map(siteLink).map((l) => [l.path, l.title || ko.tools[l.path.split('/').pop()].name]);
    add({
      url: `/errors/${e.slug}`,
      title: `${title} | TerminalNexus`,
      desc: errorMetaDesc(e),
      body: `<article><p>${link('/errors', E.title)} / ${esc(errCatLabel(e.cat))}</p><h1>${esc(e.msg)}</h1><p>${esc(e.ko)}</p>
<h2>${esc(E.looks)}</h2><pre><code>${esc(e.sample.join('\n'))}</code></pre>
<h2>${esc(E.mean)}</h2><p>${tick(e.mean)}</p>
<h2>${esc(E.causes)}</h2><dl>${e.causes.map(([c, how]) => `<dt>${tick(c)}</dt><dd>${tick(how)}</dd>`).join('')}</dl>
<h2>${esc(E.checks)}</h2><ul>${e.checks.map(([cmd, d]) => `<li>${tick(d)}<pre><code>${esc(cmd)}</code></pre></li>`).join('')}</ul>
<h2>${esc(E.fix)}</h2><ol>${e.fix.map(([d, cmd]) => `<li>${tick(d)}${cmd ? `<pre><code>${esc(cmd)}</code></pre>` : ''}</li>`).join('')}</ol>
<h2>${esc(E.tip)}</h2><p>${tick(e.tip)}</p>
${INCIDENT_BY_ERROR[e.slug] ? `<h2>${esc(E.incident_title)}</h2><p>${esc(E.incident_desc.replace('{{title}}', () => INCIDENT_BY_ERROR[e.slug][1]))} ${link('/incident', ko.incident.title)}</p>` : ''}
<h2>${esc(E.more)}</h2>${links(more)}
<h2>${esc(E.see)}</h2>${links(e.see.map((s) => [`/errors/${s}`, findError(s).msg]))}</article>`,
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'TechArticle', headline: title.slice(0, 110), description: e.ko, inLanguage: 'ko', url: `${SITE}/errors/${e.slug}`, author: { '@type': 'Person', name: '에고수', url: `${SITE}/about` } },
        crumbs([[E.title, '/errors'], [e.msg, `/errors/${e.slug}`]]),
      ],
    });
  }
}

// 게임 규칙 가이드: 표·그림 블록은 글로 풀고, 계산기 같은 위젯은 설명 한 줄로 대신한다
const WIDGET_TEXT = {
  'hwatu-grid': '',
  'seotda-ranks': '',
  'seotda-checker': '<p>족보 확인기: 카드를 2장 또는 3장 고르면 족보를 알려 줍니다.</p>',
  'gostop-calculator': '<p>고스톱 점수 계산기: 먹은 패와 고 횟수, 상대 피·광 장수를 넣으면 피박·광박·멍따·고박까지 곱한 최종 점수를 계산합니다.</p>',
};
const ruleBlockHtml = (b) => {
  if (b.table) return `<table><thead><tr>${b.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  if (b.omok) return `<p>[그림] ${esc(b.omok.note)}</p>`;
  if (b.widget) return WIDGET_TEXT[b.widget] || '';
  return blockHtml(b);
};

add({
  url: '/rules',
  title: ko.rules.meta_title,
  desc: ko.rules.meta_desc,
  body: `<h1>${esc(ko.rules.title)}</h1><p>${esc(ko.rules.subtitle)}</p>
<ul>${RULE_GUIDES.filter((g) => !isHiddenPath(`/rules/${g.slug}`)).map((g) => `<li>${link(`/rules/${g.slug}`, g.title)}: ${esc(g.desc)}</li>`).join('')}</ul>`,
  jsonLd: [crumbs([[ko.rules.title, '/rules']])],
});

for (const g of RULE_GUIDES) {
  add({
    url: `/rules/${g.slug}`,
    lastmod: g.date,
    title: `${g.title} | TerminalNexus`,
    desc: g.desc,
    type: 'article',
    body: `<article><p>${link('/rules', ko.rules.title)}</p><h1>${esc(g.title)}</h1><p>${esc(g.desc)}</p><p>글 에고수 · ${g.date}</p>
${g.body.map(ruleBlockHtml).join('')}
<h2>자주 묻는 질문</h2>${g.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}
<p>${link(g.game, `${g.gameName} 바로 하기`)}</p></article>`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.desc, datePublished: g.date, dateModified: g.date, inLanguage: 'ko', url: `${SITE}/rules/${g.slug}`, author: { '@type': 'Person', name: '에고수', url: `${SITE}/about` }, publisher: { '@type': 'Organization', name: 'TerminalNexus', logo: { '@type': 'ImageObject', url: `${SITE}/favicon-192.png` } } },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      crumbs([[ko.rules.title, '/rules'], [g.short, `/rules/${g.slug}`]]),
    ],
  });
}

add({
  url: '/play/reversi',
  title: ko.reversi.meta_title,
  desc: ko.reversi.meta_desc,
  body: `<h1>${esc(ko.reversi.title)}</h1><p>${esc(ko.reversi.meta_desc)}</p>
<h2>${esc(ko.reversi.rules_title)}</h2><ul>${ko.reversi.rules.map(([n, d]) => `<li><b>${esc(n)}</b>: ${esc(d)}</li>`).join('')}</ul><p>${esc(ko.reversi.tip)}</p>`,
});

add({
  url: '/play/checkers',
  title: ko.checkers.meta_title,
  desc: ko.checkers.meta_desc,
  body: `<h1>${esc(ko.checkers.title)}</h1><p>${esc(ko.checkers.meta_desc)}</p>
<h2>${esc(ko.checkers.rules_title)}</h2><ul>${ko.checkers.rules.map(([n, d]) => `<li><b>${esc(n)}</b>: ${esc(d)}</li>`).join('')}</ul><p>${esc(ko.checkers.tip)}</p>`,
});

add({
  url: '/play/sudoku',
  title: ko.sudoku.meta_title,
  desc: ko.sudoku.meta_desc,
  body: `<h1>${esc(ko.sudoku.title)}</h1><p>${esc(ko.sudoku.meta_desc)}</p>
<h2>${esc(ko.sudoku.rules_title)}</h2><ul>${ko.sudoku.rules.map(([n, d]) => `<li><b>${esc(n)}</b>: ${esc(d)}</li>`).join('')}</ul>`,
});

add({
  url: '/cert',
  title: ko.cert.meta_title,
  desc: ko.cert.meta_desc,
  body: `<h1>${esc(ko.cert.title)}</h1><p>${esc(ko.cert.subtitle)}</p>
<h2>${esc(ko.cert.practice_title)}</h2><p>${esc(ko.cert.practice_desc)}</p>
<ul><li>${esc(ko.cert.subject_basic)}</li><li>${esc(ko.cert.subject_ops)}</li><li>${esc(ko.cert.subject_apps)}</li></ul>
<p>${esc(ko.cert.disclaimer)}</p>`,
});

add({
  url: '/lotto',
  title: '로또 6/45 당첨번호 조회와 통계 | TerminalNexus',
  desc: ko.lotto.subtitle || '로또 6/45 회차별 당첨번호와 번호 통계를 확인하세요.',
  body: `<h1>로또 6/45 당첨번호</h1><p>${esc(ko.lotto.subtitle || '')}</p><p>회차별 당첨번호, 번호 통계, 내 번호 확인, 번호 생성 기능을 제공합니다. 로또 추첨은 무작위이며 어떤 도구도 당첨을 보장하지 않습니다.</p>`,
});

add({
  url: '/about',
  title: ko.about.meta_title,
  desc: ko.about.meta_desc,
  body: `<h1>${esc(ko.about.title)}</h1><p>${esc(ko.about.intro)}</p>${ko.about.sections.map((s) => `<h2>${esc(s.h)}</h2><p>${esc(s.p)}</p>`).join('')}`,
});

add({
  url: '/partner',
  title: ko.partner.meta_title,
  desc: ko.partner.meta_desc,
  body: `<h1>${esc(ko.partner.title)}</h1><p>${esc(ko.partner.intro)}</p>${ko.partner.sections.map((s) => `<h2>${esc(s.h)}</h2>${s.p ? `<p>${esc(s.p)}</p>` : ''}${s.list ? `<ul>${s.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`).join('')}<p>문의: efvihv@gmail.com</p>`,
});

// 약관류는 화면 코드의 한국어 본문을 그대로 옮긴다
const legalBody = (file) => {
  const src = fs.readFileSync(path.join(ROOT, 'src/pages', file), 'utf8');
  const ko = src.slice(src.indexOf('const KO_CONTENT'), src.indexOf('const EN_CONTENT'));
  return [...ko.matchAll(/<Typography\s+variant="(\w+)"[^>]*>([\s\S]*?)<\/Typography>/g)].map(([, variant, text]) => {
    const tag = { h4: 'h1', h6: 'h2' }[variant] || 'p';
    const clean = text.replace(/\{' '\}/g, ' ').trim().replace(/\s+/g, ' ');
    return `<${tag}>${clean}</${tag}>`;
  }).join('');
};

add({ url: '/privacy', title: '개인정보처리방침 | TerminalNexus', desc: 'TerminalNexus의 개인정보처리방침입니다.', body: legalBody('PrivacyPolicyPage.jsx') });
add({ url: '/terms', title: '이용약관 | TerminalNexus', desc: 'TerminalNexus의 이용약관입니다.', body: legalBody('TermsOfServicePage.jsx') });

add({ url: '/guide', title: '기능 안내 | TerminalNexus', desc: '터미널넥서스에서 이용할 수 있는 기능을 소개합니다.', body: `<h1>기능 안내</h1>${ko.guide.groups.map((g) => `<h2>${esc(g.name || g.title || '')}</h2><ul>${g.items.filter((i) => !isHiddenPath(i.path)).map((i) => `<li>${link(i.path, i.name)}: ${esc(i.desc)}</li>`).join('')}</ul>`).join('')}` });

// 체스: 화면 문구(ko.chess)로 규칙 설명까지 본문에 넣는다
add({
  url: '/play/chess',
  title: ko.chess.meta_title,
  desc: ko.chess.meta_desc,
  body: `<h1>${esc(ko.chess.title)}</h1><p>${esc(ko.chess.meta_desc)}</p>
<h2>${esc(ko.chess.modes.ai)} · ${esc(ko.chess.modes.local)} · ${esc(ko.chess.modes.online)}</h2><p>${esc(ko.guide.groups.flatMap((g) => g.items).find((i) => i.path === '/play/chess').desc)}</p>
<h2>${esc(ko.chess.rules_title)}</h2><ul>${ko.chess.rules.map(([name, desc]) => `<li>${esc(name)}: ${esc(desc)}</li>`).join('')}</ul>`,
  jsonLd: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: ko.chess.title, description: ko.chess.meta_desc, url: `${SITE}/play/chess`, applicationCategory: 'GameApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } }],
});

// 고스톱 맞고: 채택한 규칙 전체를 본문에 넣는다
add({
  url: '/play/gostop',
  title: ko.gostop.meta_title,
  desc: ko.gostop.meta_desc,
  body: `<h1>${esc(ko.gostop.title)}</h1><p>${esc(ko.gostop.meta_desc)}</p><p>${esc(ko.gostop.virtual_notice)}</p>
<h2>${esc(ko.gostop.modes.ai)} · ${esc(ko.gostop.modes.online)}</h2><p>${esc(ko.guide.groups.flatMap((g) => g.items).find((i) => i.path === '/play/gostop').desc)}</p>
<h2>${esc(ko.gostop.rules_title)}</h2>${ko.gostop.rules.map((s) => `<h3>${esc(s.h)}</h3><ul>${s.items.map(([name, desc]) => `<li>${esc(name)}: ${esc(desc)}</li>`).join('')}</ul>`).join('')}
<p>${link('https://commons.wikimedia.org/wiki/Category:SVG_Hwatu', ko.gostop.card_credit)}</p>`,
  jsonLd: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: ko.gostop.title, description: ko.gostop.meta_desc, url: `${SITE}/play/gostop`, applicationCategory: 'GameApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } }],
});

// 오목: 규칙 선택과 금수 설명을 본문에 넣는다
add({
  url: '/play/omok',
  title: ko.omok.meta_title,
  desc: ko.omok.meta_desc,
  body: `<h1>${esc(ko.omok.title)}</h1><p>${esc(ko.omok.meta_desc)}</p>
<h2>${esc(ko.omok.modes.ai)} · ${esc(ko.omok.modes.local)} · ${esc(ko.omok.modes.online)}</h2><p>${esc(ko.guide.groups.flatMap((g) => g.items).find((i) => i.path === '/play/omok').desc)}</p>
<h2>${esc(ko.omok.setup.rule)}</h2><ul>${['renju', 'standard', 'free'].map((r) => `<li>${esc(ko.omok.rule[r])}: ${esc(ko.omok.rule[`${r}_desc`])}</li>`).join('')}</ul>
<h2>${esc(ko.omok.rules_title)}</h2><ul>${ko.omok.rules.map(([name, desc]) => `<li>${esc(name)}: ${esc(desc)}</li>`).join('')}</ul>`,
  jsonLd: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: ko.omok.title, description: ko.omok.meta_desc, url: `${SITE}/play/omok`, applicationCategory: 'GameApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } }],
});

// 섯다: 족보와 채택한 규칙을 본문에 넣는다
add({
  url: '/play/seotda',
  title: ko.seotda.meta_title,
  desc: ko.seotda.meta_desc,
  body: `<h1>${esc(ko.seotda.title)}</h1><p>${esc(ko.seotda.meta_desc)}</p><p>${esc(ko.seotda.notice)}</p>
<h2>${esc(ko.seotda.modes.two)} · ${esc(ko.seotda.modes.three)}</h2><ul>${['two', 'three'].map((m) => `<li>${esc(ko.seotda.modes[m])}: ${esc(ko.seotda.mode_desc[m])}</li>`).join('')}</ul><h2>${esc(ko.seotda.tabs.ai)} · ${esc(ko.seotda.tabs.online)}</h2><p>${esc(ko.guide.groups.flatMap((g) => g.items).find((i) => i.path === '/play/seotda').desc)}</p>
<h2>${esc(ko.seotda.ranks_title)}</h2><ol>${ko.seotda.ranks.map(([name, desc]) => `<li>${esc(name)}: ${esc(desc)}</li>`).join('')}</ol>
<h2>${esc(ko.seotda.specials_title)}</h2><ul>${ko.seotda.specials.map(([name, desc]) => `<li>${esc(name)}: ${esc(desc)}</li>`).join('')}</ul>
<h2>${esc(ko.seotda.rules_title)}</h2><ul>${ko.seotda.rules.map(([name, desc]) => `<li>${esc(name)}: ${esc(desc)}</li>`).join('')}</ul>`,
  jsonLd: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: ko.seotda.title, description: ko.seotda.meta_desc, url: `${SITE}/play/seotda`, applicationCategory: 'GameApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } }],
});

// ARC Raiders 비공식 정보: 하위 페이지마다 데이터 전체를 본문으로 넣는다
const arcSrc = (ids) => ids.map((id) => link(AR.SOURCES[id].url, AR.SOURCES[id].name)).join(', ');
const arcFoot = (ids) => `<p>정보 확인일 ${AR.CHECKED} · 출처: ${arcSrc([...new Set(ids)])}</p>`;
const qty = (list) => list.map(([n, name]) => `${name} ×${n}`).join(', ');
const recycleText = (i) => (i.recycle === null ? '재활용 불가' : i.recycle ? qty(i.recycle) : '확인 필요');
const dbLink = (id, name) => (id === 'page' ? link(DB.wikiUrl(name), `ARC Raiders Wiki: ${name}`) : link(DB.DB_SOURCES[id].url, DB.DB_SOURCES[id].name));
const dbFoot = (ids, name) => `<p>정보 확인일 ${DB.DB_CHECKED} · 출처: ${[...new Set(ids)].map((id) => dbLink(id, name)).join(', ')}. ${esc(ko.arc.db_license)}</p>`;
const liveFoot = `<p>실시간 데이터 출처: ${link('https://metaforge.app/arc-raiders', 'MetaForge (metaforge.app/arc-raiders)')}. MetaForge 팀과 커뮤니티가 모은 비공식 정보입니다.</p>`;
const arcBody = {
  '': () => `<h2>게임 개요</h2><ul>${AR.FACTS.map((f) => `<li>${esc(f.k)}: ${esc(f.v)}${f.note ? ` (${esc(f.note)})` : ''}</li>`).join('')}</ul>${arcFoot(AR.FACTS.flatMap((f) => f.src))}
<h2>한 판의 흐름 (탈출형 루프)</h2><ol>${AR.LOOP.map((l) => `<li>${esc(l.step)}: ${esc(l.text)}</li>`).join('')}</ol>
<h2>핵심 시스템</h2>${AR.SYSTEMS.map((s) => `<h3>${esc(s.name)}</h3><p>${esc(s.text)}</p>`).join('')}${arcFoot(AR.SYSTEMS.flatMap((s) => s.src))}
<h2>초보자 팁</h2>${AR.TIPS.map((t) => `<h3>${esc(t.h)}</h3><p>${esc(t.p)}</p>`).join('')}${arcFoot(AR.TIPS.flatMap((t) => t.src))}`,
  maps: () => `<h2>맵 목록</h2>${AR.MAPS.map((m) => `<h3>${esc(m.name)} (${esc(m.ko)})</h3><p>추가 ${m.added} · ${esc(m.update)}. ${esc(m.text)}${m.keys.length ? ` 알려진 열쇠: ${esc(m.keys.join(', '))}` : ''}</p>`).join('')}${arcFoot(AR.MAPS.flatMap((m) => m.src))}
<h2>맵 조건</h2><ul>${AR.CONDITIONS.map((c) => `<li>${esc(c.name)}: ${esc(c.text)}</li>`).join('')}</ul>${arcFoot(AR.CONDITIONS.flatMap((c) => c.src))}`,
  arc: () => `<h2>ARC(적) 목록</h2><table><thead><tr><th>이름</th><th>형태</th><th>위협도</th><th>장갑</th><th>등장</th><th>설명</th></tr></thead><tbody>${AR.ARC.map((a) => `<tr><td>${link(`/games/arc-raiders/arc/${DB.slugify(a.name)}`, a.name)}</td><td>${esc(a.type)}</td><td>${esc(a.threat)}</td><td>${esc(a.armor)}</td><td>${esc(a.since)}</td><td>${esc(a.text)}</td></tr>`).join('')}</tbody></table>
<p>${esc(ko.arc.arc_hint)}</p>${arcFoot(AR.ARC.flatMap((a) => a.src))}`,
  weapons: () => `<h2>무기 목록</h2><table><thead><tr><th>이름</th><th>종류</th><th>탄약</th><th>희귀도</th><th>제작</th></tr></thead><tbody>${DB.WEAPONS.map((w) => `<tr><td>${esc(w.name)}</td><td>${esc(DB.WEAPON_CLASS_KO[w.cls])}</td><td>${esc(w.ammo)}</td><td>${esc(w.rarity ? DB.RARITY_KO[w.rarity] : '확인 필요')}</td><td>${esc(w.craft || '제작 목록에 없음')}${w.shop ? ' · Tian Wen 판매' : ''}</td></tr>`).join('')}</tbody></table>
<p>${esc(ko.arc.weapons_hint)}</p>${dbFoot(['wWeapons', 'dxWeapons', 'wWorkshop'])}`,
  items: () => `<h2>재료 목록</h2><table><thead><tr><th>이름</th><th>분류</th><th>희귀도</th><th>판매가</th><th>재활용하면</th></tr></thead><tbody>${DB.ITEMS.map((i) => `<tr><td>${link(`/games/arc-raiders/items/${i.slug}`, i.name)}</td><td>${esc(DB.ITEM_CATS[i.cat])}</td><td>${esc(DB.RARITY_KO[i.rarity])}</td><td>${i.sell}</td><td>${esc(recycleText(i))}</td></tr>`).join('')}</tbody></table>
<p>${esc(ko.arc.items_hint)}</p>${dbFoot(['wItems', 'wWorkshop', 'dx'])}`,
  workshop: () => `<h2>워크숍 작업대</h2>${DB.STATIONS.map((s) => `<h3>${esc(s.name)} (${s.levels}단계)</h3><p>${esc(s.text)}</p>${s.up.some((lv) => lv.length) ? `<ul>${s.up.map((lv, i) => `<li>${i + 1}단계 재료: ${esc(qty(lv) || '없음')}${s.crafts[i]?.length ? ` / 제작품: ${esc(s.crafts[i].join(', '))}` : ''}</li>`).join('')}</ul>` : ''}`).join('')}
<p>${esc(ko.arc.workshop_hint)}</p>${dbFoot(['wWorkshop', 'gfinity'])}`,
  traders: () => `<h2>상인</h2>${DB.TRADERS.map((t) => `<h3>${esc(t.name)} (${esc(t.role)})</h3><p>파는 물건: ${esc(t.sells)}. 결제: ${esc(t.pay)}.${t.note ? ` ${esc(t.note)}` : ''}</p>`).join('')}
<p>${esc(ko.arc.traders_hint)}</p>${dbFoot(['wTraders'])}`,
  quests: () => `<h2>퀘스트 목록</h2>${DB.QUESTS.map((x) => `<h3 id="${x.slug}">${esc(x.name)}</h3><p>의뢰인 ${esc(x.giver)} · 맵 ${esc(x.maps.length ? x.maps.map((m) => DB.QUEST_MAPS[m]).join(', ') : '제한 없음')} · 제출 ${esc(qty(x.turnIn) || '없음')} · 보상 ${esc(qty(x.reward))}</p>`).join('')}
<p>${esc(ko.arc.quests_hint)}</p>${dbFoot(['wQuests', 'dxQuests', 'shack'])}`,
  live: () => `<h2>맵 조건 일정</h2><p>Night Raid, Electromagnetic Storm, ARC Frigate, Matriarch, Harvester 같은 맵 조건이 맵마다 따로 돌아갑니다. 이 페이지는 서버 지역(아시아, 북미, 유럽, 오세아니아, 남미)별로 지금 진행 중인 조건과 다음 시작 시각을 1초 단위로 보여 줍니다.</p>${liveFoot}`,
  shop: () => `<h2>상인 재고</h2><p>Apollo, Celeste, Lance, Shani, Tian Wen이 지금 파는 물건과 구매가·판매가를 보여 줍니다.</p>${liveFoot}`,
  db: () => `<h2>아이템 데이터베이스</h2><p>외형 아이템을 뺀 모든 아이템을 이름, 분류, 희귀도로 검색하고 판매가나 무게당 가치 순으로 정렬합니다.</p>${liveFoot}`,
  trials: () => `<h2>주간 과제</h2><p>이번 주 진행 중인 주간 과제(Weekly Trials)와 끝나는 시각, 다음 주 예정 과제를 보여 줍니다. 완료한 과제를 체크해 둘 수 있습니다.</p>${liveFoot}`,
  upgrade: () => `<h2>작업대 업그레이드 계산기</h2><p>작업대 9종(Scrappy, Gunsmith, Gear Bench, Medical Lab, Explosives Station, Utility Station, Refiner, Research Station, Outpost)의 지금 단계를 고르면 최고 단계까지 남은 재료를 합산합니다.</p>${liveFoot}`,
  needed: () => `<h2>퀘스트 필요 아이템</h2><p>끝낸 퀘스트를 체크하면 남은 퀘스트에 제출할 아이템을 합산합니다. 체크 상태는 브라우저에 저장됩니다.</p>${liveFoot}`,
  updates: () => `<h2>업데이트 기록</h2><ul>${[...AR.UPDATES].reverse().map((u) => `<li>${u.date} ${esc(u.name)}: ${esc(u.text)}</li>`).join('')}</ul>${arcFoot(AR.UPDATES.flatMap((u) => u.src))}`,
};
for (const pg of AR.ARC_PAGES) {
  const url = pg.id ? `/games/arc-raiders/${pg.id}` : '/games/arc-raiders';
  add({
    url,
    lastmod: AR.CHECKED,
    title: `${pg.title} | TerminalNexus`,
    desc: pg.desc,
    type: 'article',
    body: `<article><p>${esc(ko.arc.disclaimer)}</p><h1>${esc(pg.title)}</h1><p>${esc(pg.desc)}</p><p>정리 에고수 · 정보 확인일 ${AR.CHECKED}</p>
${links(AR.ARC_PAGES.filter((x) => x !== pg).map((x) => [x.id ? `/games/arc-raiders/${x.id}` : '/games/arc-raiders', x.title]))}
${arcBody[pg.id]()}</article>`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'Article', headline: pg.title, description: pg.desc, dateModified: AR.CHECKED, inLanguage: 'ko', url: SITE + url, about: { '@type': 'VideoGame', name: 'ARC Raiders' }, author: { '@type': 'Person', name: '에고수', url: `${SITE}/about` }, publisher: { '@type': 'Organization', name: 'TerminalNexus', logo: { '@type': 'ImageObject', url: `${SITE}/favicon-192.png` } } },
      crumbs([['ARC Raiders 정보', '/games/arc-raiders'], ...(pg.id ? [[pg.short, url]] : [])]),
    ],
  });
}

const arcArticle = (url, title, desc, crumb, body) => add({
  url,
  lastmod: DB.DB_CHECKED,
  title: `${title} | TerminalNexus`,
  desc,
  type: 'article',
  body: `<article><p>${esc(ko.arc.disclaimer)}</p><p>${link(crumb[1], crumb[0])}</p><h1>${esc(title)}</h1><p>${esc(desc)}</p>${body}</article>`,
  jsonLd: [crumbs([['ARC Raiders 정보', '/games/arc-raiders'], crumb, [title, url]])],
});
const usesHtml = (name) => {
  const u = DB.itemUses(name);
  const sec = (h, list) => (list.length ? `<h3>${h}</h3><ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  return sec('떨어뜨리는 ARC', u.droppedBy.map((a) => link(`/games/arc-raiders/arc/${a.slug}`, a.name)))
    + sec('워크숍 업그레이드 재료', u.upgrades.map((x) => `${esc(x.station.name)} ${x.level}단계 ×${x.qty}`))
    + sec('퀘스트 제출 물품', u.turnIns.map((x) => `${link(`/games/arc-raiders/quests#${x.slug}`, x.name)} (${esc(x.giver)})`))
    + sec('퀘스트 보상', u.rewards.map((x) => `${link(`/games/arc-raiders/quests#${x.slug}`, x.name)} (${esc(x.giver)})`))
    + sec('재활용하면 이 재료가 나오는 것', u.recycledFrom.map((x) => link(`/games/arc-raiders/items/${x.slug}`, x.name)));
};
for (const i of DB.ITEMS) {
  const m = DB.itemMeta(i);
  arcArticle(`/games/arc-raiders/items/${i.slug}`, m.title, m.desc, ['재료 목록', '/games/arc-raiders/items'],
    `<ul><li>분류: ${esc(DB.ITEM_CATS[i.cat])}</li><li>희귀도: ${esc(DB.RARITY_KO[i.rarity])} (${i.rarity})</li><li>판매가: ${i.sell} 코인</li><li>묶음: ${i.stack}</li><li>재활용하면: ${esc(recycleText(i))}</li>${i.craft ? `<li>참고: ${esc(i.craft)}</li>` : ''}${i.note ? `<li>출처 차이: ${esc(i.note)}</li>` : ''}</ul>
<h2>얻는 곳과 쓰이는 곳</h2>${usesHtml(i.name)}${dbFoot(i.src, i.name)}`);
}
for (const a of DB.ARC_LIST) {
  const m = DB.arcMeta(a);
  const d = a.detail;
  arcArticle(`/games/arc-raiders/arc/${a.slug}`, m.title, m.desc, ['ARC(적) 목록', '/games/arc-raiders/arc'],
    `<ul><li>형태: ${esc(a.type)}</li><li>위협도: ${esc(a.threat)}</li><li>장갑: ${esc(a.armor)}</li><li>등장: ${esc(a.since)}</li>${a.text ? `<li>설명: ${esc(a.text)}</li>` : ''}${d ? `<li>약점: ${esc(d.weak)}</li><li>행동: ${esc(d.act)}</li><li>드롭: ${esc(d.drops.join(', '))}${d.note ? ` (${esc(d.note)})` : ''}</li>` : ''}</ul>
${d ? '' : `<p>${esc(ko.arc.arc_unverified)}</p>`}${d ? dbFoot(['page', 'dxEnemy', 'wArc'], a.name) : `<p>정보 확인일 ${AR.CHECKED} · 출처: ${link(AR.SOURCES.dxArc.url, AR.SOURCES.dxArc.name)}</p>`}`);
}

for (const item of ALL_NAV.filter((n) => !n.login && !pages.some((p) => p.url === n.path))) {
  const nav = ko.nav[item.key];
  const more = PAGE_DETAILS[item.path];
  add({ url: item.path, title: `${nav.name} | TerminalNexus`, desc: more?.desc || nav.desc, body: `<h1>${esc(nav.name)}</h1><p>${esc(nav.desc)}</p>${more?.body || ''}` });
}

const NO_ADS_RE = /^\/(play|games|forge|lotto)(\/|$)/;
const render = ({ url, title, desc: rawDesc, body, jsonLd = [], type }) => {
  // 설명이 너무 짧으면 검색 결과에 쓸 내용이 없다. 고정 화면은 보강 문구로, 도구는 공통 문장을 붙인다
  const desc = DESC_OVERRIDES[url] || (url.startsWith('/tools/') && rawDesc.length < 60 ? rawDesc + TOOL_DESC_SUFFIX : rawDesc);
  if (desc.length < 40) throw new Error(`prerender: ${url} 설명이 너무 짧음(${desc.length}자). scripts/pageDetails.mjs에 보강`);
  const full = SITE + (url === '/' ? '/' : url);
  const meta = (attr, name, value) => [new RegExp(`(<meta\\s+${attr}="${name}"\\s+content=")[^"]*(")`), `$1${esc(value).replace(/\$/g, '$$$$')}$2`];
  let html = template;
  for (const [from, to] of [
    [/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`],
    meta('name', 'description', desc),
    [/<link rel="canonical" href="[^"]*"/, `<link rel="canonical" href="${full}"`],
    meta('property', 'og:url', full),
    meta('property', 'og:title', title),
    meta('property', 'og:description', desc),
    meta('name', 'twitter:title', title),
    meta('name', 'twitter:description', desc),
    ...(type ? [meta('property', 'og:type', type)] : []),
  ]) {
    if (!from.test(html)) throw new Error(`prerender: 템플릿에서 찾지 못함 ${from}`);
    html = html.replace(from, to);
  }
  const ld = jsonLd.map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>`).join('');
  const robots = isHiddenPath(url) ? '<meta name="robots" content="noindex, follow">' : '';
  // 게임 화면에는 광고를 넣지 않는다 — 애드센스 스크립트(자동 광고 포함)를 게임 HTML 에서 뺀다. 홈·글·도구에는 그대로 (심사용)
  if (NO_ADS_RE.test(url)) {
    const before = html;
    html = html.replace(/\s*<!-- ─── 구글 애드센스[^\n]*\n\s*<script async src="https:\/\/pagead2[^>]*>\s*<\/script>/, '');
    if (html === before) throw new Error('prerender: 애드센스 스크립트를 찾지 못함 (index.html 형식이 바뀌었으면 NO_ADS 정규식도 고칠 것)');
  }
  return html.replace('</head>', `${robots}${ld}</head>`).replace('<div id="root"></div>', `<div id="root"><main class="pr-page">${body}${siteLinks}</main></div>`);
};

for (const page of pages) {
  // /tools/json → tools/json.html: 폴더로 만들면 nginx가 끝에 /를 붙여 리다이렉트한다
  const file = path.join(DIST, page.file || `${page.url.slice(1)}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, render(page));
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.filter((p) => !isHiddenPath(p.url)).map((p) => `  <url>\n    <loc>${SITE}${p.url}</loc>${p.lastmod ? `\n    <lastmod>${p.lastmod}</lastmod>` : ''}\n  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);
const xml = (s) => esc(s).replace(/'/g, '&apos;');
// RSS: 학습 글과 실무 절차서를 날짜순으로 (네이버 서치어드바이저 RSS 제출용)
const pbHtml = (x) => `<p>${esc(x.desc)}</p><h2>${esc(ko.playbook.steps)}</h2><ol>${x.steps.map((st) => `<li><b>${esc(st.title)}</b> ${esc(st.why)}<pre><code>${esc(st.code)}</code></pre></li>`).join('')}</ol>`;
const feed = [
  ...ARTICLES.map((a) => ({ date: a.date, title: a.title, path: `/learn/${a.slug}`, desc: a.desc, html: a.body.map(blockHtml).join('') })),
  ...PLAYBOOKS.map((x) => ({ date: x.date, title: `${x.title} (${ko.playbook.title})`, path: `/playbook/${x.slug}`, desc: x.desc, html: pbHtml(x) })),
];
const rssItems = feed.sort((a, b) => b.date.localeCompare(a.date)).map((a) => `    <item>
      <title>${xml(a.title)}</title>
      <link>${SITE}${a.path}</link>
      <guid isPermaLink="true">${SITE}${a.path}</guid>
      <description>${xml(a.desc)}</description>
      <content:encoded><![CDATA[${a.html.replace(/]]>/g, ']]]]><![CDATA[>')}]]></content:encoded>
      <pubDate>${new Date(`${a.date}T09:00:00+09:00`).toUTCString()}</pubDate>
    </item>`).join('\n');
fs.writeFileSync(path.join(DIST, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>TerminalNexus - ${xml(ko.learn.title)}·${xml(ko.playbook.title)}</title>
    <link>${SITE}/learn</link>
    <description>${xml(ko.learn.meta_desc)}</description>
    <language>ko</language>
${rssItems}
  </channel>
</rss>
`);
console.log(`prerender: 페이지 ${pages.length}개와 sitemap.xml 생성`);
