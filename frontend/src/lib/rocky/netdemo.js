// 체험 셸의 "다른 PC 에서 접속이 안 돼요" 연습 상황: net-demo start|stop
// - webapp 서비스(8080)가 설정(/etc/webapp/app.conf)대로 127.0.0.1 에만 붙어 있고, 방화벽에 8080 이 없다.
// - ssh client01 '명령' 으로 다른 PC(client01, 192.0.2.60)에서 curl·nc·ping 을 해 볼 수 있다.
//   방화벽이 막으면 No route to host, 듣는 곳이 없으면 Connection refused, 둘 다 통과하면 응답.
// - ss 는 webapp 의 실제 바인드 주소를 보여 주고, 서버 안에서 curl 192.0.2.50:8080 도 바인드 주소를 따른다.
// shell.js 맨 아래에서 다른 install 뒤에 installNetDemo(ctx) 로 붙인다 (ss·curl·systemctl 을 감싼다).

const HOST_IP = '192.0.2.50';
const CLIENT_IP = '192.0.2.60';
const CONF = '# webapp 설정\nlisten.address=127.0.0.1\nlisten.port=8080\nlog.dir=/var/log/webapp';
const SVC_PORTS = { ssh: [22], http: [80], https: [443], mysql: [3306], ftp: [21], dns: [53], ntp: [123], cockpit: [9090], samba: [139, 445], nfs: [2049] };

export function installNetDemo({ S, C, R, E, isRoot, getNode, mkdirp, log, now }) {
  const file = (content, owner = 'root') => ({ type: 'file', content, mode: '644', owner, mtime: now() });
  const confText = () => getNode(['etc', 'webapp', 'app.conf'])?.content || '';
  const readConf = () => {
    const get = (k) => confText().match(new RegExp(`^\\s*${k.replace('.', '\\.')}\\s*=\\s*(\\S+)`, 'm'))?.[1];
    return { addr: get('listen.address') || '0.0.0.0', port: +(get('listen.port') || 8080) };
  };
  const live = () => S.netDemo?.live; // 마지막으로 시작할 때 읽은 값

  // 방화벽이 이 포트를 지금(runtime) 허용하는지
  const fwAllows = (port) => {
    if (!S.services.firewalld?.active) return true;
    if (S.fw.ports.some((p) => { const [r, proto] = p.split('/'); if (proto !== 'tcp') return false; const [a, b] = r.split('-').map(Number); return b ? port >= a && port <= b : port === a; })) return true;
    return S.fw.services.some((s) => (SVC_PORTS[s] || []).includes(port));
  };
  // 이 주소·포트로 들어오는 연결을 받는 서비스가 있는지 (외부에서 오면 127.0.0.1 바인드는 못 받음)
  const listener = (port, fromOutside) => {
    if (S.netDemo && S.services.webapp?.active && live()?.port === port) {
      return !fromOutside || live().addr !== '127.0.0.1' ? 'webapp' : null;
    }
    const svc = Object.entries(S.services).find(([n, s]) => s.active && (s.port === port || (n === 'sshd' && port === 22)));
    return svc ? svc[0] : null;
  };

  const start = (pid) => {
    const c = readConf();
    S.netDemo.live = c;
    log(`webapp[${pid}]`, `Listening on ${c.addr}:${c.port}`);
  };

  // ---------- 연습 상황 ----------
  C['net-demo'] = (a) => {
    if (!isRoot()) return E('net-demo: root 로 실행하세요 (sudo -i)');
    if (a[0] === 'stop') {
      delete S.services.webapp; S.netDemo = null;
      const etc = getNode(['etc']); if (etc?.children.webapp) delete etc.children.webapp;
      return R([{ t: '연습 상황을 끝냈어요. (방화벽에 연 포트는 그대로라 firewall-cmd 로 정리하세요)', c: 'dim' }]);
    }
    if (a[0] !== 'start') return E('사용법: net-demo start | stop');
    mkdirp(['etc', 'webapp']).children['app.conf'] = file(CONF);
    mkdirp(['opt', 'webapp', 'bin']).children.webapp = { ...file('#!/bin/bash\n# 연습용 웹 앱'), mode: '755' };
    mkdirp(['var', 'log', 'webapp']);
    S.services.webapp = { active: true, enabled: true, pkg: 'bash', desc: 'Order Web App', pid: 4242, port: 8080, user: 'webapp', exec: '/opt/webapp/bin/webapp --config /etc/webapp/app.conf' };
    S.netDemo = { live: null };
    ['8080/tcp'].forEach((p) => { S.fw.ports = S.fw.ports.filter((x) => x !== p); S.fw.pPorts = S.fw.pPorts.filter((x) => x !== p); });
    start(4242);
    return R([
      { t: `연습 상황: 고객이 "다른 PC 에서 http://${HOST_IP}:8080 이 안 열려요" 라고 합니다.`, c: 'dim' },
      { t: `다른 PC(client01)에서 확인할 때는 ssh client01 '명령' 을 쓰세요. 예: ssh client01 'curl -m 3 http://${HOST_IP}:8080'`, c: 'dim' },
      { t: '(끝내려면 net-demo stop)', c: 'dim' },
    ]);
  };

  // ---------- systemctl: webapp 을 켤 때 설정을 다시 읽음 ----------
  const origSystemctl = C.systemctl;
  C.systemctl = (a) => {
    const r = origSystemctl(a);
    const sub = a.find((x) => !x.startsWith('-'));
    if (S.netDemo && r.code === 0 && a.some((x) => /^webapp(\.service)?$/.test(x)) && ['start', 'restart', 'reload-or-restart', 'try-restart'].includes(sub) && S.services.webapp?.active) {
      S.services.webapp.pid += 7;
      start(S.services.webapp.pid);
    }
    return r;
  };

  // ---------- ss: webapp 의 실제 바인드 주소 ----------
  const origSs = C.ss;
  C.ss = (a, stdin) => {
    const r = origSs(a, stdin);
    if (!S.netDemo || !live()) return r;
    const addr = `${live().addr}:${live().port}`;
    return { ...r, out: r.out.map((l) => (typeof l === 'string' && /webapp/.test(l) ? l.replace(/\*:8080(\s*)/, (m, sp) => addr + ' '.repeat(Math.max(1, sp.length + 6 - addr.length + 1))) : l)) };
  };

  // ---------- 서버 안의 curl: 192.0.2.50:8080 은 바인드 주소를 따른다 ----------
  const origCurl = C.curl;
  const BODY = ['{"status":"UP","app":"order-web","version":"1.4.2"}'];
  C.curl = (a, stdin) => {
    const url = a.filter((x) => !x.startsWith('-') && !/^\d+$/.test(x)).pop() || '';
    const m = url.match(/^(?:https?:\/\/)?(localhost|127\.0\.0\.1|192\.0\.2\.50)(?::(\d+))?/);
    if (!S.netDemo || !m || +(m[2] || 80) !== live()?.port || !S.services.webapp) return origCurl(a, stdin);
    const port = live().port;
    if (!S.services.webapp.active) return E(`curl: (7) Failed to connect to ${m[1]} port ${port} after 0 ms: Couldn't connect to server`, 7);
    if (m[1] === HOST_IP && live().addr === '127.0.0.1') return E(`curl: (7) Failed to connect to ${HOST_IP} port ${port} after 0 ms: Couldn't connect to server`, 7);
    return R(BODY);
  };

  // ---------- ip a·hostname -I: 연습 중에는 서비스 주소 192.0.2.50 이 보조 주소로 보인다 ----------
  const origIp = C.ip;
  C.ip = (a, stdin) => {
    const r = origIp(a, stdin);
    if (!S.netDemo || r.code) return r;
    const out = []; let pending = false;
    r.out.forEach((l) => {
      const txt = Array.isArray(l) ? l.map((x) => x.t).join('') : l;
      if (typeof txt !== 'string') { out.push(l); return; }
      if (/^ens18\s+UP\s+\S+/.test(txt) && !txt.includes(HOST_IP)) { out.push(txt.replace(/(\d+\.\d+\.\d+\.\d+\/\d+)/, `$1 ${HOST_IP}/24`)); return; }
      out.push(l);
      if (/^\s+inet \d+\.\d+\.\d+\.\d+\/\d+ .*ens18/.test(txt)) pending = true;
      else if (pending && /valid_lft/.test(txt)) { out.push(`    inet ${HOST_IP}/24 brd 192.0.2.255 scope global secondary ens18`, '       valid_lft forever preferred_lft forever'); pending = false; }
    });
    return { ...r, out };
  };
  const origHostname = C.hostname;
  C.hostname = (a, stdin) => {
    const r = origHostname(a, stdin);
    if (S.netDemo && a[0] === '-I' && !r.code) return R([`${String(r.out[0]).trim()} ${HOST_IP} `]);
    return r;
  };

  // ---------- ssh client01 '명령': 다른 PC 에서 시험 ----------
  const remote = (line) => {
    const words = line.trim().split(/\s+/);
    const cmd = words[0];
    const host = words.filter((w) => !w.startsWith('-') && !/^\d+$/.test(w)).slice(1).pop() || '';
    const hm = host.match(/^(?:https?:\/\/)?([\d.a-z]+)(?::(\d+))?/i);
    const target = hm?.[1];
    const ours = target === HOST_IP || target === 'web01';
    if (cmd === 'ping') {
      if (!ours) return E(`ping: ${target || ''}: Name or service not known`, 2);
      const n = Math.min(+(words[words.indexOf('-c') + 1]) || 3, 5);
      const rows = []; for (let i = 1; i <= n; i++) rows.push(`64 bytes from ${HOST_IP}: icmp_seq=${i} ttl=64 time=0.${3 + i} ms`);
      return R([`PING ${HOST_IP} (${HOST_IP}) 56(84) bytes of data.`, ...rows, '', `--- ${HOST_IP} ping statistics ---`, `${n} packets transmitted, ${n} received, 0% packet loss`]);
    }
    let port;
    if (cmd === 'curl') port = +(hm?.[2] || (/^https/.test(host) ? 443 : 80));
    else if (cmd === 'nc' || cmd === 'ncat') port = +words[words.length - 1];
    else return E(`client01 에서는 연습용으로 curl·nc·ping 만 됩니다.`);
    if (!ours) return E(cmd === 'curl' ? `curl: (6) Could not resolve host: ${target}` : `Ncat: Could not resolve hostname "${target}".`, cmd === 'curl' ? 6 : 1);
    if (!fwAllows(port)) {
      return E(cmd === 'curl' ? `curl: (7) Failed to connect to ${HOST_IP} port ${port} after 2 ms: No route to host` : ['Ncat: Version 7.92 ( https://nmap.org/ncat )', 'Ncat: No route to host.'], cmd === 'curl' ? 7 : 1);
    }
    const who = listener(port, true);
    if (!who) return E(cmd === 'curl' ? `curl: (7) Failed to connect to ${HOST_IP} port ${port} after 1 ms: Connection refused` : ['Ncat: Version 7.92 ( https://nmap.org/ncat )', 'Ncat: Connection refused.'], cmd === 'curl' ? 7 : 1);
    if (cmd !== 'curl') return R(['Ncat: Version 7.92 ( https://nmap.org/ncat )', `Ncat: Connected to ${HOST_IP}:${port}.`, 'Ncat: 0 bytes sent, 0 bytes received in 0.01 seconds.']);
    if (who === 'webapp') return R(words.includes('-I') ? ['HTTP/1.1 200 OK', 'Content-Type: application/json'] : BODY);
    if (who === 'sshd') return E('curl: (1) Received HTTP/0.9 when not allowed', 1);
    return R(['<!doctype html>', '<html><head><title>Test Page</title></head><body>...</body></html>']);
  };
  const origSsh = C.ssh;
  C.ssh = (a, stdin) => {
    const args = a.filter((x) => !/^-/.test(x));
    const host = (args[0] || '').replace(/^\w+@/, '');
    if (host !== 'client01' && host !== CLIENT_IP) return origSsh ? origSsh(a, stdin) : E(`ssh: Could not resolve hostname ${host || ''}: Name or service not known`, 255);
    if (!S.netDemo) return E(`ssh: Could not resolve hostname ${host}: Name or service not known`, 255);
    const line = args.slice(1).join(' ').replace(/^['"]|['"]$/g, '');
    if (!line) return E("연습용 client01 에는 접속해 머물 수 없어요. ssh client01 'curl -m 3 http://192.0.2.50:8080' 처럼 명령을 함께 주세요.");
    return remote(line);
  };
}
