// 장애 대응 실전 모드: incident start 로 연습 상황 하나를 안내 없이 받는다.
// - 고객 말투의 접수 내용만 보여 주고, incident hint 로 힌트를 하나씩 연다.
// - incident check 는 실제 상태(df, 원격 curl, chrony, 부하)를 보고 해결됐는지 판단한다.
// - 상황은 기존 연습 상황 명령(disk-demo, net-demo, ntp-demo, slow-demo)을 그대로 쓴다.

const SCENARIOS = {
  disk: {
    demo: 'disk-demo',
    title: '주문 저장 실패',
    ticket: [
      '[장애 접수] 주문 관리팀',
      '"주문 등록을 누르면 저장 실패가 떠요. 어제 누가 큰 로그 파일을 지웠다는데 그 뒤로도 그래요."',
      '대상 서버: 지금 접속한 서버 (order-api 서비스)',
    ],
    hints: [
      '저장이 안 되면 먼저 디스크 공간을 봅니다: df -h',
      'du 로 합친 크기와 df 사용량이 크게 다르면, 지웠지만 아직 프로그램이 열고 있는 파일을 의심합니다: lsof +L1 (없으면 dnf install -y lsof)',
      '그 파일을 연 서비스를 재시작하면 공간이 돌아옵니다: systemctl restart orderapi 그리고 df -h / 로 확인',
    ],
    drill: 'disk-full-deleted-file',
  },
  net: {
    demo: 'net-demo',
    title: '다른 PC 에서 접속 불가',
    ticket: [
      '[장애 접수] 영업팀 (client01 사용)',
      '"새로 올린 주문 웹(8080)이 제 PC 에서 안 열려요. 서버 담당자는 서버에서는 잘 된대요."',
      "고객 PC 에서 시험: ssh client01 'curl -m 3 http://192.0.2.50:8080'",
    ],
    hints: [
      '오류 문구를 봅니다. No route to host 는 방화벽, Connection refused 는 듣는 프로그램이 없다는 뜻인 경우가 많습니다',
      '서버에서 어느 주소로 듣는지 봅니다: ss -tlnp | grep 8080 (127.0.0.1 이면 서버 자신만 접속 가능)',
      '방화벽은 firewall-cmd --permanent --add-port=8080/tcp 뒤 --reload, 듣는 주소는 /etc/webapp/app.conf 를 고치고 systemctl restart webapp',
    ],
    drill: 'port-not-reachable',
  },
  ntp: {
    demo: 'ntp-demo',
    title: '로그 시각이 맞지 않음',
    ticket: [
      '[장애 접수] 보안 관제',
      '"이 서버 로그 시각이 다른 서버보다 몇 분 늦어서 사건 분석을 못 하겠어요. 폐쇄망이라 인터넷은 안 됩니다."',
      '참고: 내부 NTP 서버는 192.0.2.10',
    ],
    hints: [
      '시간 동기화 상태부터 봅니다: timedatectl, chronyc sources',
      '지금 설정이 어떤 서버를 보는지 확인합니다: grep -E "^(pool|server)" /etc/chrony.conf (폐쇄망에서는 외부 pool 에 닿지 않습니다)',
      '외부 pool 줄을 주석 처리하고 server 192.0.2.10 iburst 를 넣은 뒤 systemctl restart chronyd, chronyc tracking 으로 확인',
    ],
    drill: 'closed-network-chrony',
  },
  slow: {
    demo: 'slow-demo',
    title: '서버가 느림',
    ticket: [
      '[장애 접수] 운영팀',
      '"20분쯤 전부터 이 서버에 붙은 화면이 전부 느려요. 배포한 것도 없는데요."',
      '대상 서버: 지금 접속한 서버',
    ],
    hints: [
      '부하의 종류부터 가립니다: nproc 와 uptime, 그리고 vmstat 1 5 에서 us·sy(CPU) 와 wa(디스크 대기)를 봅니다',
      'wa 가 높으면 디스크를 많이 쓰는 프로세스를 찾습니다: iostat -xz 1 3, pidstat -d 1 3, ps -ef',
      '범인을 찾았으면 누가 왜 돌렸는지 확인하고 멈춥니다: kill PID 그리고 vmstat 1 3 으로 확인',
    ],
    drill: 'slow-server-triage',
  },
};

export function installIncident({ S, C, R, E, isRoot, getNode }) {
  const cur = () => S.incident || null;
  const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}분 ${s % 60}초`; };
  const plain = (l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((x) => x.t).join('') : l?.t ?? '');
  const rootUse = () => {
    const r = C.df(['-h', '/']);
    const line = r.out.map(plain).find((l) => /\s\/$/.test(l));
    const m = line && line.match(/(\d+)%/);
    return m ? +m[1] : 100;
  };
  const ACTIVE = { disk: () => !!S.diskDemo, net: () => !!S.netDemo, ntp: () => !!S.ntp?.demo, slow: () => !!S.perfDemo };
  // 켜져 있는 연습만 멈춘다 (ntp-demo stop 은 chrony.conf 를 기본값으로 되돌리므로)
  const stopDemo = (name) => { if (!ACTIVE[name]()) return; try { C[SCENARIOS[name].demo](['stop']); } catch { /* 이미 멈춤 */ } };

  /** 해결 여부와 덧붙일 말 */
  const judge = (name) => {
    if (name === 'disk') {
      const use = rootUse(); const svc = S.services.orderapi;
      if (use >= 90) return { ok: false, why: `아직 / 사용량이 ${use}% 입니다.` };
      if (!svc || !svc.active) return { ok: false, why: '공간은 돌아왔지만 orderapi 서비스가 멈춰 있어요. 주문이 다시 저장되려면 서비스가 떠 있어야 합니다.' };
      const rot = getNode('/etc/logrotate.d/orderapi');
      return { ok: true, note: rot ? '재발 방지용 logrotate 설정까지 만들었어요.' : '다음에 또 차지 않게 /etc/logrotate.d/orderapi 를 만들어 두면 좋아요 (로그 돌리기).' };
    }
    if (name === 'net') {
      const r = C.ssh(['client01', 'curl -m 3 http://192.0.2.50:8080']);
      if (r.code) return { ok: false, why: `고객 PC 에서 아직 안 됩니다: ${plain(r.err[0] || r.out[0] || '')}` };
      const perm = (S.fw.pPorts || []).includes('8080/tcp');
      return { ok: true, note: perm ? '방화벽을 저장(--permanent)까지 해서 재부팅해도 유지됩니다.' : '주의: 방화벽을 지금만 열었어요. 재부팅하면 다시 막힙니다 (--permanent 로 저장하고 --reload).' };
    }
    if (name === 'ntp') {
      const ok = S.services.chronyd?.active && S.ntp?.synced && !S.clockSkew;
      if (!ok) return { ok: false, why: S.services.chronyd?.active ? '아직 시간 서버와 맞지 않았어요 (chronyc sources 에 ^* 가 없거나 시계 차이가 남아 있음).' : 'chronyd 가 멈춰 있어요.' };
      const conf = getNode('/etc/chrony.conf')?.content || '';
      return { ok: true, note: /^pool\s/m.test(conf) ? '닿지 않는 외부 pool 줄은 주석 처리해 두면 로그가 깨끗해요.' : '설정 파일에 내부 서버만 남겨 두었어요.' };
    }
    if (name === 'slow') {
      if (S.perfDemo) return { ok: false, why: '아직 디스크를 막는 작업이 돌고 있어요 (vmstat 의 wa 가 높음).' };
      return { ok: true, note: '실무에서는 멈추기 전에 누가 왜 돌렸는지 확인하고 알립니다. 꼭 필요한 작업이면 ionice -c3 로 낮춰 한가한 시간에 다시 돌리게 합니다.' };
    }
    return { ok: false, why: '' };
  };

  const show = (i) => [
    { t: `■ ${SCENARIOS[i.name].title}`, c: 'ok' },
    ...SCENARIOS[i.name].ticket,
    { t: `지난 시간 ${fmt(Date.now() - i.start)} · 힌트 ${i.hints}/3`, c: 'dim' },
  ];

  C.incident = (a) => {
    const sub = a[0] || 'status';
    const i = cur();
    if (sub === 'list') return R(Object.entries(SCENARIOS).map(([k, v]) => `${k.padEnd(5)} ${v.title}`));
    if (sub === 'start') {
      if (!isRoot()) return E('incident: root 로 실행하세요 (sudo -i)');
      if (i && !i.done) return E(`이미 받은 장애가 있어요: ${SCENARIOS[i.name].title}. 포기하려면 incident giveup`);
      const keys = Object.keys(SCENARIOS);
      const name = a[1] ? a[1] : keys[Math.floor(Math.random() * keys.length)];
      if (!SCENARIOS[name]) return E(`incident: 모르는 상황 '${name}'. incident list 로 보세요`);
      keys.forEach((k) => { if (k !== name) stopDemo(k); });
      const r = C[SCENARIOS[name].demo](['start']);
      if (r.code) return r;
      S.incident = { name, start: Date.now(), hints: 0, done: false };
      return R([
        { t: '장애 대응 실전 모드입니다. 단계 안내 없이 원인을 찾아 고쳐 보세요.', c: 'dim' },
        '',
        ...show(S.incident),
        '',
        { t: '고쳤다고 생각하면 incident check · 막히면 incident hint · 그만하려면 incident giveup', c: 'dim' },
      ]);
    }
    if (!i) return R([{ t: '받은 장애가 없어요. sudo -i 뒤 incident start 로 시작하세요 (incident list: 상황 목록)', c: 'dim' }]);
    if (sub === 'status') return R(show(i).concat(i.done ? [{ t: '이미 해결한 장애입니다. 새로 받으려면 incident start', c: 'dim' }] : []));
    if (sub === 'hint') {
      if (i.done) return R([{ t: '이미 해결했어요.', c: 'dim' }]);
      const hs = SCENARIOS[i.name].hints;
      if (i.hints >= hs.length) return R([{ t: `힌트를 모두 봤어요. 그래도 막히면 incident giveup 으로 풀이를 보거나 /drill/${SCENARIOS[i.name].drill} 연습을 따라 해 보세요.`, c: 'dim' }]);
      i.hints += 1;
      return R([`힌트 ${i.hints}/${hs.length}: ${hs[i.hints - 1]}`]);
    }
    if (sub === 'check') {
      if (i.done) return R([{ t: '이미 해결한 장애입니다. 새로 받으려면 incident start', c: 'dim' }]);
      const j = judge(i.name);
      if (!j.ok) return E(`아직 해결되지 않았어요. ${j.why}`);
      i.done = true; i.took = Date.now() - i.start;
      return R([
        { t: `해결했습니다: ${SCENARIOS[i.name].title}`, c: 'ok' },
        `걸린 시간 ${fmt(i.took)} · 힌트 ${i.hints}개`,
        j.note,
        { t: `같은 장애를 단계별로 다시 보려면 /drill/${SCENARIOS[i.name].drill} · 다른 장애는 incident start`, c: 'dim' },
      ]);
    }
    if (sub === 'giveup' || sub === 'stop') {
      const name = i.name; const was = i.done;
      stopDemo(name); S.incident = null;
      if (was) return R([{ t: '연습 상황을 치웠어요.', c: 'dim' }]);
      return R([
        `풀이: ${SCENARIOS[name].title}`,
        ...SCENARIOS[name].hints.map((h, k) => `  ${k + 1}. ${h}`),
        { t: `단계별 연습: /drill/${SCENARIOS[name].drill} (연습 상황은 치웠어요)`, c: 'dim' },
      ]);
    }
    return E('사용법: incident start [disk|net|ntp|slow] | status | hint | check | giveup | list  (체험 셸에만 있는 연습용 명령)');
  };
}
