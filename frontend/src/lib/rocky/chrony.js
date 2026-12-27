// 체험 셸의 시간 동기화: chronyd 가 /etc/chrony.conf 를 읽어 소스를 고르고, chronyc sources·tracking·makestep·activity,
// chronyd -Q(설정 바꾸기 전에 서버 시험), timedatectl set-timezone·set-ntp, 그리고 폐쇄망 연습 상황 ntp-demo.
// ntp-demo start: 외부 인터넷·DNS 가 안 되는 폐쇄망, 시계가 277초 늦음. 내부 NTP 서버 192.0.2.10 만 닿는다.
// 시계 차이(S.clockSkew, 초)는 shell.js 의 now()·kst() 가 읽어 date·로그 시각에 그대로 반영된다.
// shell.js 맨 아래에서 installChrony(ctx) 로 붙인다 (systemctl·timedatectl 을 감싼다).

const INTERNAL = ['192.0.2.10', 'ntp01.example.com'];
const DIRECTIVES = ['server', 'pool', 'peer', 'sourcedir', 'driftfile', 'makestep', 'rtcsync', 'keyfile', 'leapsectz', 'logdir', 'allow', 'deny', 'local',
  'minsources', 'hwtimestamp', 'ntsdumpdir', 'log', 'cmdallow', 'bindaddress', 'initstepslew', 'maxdistance', 'stratumweight', 'rtcfile', 'dumpdir', 'authselectmode'];
const DEFAULT_CONF = 'pool 2.rocky.pool.ntp.org iburst\nsourcedir /run/chrony-dhcp\ndriftfile /var/lib/chrony/drift\nmakestep 1.0 3\nrtcsync\nkeyfile /etc/chrony.keys\nleapsectz right/UTC\nlogdir /var/log/chrony';
const ZONES = ['Africa/Cairo', 'America/Los_Angeles', 'America/New_York', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Tokyo', 'Europe/Berlin', 'Europe/London', 'UTC'];
const ZONE_ABBR = { 'Asia/Seoul': ['KST', '+0900'], UTC: ['UTC', '+0000'], 'Asia/Tokyo': ['JST', '+0900'], 'Asia/Shanghai': ['CST', '+0800'], 'Asia/Singapore': ['+08', '+0800'], 'Europe/London': ['GMT', '+0000'], 'Europe/Berlin': ['CET', '+0100'], 'America/New_York': ['EST', '-0500'], 'America/Los_Angeles': ['PST', '-0800'], 'Africa/Cairo': ['EET', '+0200'] };

export function installChrony({ S, C, R, E, isRoot, getNode, log }) {
  S.ntp ||= { demo: false, synced: true, source: 'time.bora.net', tz: 'Asia/Seoul' };
  S.clockSkew ||= 0;
  const conf = () => getNode(['etc', 'chrony.conf']);
  const reach = (name) => !S.ntp.demo || INTERNAL.includes(name);
  const resolves = (name) => !S.ntp.demo || INTERNAL.includes(name) || /^\d+\.\d+\.\d+\.\d+$/.test(name);
  const fmtSkew = (s) => Math.abs(s).toFixed(6);

  function parse() {
    const res = { sources: [], makestep: null, errors: [], allow: [], local: null };
    const text = conf()?.content ?? '';
    text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/[#!;%].*$/, '').trim(); if (!line) return;
      const [kw, ...args] = line.split(/\s+/);
      const key = kw.toLowerCase();
      if (!DIRECTIVES.includes(key)) { res.errors.push(`Fatal error : Invalid directive at line ${i + 1} in file /etc/chrony.conf`); return; }
      if (key === 'server' || key === 'pool' || key === 'peer') {
        if (!args[0]) { res.errors.push(`Fatal error : Could not parse ${key} directive at line ${i + 1} in file /etc/chrony.conf`); return; }
        res.sources.push({ kind: key, name: args[0], iburst: args.includes('iburst') });
      } else if (key === 'makestep') {
        const [th, lim] = args.map(Number);
        if (!(th > 0) || !Number.isInteger(lim)) { res.errors.push(`Fatal error : Could not parse makestep directive at line ${i + 1} in file /etc/chrony.conf`); return; }
        res.makestep = { threshold: th, limit: lim };
      } else if (key === 'allow') res.allow.push(args[0] || 'all');
      else if (key === 'local') res.local = +(args[args.indexOf('stratum') + 1] || 10);
    });
    return res;
  }
  // 지금 보이는 소스 목록: [이름, 닿음?] — 폐쇄망에서는 이름이 안 풀리는 pool·server 는 목록에 아예 안 나온다
  const visible = (p) => p.sources.flatMap((s) => {
    if (!resolves(s.name)) return [];
    if (s.kind === 'pool' && !S.ntp.demo) return [['time.bora.net', true], ['ntp.kornet.net', true]];
    return [[s.name, reach(s.name)]];
  });

  // chronyd 가 켜질 때: 소스 고르기, 시계 차이가 크면 makestep 으로 한 번에 맞추기
  function startChronyd() {
    const p = parse();
    if (p.errors.length) return p.errors;
    const pid = S.services.chronyd.pid || 812; const tag = `chronyd[${pid}]`;
    log(tag, 'chronyd version 4.6.1 starting (+CMDMON +NTP +REFCLOCK +RTC +PRIVDROP +SCFILTER +SIGND +ASYNCDNS +NTS +SECHASH +IPV6 +DEBUG)');
    p.sources.filter((s) => !resolves(s.name)).forEach((s) => log(tag, `Could not resolve address of ${s.name}: Name or service not known`));
    const ok = visible(p).filter(([, r]) => r);
    if (!ok.length) {
      S.ntp.synced = false; S.ntp.source = null;
      log(tag, "Can't synchronise: no selectable sources");
      return [];
    }
    S.ntp.synced = true; S.ntp.source = ok[0][0];
    log(tag, `Selected source ${ok[0][0]}${S.ntp.demo ? '' : ' (2.rocky.pool.ntp.org)'}`);
    if (Math.abs(S.clockSkew) >= 1) {
      const wrong = -S.clockSkew;
      log(tag, `System clock wrong by ${wrong.toFixed(6)} seconds`);
      if (p.makestep && Math.abs(S.clockSkew) > p.makestep.threshold) {
        S.clockSkew = 0;
        log(tag, `System clock was stepped by ${wrong.toFixed(6)} seconds`);
      }
    }
    return [];
  }

  const origSystemctl = C.systemctl;
  C.systemctl = (a) => {
    const sub = a.find((x) => !x.startsWith('-'));
    const touches = a.some((x) => /^chronyd?(\.service)?$/.test(x));
    if (!touches || !isRoot()) return origSystemctl(a);
    const starts = ['start', 'restart', 'reload', 'try-restart', 'reload-or-restart'].includes(sub) || (sub === 'enable' && a.includes('--now'));
    if (starts) {
      const errors = parse().errors;
      if (errors.length) {
        errors.forEach((e) => log(`chronyd[${S.services.chronyd.pid || 812}]`, e));
        log('systemd[1]', 'chronyd.service: Control process exited, code=exited, status=1/FAILURE');
        log('systemd[1]', 'Failed to start NTP client/server.');
        S.services.chronyd.active = false; S.ntp.synced = false;
        return E(['Job for chronyd.service failed because the control process exited with error code.', 'See "systemctl status chronyd.service" and "journalctl -xeu chronyd.service" for details.']);
      }
      const r = origSystemctl(a);
      if (r.code === 0) startChronyd();
      return r;
    }
    const r = origSystemctl(a);
    if (['stop', 'disable'].includes(sub) && r.code === 0 && !S.services.chronyd.active) S.ntp.synced = false;
    return r;
  };

  // ---------- chronyc ----------
  const LEGEND = ['  .-- Source mode  \'^\' = server, \'=\' = peer, \'#\' = local clock.', ' / .- Source state \'*\' = current best, \'+\' = combined, \'-\' = not combined,', '| /             \'x\' = may be in error, \'~\' = too variable, \'?\' = unusable.', '||                                                 .- xxxx [ yyyy ] +/- zzzz', '||      Reachability register (octal) -.           |  xxxx = adjusted offset,', '||      Log2(Polling interval) --.      |          |  yyyy = measured offset,', '||                                \\     |          |  zzzz = estimated error.', '||                                 |    |           \\'];
  const hexIp = (ip) => (/^\d+\.\d+\.\d+\.\d+$/.test(ip) ? ip.split('.').map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() : 'CBF8F08C');
  const pad = (s, n) => (String(s) + ' '.repeat(n)).slice(0, Math.max(n, String(s).length));
  C.chronyc = (a) => {
    const args = a.filter((x) => x !== '-n' && x !== '-a');
    const sub = args[0] || 'tracking';
    if (!S.services.chronyd.active) return E('506 Cannot talk to daemon');
    const p = parse();
    if (sub === 'sources') {
      const rows = visible(p).map(([name, r]) => {
        if (!r) return `^? ${pad(name, 27)}  0   7     0     -     +0ns[   +0ns] +/-    0ns`;
        const best = S.ntp.synced && name === S.ntp.source;
        const off = best && S.clockSkew ? `${S.clockSkew < 0 ? '-' : '+'}${Math.abs(S.clockSkew).toFixed(0)}s` : best ? '+21us' : '-320us';
        return `^${best ? '*' : '-'} ${pad(name, 27)}  ${best && S.ntp.demo ? 3 : 2}   6   377    ${best ? 12 : 35}   ${pad(off, 7)}[${best ? ' +35us' : '-292us'}] +/- ${best ? ' 1.2ms' : '  21ms'}`;
      });
      return R([...(args.includes('-v') ? ['', ...LEGEND] : []), 'MS Name/IP address         Stratum Poll Reach LastRx Last sample', '===============================================================================', ...rows]);
    }
    if (sub === 'tracking') {
      if (!S.ntp.synced) return R(['Reference ID    : 00000000 ()', 'Stratum         : 0', 'Ref time (UTC)  : Thu Jan 01 00:00:00 1970', 'System time     : 0.000000000 seconds slow of NTP time', 'Last offset     : +0.000000000 seconds', 'RMS offset      : 0.000000000 seconds', 'Frequency       : 0.000 ppm slow', 'Residual freq   : +0.000 ppm', 'Skew            : 0.000 ppm', 'Root delay      : 1.000000000 seconds', 'Root dispersion : 1.000000000 seconds', 'Update interval : 0.0 seconds', 'Leap status     : Not synchronised']);
      const src = S.ntp.source;
      const sys = S.clockSkew ? `${fmtSkew(S.clockSkew)}000 seconds ${S.clockSkew < 0 ? 'slow' : 'fast'} of NTP time` : '0.000012345 seconds fast of NTP time';
      return R([`Reference ID    : ${hexIp(src)} (${src})`, `Stratum         : ${S.ntp.demo ? 4 : 3}`, `Ref time (UTC)  : ${new Date(Date.now() - 12000).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) (.*) GMT$/, '$1 $3 $2 $5 $4')}`, `System time     : ${sys}`, 'Last offset     : +0.000021034 seconds', 'RMS offset      : 0.000034571 seconds', 'Frequency       : 11.204 ppm slow', 'Residual freq   : +0.001 ppm', 'Skew            : 0.052 ppm', 'Root delay      : 0.002481234 seconds', 'Root dispersion : 0.000712345 seconds', 'Update interval : 64.4 seconds', 'Leap status     : Normal']);
    }
    if (sub === 'makestep') {
      if (!isRoot()) return E('501 Not authorised');
      if (S.ntp.synced && S.clockSkew) { const w = -S.clockSkew; S.clockSkew = 0; log(`chronyd[${S.services.chronyd.pid || 812}]`, `System clock was stepped by ${w.toFixed(6)} seconds`); }
      return R(['200 OK']);
    }
    if (sub === 'activity') {
      const v = visible(p); const on = v.filter(([, r]) => r).length;
      return R(['200 OK', `${on} sources online`, `${v.length - on} sources offline`, '0 sources doing burst (return to online)', '0 sources doing burst (return to offline)', `${p.sources.length - v.length} sources with unknown address`]);
    }
    if (sub === 'sourcestats') {
      const rows = visible(p).filter(([, r]) => r).map(([name]) => `${pad(name, 26)}  12   7   11m     -0.003      0.041    +21us    18us`);
      return R(['Name/IP Address            NP  NR  Span  Frequency  Freq Skew  Offset  Std Dev', '==============================================================================', ...rows]);
    }
    return E(`Unrecognized command`);
  };

  // chronyd -Q 'server X iburst': 시계를 바꾸지 않고 차이만 재 본다
  C.chronyd = (a) => {
    if (!isRoot()) return E('Fatal error : Not superuser');
    if (!a.includes('-Q') && !a.includes('-q')) return E('chronyd 는 systemctl start chronyd 로 켜세요. 서버 시험은 chronyd -Q \'server 주소 iburst\'');
    const quoted = a.filter((x) => !x.startsWith('-')).join(' ');
    const m = quoted.match(/(?:server|pool)\s+(\S+)/);
    const out = [`${new Date().toISOString().slice(0, 19)}Z chronyd version 4.6.1 starting (+CMDMON +NTP +REFCLOCK +RTC +PRIVDROP +SCFILTER +SIGND +ASYNCDNS +NTS +SECHASH +IPV6 +DEBUG)`];
    if (m && !resolves(m[1])) return E([...out, `${new Date().toISOString().slice(0, 19)}Z Could not resolve address of ${m[1]}: Name or service not known`, `${new Date().toISOString().slice(0, 19)}Z No suitable source for synchronisation`], 1);
    const targets = m ? [m[1]] : parse().sources.map((s) => s.name);
    const hit = targets.find((t) => reach(t) && resolves(t));
    if (!hit) return E([...out, `${new Date().toISOString().slice(0, 19)}Z No suitable source for synchronisation`], 1);
    const set = a.includes('-q');
    if (set) S.clockSkew = 0;
    return R([...out, `${new Date().toISOString().slice(0, 19)}Z System clock wrong by ${(-S.clockSkew).toFixed(6)} seconds${set ? '' : ' (ignored)'}`, `${new Date().toISOString().slice(0, 19)}Z chronyd exiting`]);
  };

  // ---------- timedatectl ----------
  C.timedatectl = (a) => {
    const [sub, val] = a.filter((x) => !x.startsWith('-'));
    const tz = S.ntp.tz;
    if (!sub || sub === 'status') {
      const d = new Date(Date.now() + S.clockSkew * 1000);
      const loc = d.toLocaleString('sv-SE', { timeZone: tz === 'UTC' ? 'UTC' : tz }).replace('T', ' ');
      const wd = d.toLocaleString('en-US', { weekday: 'short', timeZone: tz });
      const [abbr, off] = ZONE_ABBR[tz] || ['UTC', '+0000'];
      const utc = d.toISOString().replace('T', ' ').slice(0, 19);
      const synced = S.services.chronyd.active && S.ntp.synced && !S.clockSkew;
      return R([`               Local time: ${wd} ${loc} ${abbr}`, `           Universal time: ${wd} ${utc} UTC`, `                 RTC time: ${wd} ${utc}`, `                Time zone: ${tz} (${abbr}, ${off})`, `System clock synchronized: ${synced ? 'yes' : 'no'}`, `              NTP service: ${S.services.chronyd.active ? 'active' : 'inactive'}`, '          RTC in local TZ: no']);
    }
    if (sub === 'list-timezones') return R(ZONES);
    if (!isRoot()) return E('Failed to set time zone: Access denied');
    if (sub === 'set-timezone') {
      if (!val) return E('Too few arguments.');
      if (!ZONES.includes(val)) return E(`Failed to set time zone: Invalid or not installed time zone '${val}'`);
      S.ntp.tz = val;
      return R();
    }
    if (sub === 'set-ntp') {
      const on = /^(true|yes|1|on)$/.test(val || '');
      if (!/^(true|false|yes|no|1|0|on|off)$/.test(val || '')) return E(`Failed to parse NTP setting '${val || ''}'.`);
      const r = C.systemctl([on ? 'enable' : 'disable', '--now', 'chronyd']);
      return r.code === 0 ? R() : r;
    }
    if (sub === 'set-time') return S.services.chronyd.active ? E('Failed to set time: Automatic time synchronization is enabled') : R();
    return E(`Unknown command verb ${sub}.`);
  };

  // ---------- 연습 상황 ----------
  C['ntp-demo'] = (a) => {
    if (!isRoot()) return E('ntp-demo: root 로 실행하세요 (sudo -i)');
    const node = conf();
    if (a[0] === 'stop') {
      S.ntp.demo = false; S.clockSkew = 0; if (node) node.content = DEFAULT_CONF; startChronyd();
      return R([{ t: '연습 상황을 끝냈어요. 인터넷이 되는 상태로 돌아왔고 시계도 맞췄어요.', c: 'dim' }]);
    }
    if (a[0] !== 'start') return E('사용법: ntp-demo start | stop');
    S.ntp.demo = true; S.clockSkew = -277.43;
    if (node) node.content = DEFAULT_CONF;
    S.services.chronyd.active = true;
    startChronyd();
    return R([
      { t: '연습 상황: 폐쇄망 서버입니다. 외부 인터넷과 DNS 가 막혀 있고, 시계가 몇 분 늦어 있어요.', c: 'dim' },
      { t: '내부 NTP 서버 192.0.2.10 은 닿습니다. timedatectl 부터 확인해 보세요. (끝내려면 ntp-demo stop)', c: 'dim' },
    ]);
  };

  return { parse };
}
