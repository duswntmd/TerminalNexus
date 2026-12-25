// 체험 셸의 성능 점검 명령: vmstat, iostat, mpstat, pidstat, sar 와 "느린 서버" 연습 상황.
// slow-demo start 를 치면 백업용 tar 가 디스크를 붙잡은 상태가 되고(S.perfDemo), uptime·top·ps·vmstat·iostat 가 그에 맞게 바뀐다.
// tar 를 끝내면(kill 4821, pkill tar, slow-demo stop) 평소 값으로 돌아온다. shell.js 의 기본 명령 뒤에 installPerf(ctx) 로 붙인다.

const PID = 4821;
const CMD = 'tar czf /backup/data-20261225.tar.gz /data';
const KHDR = (host, kernel, d) => `Linux ${kernel} (${host}) \t${d} \t_x86_64_\t(2 CPU)`;

export function installPerf(ctx) {
  const { S, C, R, E, isRoot, kst, lpad, pad, KERNEL } = ctx;
  const busy = () => !!S.perfDemo;
  const hms = (offSec = 0) => new Date(kst().getTime() + offSec * 1000).toISOString().slice(11, 19);
  const day = () => { const d = kst(); return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}/${d.getUTCFullYear()}`; };
  const head = () => KHDR(S.hostname, KERNEL, day());
  const nums = (a, defCount) => { const n = a.filter((x) => /^\d+$/.test(x)).map(Number); return { every: n[0] || 0, count: n[0] ? (n[1] || (defCount ?? 1)) : 1 }; };
  // sar 기록 시각: 지금 기준 10분 단위 4칸. 부하는 뒤의 두 칸(약 20분 전)부터 시작한 것으로 보여 준다
  const slots = () => { const t = kst(); const m = t.getUTCHours() * 60 + t.getUTCMinutes(); const last = Math.floor(m / 10) * 10; return [30, 20, 10, 0].map((d) => { const x = (last - d + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}:01`; }); };
  const started = () => slots()[2].slice(0, 5);
  const jitter = (base, spread, i) => Math.max(0, Math.round(base + Math.sin(i * 2.3 + 1) * spread));

  C['slow-demo'] = (a) => {
    if (!isRoot()) return E('slow-demo: root 로 실행하세요 (sudo -i)');
    if (a[0] === 'stop') { S.perfDemo = false; return R([{ t: '연습용 부하를 멈췄어요.', c: 'dim' }]); }
    if (a[0] && a[0] !== 'start') return E('사용법: slow-demo start | stop  (체험 셸에만 있는 연습용 명령)');
    S.perfDemo = true;
    return R([`[1] ${PID}`, { t: `(연습 상황: 누군가 업무 시간에 "${CMD}" 를 돌려 디스크가 꽉 막혔어요. 이제 원인을 찾아보세요)`, c: 'dim' }]);
  };

  // ---------- 기존 명령 감싸기 ----------
  const baseUptime = C.uptime;
  C.uptime = (a, stdin) => {
    const r = baseUptime(a, stdin);
    if (!busy()) return r;
    return { ...r, out: r.out.map((l) => (typeof l === 'string' ? l.replace(/load average: .*$/, 'load average: 3.84, 2.91, 1.42') : l)) };
  };
  const tarTop = `${lpad(PID, 7)} root      20   0   12840   4210   3100 D  31.2   0.1   4:12.33 tar`;
  const baseTop = C.top;
  C.top = C.htop = (a, stdin) => {
    const r = baseTop(a, stdin);
    if (!busy()) return r;
    const out = r.out.map((l) => {
      if (typeof l !== 'string') return l;
      if (l.startsWith('top - ')) return l.replace(/load average: .*$/, 'load average: 3.84, 2.91, 1.42');
      if (l.startsWith('Tasks:')) return l.replace(/ 1 running/, ' 2 running');
      if (l.startsWith('%Cpu(s):')) return '%Cpu(s):  4.1 us,  6.3 sy,  0.0 ni, 28.4 id, 61.2 wa,  0.0 hi,  0.0 si,  0.0 st';
      return l;
    });
    const i = out.findIndex((l) => typeof l === 'string' && l.trim().startsWith('PID USER'));
    if (i >= 0) out.splice(i + 1, 0, tarTop);
    return { ...r, out };
  };
  const basePs = C.ps;
  C.ps = (a, stdin) => {
    const r = basePs(a, stdin);
    if (!busy() || !r.out.length || typeof r.out[0] !== 'string') return r;
    const h = r.out[0];
    let line = null;
    if (h.startsWith('USER')) line = `root     ${lpad(PID, 7)} 31.2  0.1  12840  4210 pts/1    D    ${started()}   4:12 ${CMD}`;
    else if (h.startsWith('UID')) line = `root     ${lpad(PID, 7)}    1290 31 ${started()} pts/1    00:04:12 ${CMD}`;
    if (!line) return r;
    return { ...r, out: [h, line, ...r.out.slice(1)] };
  };
  const stopTar = () => { S.perfDemo = false; return R(); };
  const baseKill = C.kill;
  C.kill = (a, stdin) => {
    const pid = +a.filter((x) => !x.startsWith('-')).pop();
    if (busy() && pid === PID) return isRoot() ? stopTar() : E(`-bash: kill: (${PID}) - Operation not permitted`);
    return baseKill(a, stdin);
  };
  const basePkill = C.pkill;
  C.pkill = (a, stdin) => {
    const name = a.filter((x) => !x.startsWith('-')).pop();
    if (busy() && name === 'tar') return isRoot() ? stopTar() : E('pkill: killing pid 4821 failed: Operation not permitted');
    return basePkill ? basePkill(a, stdin) : R([], 1);
  };
  const baseKillall = C.killall;
  C.killall = (a, stdin) => {
    const name = a.filter((x) => !x.startsWith('-'))[0];
    if (busy() && name === 'tar') return isRoot() ? stopTar() : E(`tar(${PID}): Operation not permitted`);
    return baseKillall(a, stdin);
  };

  // ---------- vmstat ----------
  C.vmstat = (a) => {
    const { every, count } = nums(a, 1);
    const out = ['procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------', ' r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st gu'];
    const row = (r, b, free, bi, bo, inn, cs, us, sy, id, wa) => `${lpad(r, 2)} ${lpad(b, 2)}      0 ${lpad(free, 6)}   4212 ${lpad(760104, 6)}    0    0 ${lpad(bi, 5)} ${lpad(bo, 5)} ${lpad(inn, 4)} ${lpad(cs, 4)} ${lpad(us, 2)} ${lpad(sy, 2)} ${lpad(id, 2)} ${lpad(wa, 2)}  0  0`;
    out.push(row(0, 0, 2489240, 3, 12, 110, 190, 1, 1, 98, 0)); // 첫 줄: 부팅 이후 평균
    for (let i = 1; i < count; i++) {
      out.push(busy()
        ? row(jitter(1, 1, i), jitter(2, 1, i), 2480000 - i * 900, jitter(9100, 600, i), jitter(48200, 3000, i), jitter(1210, 80, i), jitter(2120, 200, i), jitter(4, 2, i), jitter(6, 2, i), jitter(29, 4, i), jitter(61, 4, i))
        : row(0, 0, 2489100 - i * 4, 0, jitter(8, 6, i), jitter(105, 10, i), jitter(180, 20, i), 0, 0, 100, 0));
    }
    if (!every) out.push({ t: '(첫 줄은 부팅 이후 평균이에요. vmstat 1 5 처럼 간격과 횟수를 주고 둘째 줄부터 읽습니다)', c: 'dim' });
    return R(out);
  };

  // ---------- iostat ----------
  C.iostat = (a) => {
    const x = a.some((v) => /^-\w*x/.test(v));
    const { count } = nums(a, 1);
    const out = [head(), ''];
    for (let i = 0; i < count; i++) {
      const b = busy() && i > 0;
      const first = i === 0;
      out.push('avg-cpu:  %user   %nice %system %iowait  %steal   %idle');
      out.push(b ? '           4.12    0.00    6.30   61.20    0.00   28.38' : first && busy() ? '           2.80    0.00    3.90   34.10    0.00   59.20' : '           0.40    0.00    0.30    0.02    0.00   99.28');
      out.push('');
      if (x) {
        out.push('Device            r/s     rkB/s   r_await     w/s     wkB/s   w_await  aqu-sz  %util');
        out.push(b ? `sda          ${lpad('61.00', 7)} ${lpad('9120.00', 9)} ${lpad('38.20', 9)} ${lpad('402.00', 7)} ${lpad('48210.00', 9)} ${lpad('85.40', 9)} ${lpad('36.70', 7)} ${lpad('98.70', 6)}`
          : `sda          ${lpad('0.35', 7)} ${lpad('11.20', 9)} ${lpad('0.42', 9)} ${lpad('1.10', 7)} ${lpad('18.60', 9)} ${lpad('0.88', 9)} ${lpad('0.00', 7)} ${lpad('0.12', 6)}`);
        out.push(`dm-0         ${lpad(b ? '61.00' : '0.33', 7)} ${lpad(b ? '9120.00' : '10.90', 9)} ${lpad(b ? '39.10' : '0.45', 9)} ${lpad(b ? '402.00' : '1.05', 7)} ${lpad(b ? '48210.00' : '18.10', 9)} ${lpad(b ? '88.20' : '0.91', 9)} ${lpad(b ? '37.90' : '0.00', 7)} ${lpad(b ? '98.70' : '0.12', 6)}`);
      } else {
        out.push('Device             tps    kB_read/s    kB_wrtn/s    kB_read    kB_wrtn');
        out.push(`sda          ${lpad(b ? '463.00' : '1.45', 9)} ${lpad(b ? '9120.00' : '11.20', 12)} ${lpad(b ? '48210.00' : '18.60', 12)} ${lpad('2410332', 10)} ${lpad('4011208', 10)}`);
      }
      out.push('');
    }
    if (x) out.push({ t: '(실제 iostat -x 는 칸이 더 많아요. 판단에 쓰는 칸만 보여 줘요: %util 100% 가까이, await 수십 ms 면 디스크 병목)', c: 'dim' });
    return R(out);
  };

  // ---------- mpstat ----------
  C.mpstat = (a) => {
    const all = a.includes('ALL');
    const t = hms();
    const row = (cpu, us, sy, wa, id) => `${t}  ${pad(cpu, 4)} ${lpad(us, 6)}    0.00 ${lpad(sy, 6)} ${lpad(wa, 7)}    0.00    0.00    0.00    0.00    0.00 ${lpad(id, 6)}`;
    const b = busy();
    const out = [head(), '', `${t}  CPU    %usr   %nice    %sys %iowait    %irq   %soft  %steal  %guest  %gnice   %idle`, row('all', b ? '4.10' : '0.40', b ? '6.30' : '0.30', b ? '61.20' : '0.00', b ? '28.40' : '99.30')];
    if (all) out.push(row('0', b ? '7.90' : '0.50', b ? '11.80' : '0.40', b ? '72.30' : '0.00', b ? '8.00' : '99.10'), row('1', b ? '0.30' : '0.30', b ? '0.80' : '0.20', b ? '50.10' : '0.00', b ? '48.80' : '99.50'));
    return R(out);
  };

  // ---------- pidstat ----------
  C.pidstat = (a) => {
    const d = a.includes('-d');
    const t = hms(1);
    if (d) {
      const out = [head(), '', `${t}      UID       PID   kB_rd/s   kB_wr/s kB_ccwr/s iodelay  Command`];
      if (busy()) out.push(`${t}        0      ${PID}   9120.00  48210.00      0.00      97  tar`);
      out.push(`${t}        0       612      0.00     ${busy() ? '42.00' : '4.00'}      0.00      ${busy() ? '3' : '0'}  jbd2/dm-0-8`);
      return R(out);
    }
    const out = [head(), '', `${t}      UID       PID    %usr %system  %guest   %wait    %CPU   CPU  Command`];
    if (busy()) out.push(`${t}        0      ${PID}    9.00   22.20    0.00    0.00   31.20     0  tar`);
    out.push(`${t}        0       556    0.00    0.10    0.00    0.00    0.10     1  systemd-journal`);
    return R(out);
  };

  // ---------- sar (sysstat 기록) ----------
  C.sar = (a) => {
    const rows = slots().map((tm, i) => [tm, i >= 2 ? 1 : 0]);
    const b = busy();
    const hot = (on) => b && on;
    if (a.includes('-q')) {
      return R([head(), '', '             runq-sz  plist-sz   ldavg-1   ldavg-5  ldavg-15   blocked',
        ...rows.map(([tm, on]) => `${tm}         ${hot(on) ? 1 : 0}       ${hot(on) ? 412 : 409}      ${hot(on) ? '3.61' : '0.02'}      ${hot(on) ? '2.40' : '0.03'}      ${hot(on) ? '1.10' : '0.05'}         ${hot(on) ? 2 : 0}`),
        { t: b ? `(${started()} 부터 ldavg 와 blocked 가 올랐어요 → 그 시각에 시작한 작업을 찾습니다. ps 의 START 칸과 맞춰 보세요)` : '(평소 값이에요. 이 숫자를 알아 두면 이상할 때 바로 보입니다)', c: 'dim' }]);
    }
    if (a.includes('-r')) {
      return R([head(), '', '            kbmemfree   kbavail kbmemused  %memused kbbuffers  kbcached', ...rows.map(([tm]) => `${tm}      2489240   3101936    741532     19.29      4212    760104`)]);
    }
    return R([head(), '', '                CPU     %user     %nice   %system   %iowait    %steal     %idle',
      ...rows.map(([tm, on]) => `${tm}        all      ${hot(on) ? '4.02' : '0.41'}      0.00      ${hot(on) ? '6.11' : '0.30'}     ${hot(on) ? '60.80' : ' 0.01'}      0.00     ${hot(on) ? '29.07' : '99.28'}`)]);
  };
}
