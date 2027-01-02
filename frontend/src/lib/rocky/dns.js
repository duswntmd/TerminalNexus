// 체험 셸의 이름 풀이(DNS): getent hosts, host, nslookup, dig 와 폐쇄망 연습 상황 dns-demo start|stop
// - getent·ping·curl 은 /etc/hosts 를 먼저 보고 DNS 로 간다. host·nslookup·dig 는 /etc/hosts 를 보지 않고 DNS 서버에 바로 묻는다.
// - 이름 서버는 /etc/resolv.conf 의 nameserver 순서대로. NetworkManager 가 연결을 올릴 때(nmcli con up,
//   systemctl restart NetworkManager) 연결 설정의 ipv4.dns 로 resolv.conf 를 다시 쓴다. 직접 고친 resolv.conf 는 이때 되돌아간다.
// - dns-demo: 외부 인터넷이 막힌 폐쇄망. 내부 DNS 192.0.2.53 만 닿고, corp.example 영역의 이름을 안다.
// 주소는 문서용(192.0.2.x, 203.0.113.x)만 쓴다.

export const INTERNAL_DNS = '192.0.2.53';
const ZONE = 'corp.example';
const RECORDS = { 'repo.corp.example': '192.0.2.20', 'ntp.corp.example': '192.0.2.10', 'db01.corp.example': '192.0.2.31', 'ldap.corp.example': '192.0.2.40', 'dns.corp.example': INTERNAL_DNS };
const PUBLIC = { 'google.com': '142.250.206.238', 'naver.com': '223.130.200.219', 'tnhub.kr': '211.36.148.7', 'rockylinux.org': '203.0.113.80', 'mirrors.rockylinux.org': '203.0.113.81' };
const isIp = (x) => /^\d+\.\d+\.\d+\.\d+$/.test(x);

export function installDns({ S, C, R, E, getNode, isRoot, log }) {
  const file = () => getNode(['etc', 'resolv.conf']);
  const conf = () => {
    const t = file()?.content || '';
    const ns = [...t.matchAll(/^\s*nameserver\s+(\S+)/gm)].map((m) => m[1]).slice(0, 3);
    const search = (t.match(/^\s*search\s+(.+)$/m)?.[1] || '').split(/\s+/).filter(Boolean);
    return { ns, search };
  };
  const demo = () => !!S.dnsDemo;
  // 이 서버에서 그 DNS 서버에 닿는지
  const reach = (srv) => (demo() ? srv === INTERNAL_DNS : srv !== INTERNAL_DNS && !srv.startsWith('192.0.2.') && !srv.startsWith('10.'));
  // 닿은 서버가 주는 답: ip | 'NXDOMAIN'
  const answer = (srv, name) => {
    const n = name.toLowerCase().replace(/\.$/, '');
    if (srv === INTERNAL_DNS) return RECORDS[n] || 'NXDOMAIN';
    if (n.endsWith(`.${ZONE}`) || n === ZONE) return 'NXDOMAIN';
    if (PUBLIC[n]) return PUBLIC[n];
    if (!n.includes('.') || /\.(local|lan|internal|corp)$/.test(n)) return 'NXDOMAIN';
    return `203.0.113.${(n.length * 17) % 250}`;
  };
  const names = (name, search) => (name.includes('.') ? [name] : [...search.map((d) => `${name}.${d}`), name]);
  /** DNS 에 묻기: { ip, name, server } | { error: 'NXDOMAIN'|'TIMEOUT', server } */
  const query = (name, server) => {
    const c = conf(); const servers = server ? [server] : c.ns;
    if (!servers.length) return { error: 'TIMEOUT', server: '127.0.0.1' };
    const live = servers.find(reach);
    if (!live) return { error: 'TIMEOUT', server: servers[0], tried: servers };
    for (const n of names(name, server ? [] : c.search)) { const a = answer(live, n); if (a !== 'NXDOMAIN') return { ip: a, name: n, server: live, skipped: servers.indexOf(live) }; }
    return { error: 'NXDOMAIN', server: live, name };
  };
  const hostsFile = (name) => {
    const t = getNode(['etc', 'hosts'])?.content || '';
    for (const l of t.split('\n')) { const p = l.replace(/#.*/, '').trim().split(/\s+/); if (p.length > 1 && p.slice(1).some((h) => h.toLowerCase() === name.toLowerCase())) return { ip: p[0], name: p[1], hosts: true }; }
    return null;
  };
  /** 프로그램이 이름을 풀 때 (getent·ping·curl): hosts → DNS */
  const lookup = (name) => {
    if (isIp(name)) return { ip: name, name };
    if (name === 'localhost' || name === S.hostname) return { ip: name === 'localhost' ? '127.0.0.1' : '192.168.10.50', name };
    return hostsFile(name) || query(name);
  };

  // ---------- 명령 ----------
  C.getent = (a) => {
    if (a[0] !== 'hosts' && a[0] !== 'ahosts') return E(a[0] ? `getent: 체험판은 getent hosts 만 있어요` : 'Usage: getent [OPTION...] database [key ...]', 1);
    if (!a[1]) return R((getNode(['etc', 'hosts'])?.content || '').split('\n').filter((l) => l.trim() && !l.startsWith('#')));
    const out = []; let miss = 0;
    a.slice(1).forEach((n) => { const r = lookup(n); if (r.ip) out.push(`${r.ip.padEnd(15)} ${r.name}`); else miss++; });
    return { out, err: [], code: miss ? 2 : 0 };
  };
  const parseArgs = (a) => { const at = a.find((x) => x.startsWith('@')); const rest = a.filter((x) => !x.startsWith('@') && !x.startsWith('+') && !x.startsWith('-')); return { server: at ? at.slice(1) : null, rest }; };
  C.host = (a) => {
    const { rest } = parseArgs(a); const name = rest[0]; const server = rest[1] || null;
    if (!name) return E('Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]', 1);
    const r = query(name, server);
    const head = server ? ['Using domain server:', `Name: ${server}`, `Address: ${server}#53`, 'Aliases: ', ''] : [];
    if (r.error === 'TIMEOUT') return E([';; communications error to ' + r.server + '#53: timed out', ';; no servers could be reached'], 1);
    if (r.error) return { out: head, err: [`Host ${name} not found: 3(NXDOMAIN)`], code: 1 };
    return R([...head, `${r.name} has address ${r.ip}`]);
  };
  C.nslookup = (a) => {
    const { rest } = parseArgs(a); const name = rest[0]; const server = rest[1] || null;
    if (!name) return E('체험판 nslookup 은 nslookup 이름 [서버] 형태만 돼요', 1);
    const r = query(name, server);
    if (r.error === 'TIMEOUT') return E([';; communications error to ' + r.server + '#53: timed out', ';; communications error to ' + r.server + '#53: timed out', ';; no servers could be reached', ''], 1);
    const head = [`Server:\t\t${r.server}`, `Address:\t${r.server}#53`, ''];
    if (r.error) return { out: head, err: [`** server can't find ${name}: NXDOMAIN`, ''], code: 1 };
    return R([...head, ...(r.server === INTERNAL_DNS ? [] : ['Non-authoritative answer:']), `Name:\t${r.name}`, `Address: ${r.ip}`, '']);
  };
  C.dig = (a) => {
    const { server, rest } = parseArgs(a); const name = rest[0];
    if (!name) return R(['; <<>> DiG 9.16.23-RH <<>>', ';; global options: +cmd', ';; Got answer:', '(이름을 주세요. 예: dig repo.corp.example)']);
    const short = a.includes('+short');
    const r = query(name, server);
    if (r.error === 'TIMEOUT') return E([`;; communications error to ${r.server}#53: timed out`, `;; communications error to ${r.server}#53: timed out`, `;; communications error to ${r.server}#53: timed out`, '', `; <<>> DiG 9.16.23-RH <<>> ${a.join(' ')}`, ';; global options: +cmd', ';; no servers could be reached'], 9);
    const fq = `${(r.name || name).replace(/\.$/, '')}.`;
    if (short) return R(r.ip ? [r.ip] : []);
    const status = r.error ? 'NXDOMAIN' : 'NOERROR';
    return R([
      '', `; <<>> DiG 9.16.23-RH <<>> ${a.join(' ')}`, ';; global options: +cmd', ';; Got answer:',
      `;; ->>HEADER<<- opcode: QUERY, status: ${status}, id: ${4000 + name.length * 37}`,
      `;; flags: qr rd ra; QUERY: 1, ANSWER: ${r.ip ? 1 : 0}, AUTHORITY: 0, ADDITIONAL: 1`, '',
      ';; QUESTION SECTION:', `;${fq}\t\t\tIN\tA`, '',
      ...(r.ip ? [';; ANSWER SECTION:', `${fq}\t\t300\tIN\tA\t${r.ip}`, ''] : []),
      `;; Query time: ${r.server === INTERNAL_DNS ? 1 : 12} msec`, `;; SERVER: ${r.server}#53(${r.server})`, `;; WHEN: ${new Date().toUTCString()}`, ';; MSG SIZE  rcvd: 62', '',
    ]);
  };

  // ---------- ping·curl 이 이름을 풀게 ----------
  const nameFail = (r, host) => (r.error === 'TIMEOUT' ? `${host}: Temporary failure in name resolution` : `${host}: Name or service not known`);
  const origPing = C.ping;
  C.ping = (a, ...rest) => {
    const host = a.filter((x) => !x.startsWith('-') && !/^\d+$/.test(x)).pop();
    if (!host || isIp(host) || host === 'localhost' || host === 'client01') return origPing(a, ...rest);
    const r = lookup(host);
    if (!r.ip) return E(`ping: ${nameFail(r, host)}`, 2);
    if (!demo() || !r.ip.startsWith('192.0.2.')) {
      if (demo()) return E([`PING ${host} (${r.ip}) 56(84) bytes of data.`, '', `--- ${host} ping statistics ---`, '4 packets transmitted, 0 received, 100% packet loss, time 3062ms'], 1);
      return origPing(a, ...rest);
    }
    const res = origPing(a.map((x) => (x === host ? r.ip : x)), ...rest);
    res.out = res.out.map((l) => (typeof l === 'string' ? l.replace(`PING ${r.ip} (${r.ip})`, `PING ${r.name} (${r.ip})`).replace(`from ${r.ip}:`, `from ${r.name} (${r.ip}):`).replace(`--- ${r.ip} ping`, `--- ${r.name} ping`).replace(/ttl=117/, 'ttl=64') : l));
    return res;
  };
  const origCurl = C.curl;
  C.curl = (a, ...rest) => {
    const url = a.filter((x) => !x.startsWith('-') && !/^\d+$/.test(x)).pop() || '';
    const host = url.replace(/^https?:\/\//, '').split(/[/:]/)[0];
    if (!host || host === 'localhost' || !demo() || (isIp(host) && host !== RECORDS['repo.corp.example'])) return origCurl(a, ...rest);
    const r = lookup(host);
    if (!r.ip) return E(`curl: (6) Could not resolve host: ${host}`, 6);
    if (r.ip === RECORDS['repo.corp.example']) {
      const head = a.includes('-I') || a.includes('--head');
      return R(head ? ['HTTP/1.1 200 OK', 'Server: nginx', 'Content-Type: text/html'] : ['<html><head><title>Index of /rocky9/</title></head>', '<body><h1>Index of /rocky9/</h1><a href="BaseOS/">BaseOS/</a> <a href="AppStream/">AppStream/</a></body></html>']);
    }
    if (!r.ip.startsWith('192.0.2.')) return E(`curl: (28) Failed to connect to ${host} port 80 after 3001 ms: Connection timed out`, 28);
    return E(`curl: (7) Failed to connect to ${host} port 80 after 1 ms: Couldn't connect to server`, 7);
  };

  // ---------- NetworkManager 가 resolv.conf 를 다시 씀 ----------
  const regen = () => {
    const act = (S.net?.cons || []).filter((c) => c.active && !c.controller);
    const ns = [...new Set(act.flatMap((c) => (c.dns || '').split(',').filter(Boolean)))];
    const search = [...new Set(act.flatMap((c) => (c.search || '').split(',').filter(Boolean)))];
    const n = file(); if (!n) return;
    n.content = ['# Generated by NetworkManager', ...(search.length ? [`search ${search.join(' ')}`] : []), ...ns.map((x) => `nameserver ${x}`)].join('\n');
  };
  const origNm = C.nmcli;
  C.nmcli = (a, ...rest) => {
    const r = origNm(a, ...rest);
    const args = a.filter((x, i) => !(x.startsWith('-') && i === 0));
    if (r.code === 0 && isRoot() && ((/^c(on(nection)?)?$/.test(args[0]) && ['up', 'reload'].includes(args[1])) || (/^d(ev(ice)?)?$/.test(args[0]) && ['connect', 'reapply'].includes(args[1])))) regen();
    return r;
  };
  const origSys = C.systemctl;
  C.systemctl = (a, ...rest) => {
    const r = origSys(a, ...rest);
    const sub = a.find((x) => !x.startsWith('-'));
    if (r.code === 0 && ['restart', 'reload'].includes(sub) && a.some((x) => /^NetworkManager(\.service)?$/.test(x))) regen();
    return r;
  };

  // ---------- 연습 상황 ----------
  const primary = () => (S.net?.cons || []).find((c) => c.active && !c.controller && c.type === 'ethernet');
  C['dns-demo'] = (a) => {
    if (!isRoot()) return E('dns-demo: root 로 실행하세요 (sudo -i)');
    if (a[0] === 'stop') {
      if (!S.dnsDemo) return R([{ t: '켜져 있는 DNS 연습 상황이 없어요.', c: 'dim' }]);
      const c = primary(); if (c) { c.dns = S.dnsDemo.dns; c.search = S.dnsDemo.search; }
      const h = getNode(['etc', 'hosts']); if (h && S.dnsDemo.hosts != null) h.content = S.dnsDemo.hosts;
      S.dnsDemo = null; regen();
      return R([{ t: '연습 상황을 끝냈어요. DNS 설정을 처음대로 되돌렸어요.', c: 'dim' }]);
    }
    if (a[0] !== 'start') return E('사용법: dns-demo start | stop');
    const c = primary(); if (!c) return E('dns-demo: 활성 이더넷 연결이 없어요. nmcli con up ens18 을 먼저 하세요');
    if (!S.dnsDemo) S.dnsDemo = { dns: c.dns, search: c.search || '', hosts: getNode(['etc', 'hosts'])?.content ?? null };
    c.dns = '8.8.8.8,1.1.1.1'; c.search = '';
    regen();
    log('NetworkManager[812]', '<info>  [dns-mgr] ignoring DNS from DHCP: using static 8.8.8.8 1.1.1.1');
    return R([
      { t: '연습 상황: 폐쇄망에 새로 설치한 서버입니다. 외부 인터넷은 막혀 있고, 사내 DNS 는 192.0.2.53 (영역 corp.example) 입니다.', c: 'dim' },
      { t: '설치할 때 DNS 를 8.8.8.8 로 넣어 두어 내부 이름(repo.corp.example 등)이 안 풀립니다.', c: 'dim' },
      { t: '(끝내려면 dns-demo stop)', c: 'dim' },
    ]);
  };

  return { lookup, query };
}
