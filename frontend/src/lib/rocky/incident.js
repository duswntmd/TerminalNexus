import { makeKeyPair } from './sshlogin.js';
import { makeCert, makeKey, makeCsr, parsePem } from './tls.js';
import { SCENARIOS, INCIDENT_TITLES, INCIDENT_LIST } from './incidentData.js';

export { INCIDENT_TITLES, INCIDENT_LIST };
// 장애 대응 실전 모드: incident start 로 연습 상황 하나를 안내 없이 받는다.
// - 고객 말투의 접수 내용만 보여 주고, incident hint 로 힌트를 하나씩 연다.
// - incident check 는 실제 상태(df, 원격 curl, chrony, 부하)를 보고 해결됐는지 판단한다.
// - 상황은 기존 연습 상황 명령(disk-demo, net-demo, ntp-demo, slow-demo, dns-demo)을 쓰거나, 셸 명령으로 직접 꾸민다(web, lock, fstab).

const FSTAB_BAD = ['UUID=0a1b2c3d-1111 /backup xsf defaults 0 0', '/dev/sdc1 /archive xfs defaults 0 0'];
const WEB_CONF = '/etc/httpd/conf.d/data.conf';
const SITE_CONF = '/etc/httpd/conf.d/site.conf';


export function installIncident({ S, C, R, E, isRoot, getNode: getParts, log, runLine, hooks = {}, dns, mkdirp, addUser = () => {}, delUser = () => {}, now = () => new Date().toString() }) {
  const getNode = (p) => getParts(p.split('/').filter(Boolean));
  const cur = () => S.incident || null;
  const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}분 ${s % 60}초`; };
  const plain = (l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((x) => x.t).join('') : l?.t ?? '');
  const rootUse = () => {
    const r = C.df(['-h', '/']);
    const line = r.out.map(plain).find((l) => /\s\/$/.test(l));
    const m = line && line.match(/(\d+)%/);
    return m ? +m[1] : 100;
  };
  const sh = (...lines) => lines.forEach((l) => runLine(l));
  const fstabNode = () => getNode('/etc/fstab');
  // 셸 명령으로 꾸미는 상황: 만들기와 치우기
  const SETUP = {
    web: {
      up: () => {
        S.selinux = 'Enforcing';
        S.sel.fcontext = S.sel.fcontext.filter((f) => !f.spec.startsWith('/data/www'));
        sh('dnf install -y httpd', 'rm -rf /data/www', 'mkdir -p /data/www', 'echo "order notice page" > /data/www/index.html',
          `printf 'DocumentRoot "/data/www"\\n<Directory "/data/www">\\n    Require all granted\\n</Directory>\\n' > ${WEB_CONF}`, 'chmod -R 755 /data/www', 'systemctl enable --now httpd', 'systemctl restart httpd', 'curl -I localhost');
      },
      down: () => sh(`rm -f ${WEB_CONF}`, 'rm -rf /data/www', 'systemctl restart httpd'),
    },
    umask: {
      up: () => {
        const f = (content, mode, owner = 'deploy') => ({ type: 'file', content, mode, owner, mtime: now() });
        const dir = (mode, children = {}) => ({ type: 'dir', children, mode, owner: 'deploy', mtime: now() });
        sh('dnf install -y nginx', 'systemctl disable --now httpd', 'systemctl reset-failed');
        addUser({ name: 'deploy', uid: 1103, gid: 1103, home: '/home/deploy', shell: '/bin/bash', groups: ['deploy'] });
        const h = mkdirp(['home', 'deploy']); h.owner = 'deploy'; h.mode = '700';
        h.children['.bashrc'] = f('# .bashrc\nif [ -f /etc/bashrc ]; then\n\t. /etc/bashrc\nfi\n', '644');
        mkdirp(['usr', 'share', 'nginx', 'html']).children.shop = dir('755', {
          'index.html': f('<h1>Shop</h1>\n<a href="/event/">새해 이벤트</a>', '644'),
          img: dir('755', { 'logo.png': f('PNG logo', '644'), 'banner-2027.png': f('PNG new banner', '640') }),
          css: dir('755', { 'app.css': f('body{margin:0}', '644') }),
          event: dir('750', { 'index.html': f('<h1>새해 이벤트</h1>', '640') }),
        });
        mkdirp(['etc', 'profile.d']).children['hardening.sh'] = f('# 보안 점검 조치 (2026-12-18): 새 파일 기본 권한 제한\numask 027\n', '644', 'root');
        mkdirp(['etc', 'nginx', 'conf.d']).children['shop.conf'] = f(['server {', '    listen 80;', '    server_name shop.example.com;', '    root /usr/share/nginx/html/shop;', '    index index.html;', '}', ''].join('\n'), '644', 'root');
        sh('systemctl enable --now nginx', 'curl -sI localhost/img/banner-2027.png', 'curl -sI localhost/event/');
      },
      down: () => {
        sh('systemctl disable --now nginx', 'systemctl reset-failed');
        [['/usr/share/nginx/html', 'shop'], ['/etc/profile.d', 'hardening.sh'], ['/etc/nginx/conf.d', 'shop.conf'], ['/home', 'deploy']].forEach(([p, k]) => { const n = getNode(p); if (n?.children?.[k]) delete n.children[k]; });
        delUser('deploy');
      },
    },
    expire: {
      up: () => {
        const f = (content, mode, owner = 'root') => ({ type: 'file', content, mode, owner, mtime: now() });
        addUser({ name: 'batch', uid: 983, gid: 983, home: '/home/batch', shell: '/bin/bash', groups: ['batch'] });
        const h = mkdirp(['home', 'batch']); h.owner = 'batch'; h.mode = '700';
        const b = mkdirp(['home', 'batch', 'bin']); b.owner = 'batch';
        b.children['daily_report.sh'] = f('#!/bin/bash\n# 정산 리포트: 전날 거래를 모아 /data/report 에 CSV 로 만든다\n/opt/settle/bin/report --date yesterday --out /data/report\n', '750', 'batch');
        S.crontabs = S.crontabs || {};
        S.crontabs.batch = '# 정산 리포트 (매일 02:00)\n0 2 * * * /home/batch/bin/daily_report.sh >> /home/batch/report.log 2>&1';
        const defs = getNode('/etc/login.defs');
        if (defs) { S.incidentDefs = defs.content; defs.content = defs.content.replace(/^PASS_MAX_DAYS\s+\d+/m, 'PASS_MAX_DAYS\t90').replace(/^PASS_MIN_DAYS\s+\d+/m, 'PASS_MIN_DAYS\t1'); }
        const last = new Date(Date.now() - 91 * 86400000).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
        S.aging = S.aging || {};
        S.aging.batch = { last, max: '90', min: '1', warn: '7', inactive: '-1', expire: 'never' };
        const logDir = mkdirp(['var', 'log']);
        const stamp = (h2) => `${new Date(Date.now() - 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${h2}`;
        const add = (name, lines) => { const n = logDir.children[name] || (logDir.children[name] = f('', '600')); n.content = `${(n.content || '').replace(/\n*$/, '')}${n.content ? '\n' : ''}${lines.join('\n')}`; };
        add('cron', [`${stamp('01:01:01')} ${S.hostname} CROND[20311]: (root) CMD (run-parts /etc/cron.hourly)`, `${stamp('02:00:01')} ${S.hostname} crond[20402]: (batch) PAM ERROR (Authentication token is no longer valid; new one required)`, `${stamp('02:00:01')} ${S.hostname} crond[20402]: (batch) FAILED to authorize user with PAM (Authentication token is no longer valid; new one required)`]);
        add('secure', [`${stamp('02:00:01')} ${S.hostname} crond[20402]: pam_unix(crond:account): expired password for user batch (password aged)`]);
      },
      down: () => {
        delete S.crontabs?.batch; delete S.aging?.batch;
        const defs = getNode('/etc/login.defs'); if (defs && S.incidentDefs != null) defs.content = S.incidentDefs; delete S.incidentDefs;
        const home = getNode('/home'); if (home?.children?.batch) delete home.children.batch;
        delUser('batch');
      },
    },
    inode: {
      up: () => {
        const f = (content, mode, owner = 'root') => ({ type: 'file', content, mode, owner, mtime: now() });
        addUser({ name: 'notifier', uid: 984, gid: 984, home: '/opt/notifier', shell: '/sbin/nologin', groups: ['notifier'] });
        mkdirp(['opt', 'notifier', 'bin']).children.notifier = f('#!/bin/bash\n# 알림 발송기: 보낼 알림을 큐 폴더에 파일 하나씩 만든다\nexec /opt/notifier/bin/notifier.jar\n', '755');
        const q = mkdirp(['var', 'spool', 'notifier', 'queue']);
        q.owner = 'notifier'; q.group = 'notifier'; q.mode = '750';
        mkdirp(['var', 'spool', 'notifier']).owner = 'notifier';
        for (let i = 1; i <= 5; i++) q.children[`msg-20270102-${String(880000 + i).padStart(7, '0')}.json`] = f('{"to":"user@example.com","sent":true}', '640', 'notifier');
        S.inodeFake = '/var/spool/notifier/queue';
        q.fakeFiles = 1;
        q.fakeFiles = +(plain(runLine('df -i /').lines[1] || '').trim().split(/\s+/)[3] || 0) + 1; // 남은 inode 를 다 채운다
        const unit = ['[Unit]', 'Description=Notifier', '', '[Service]', 'User=notifier', 'ExecStart=/opt/notifier/bin/notifier', '', '[Install]', 'WantedBy=multi-user.target', ''].join('\n');
        mkdirp(['etc', 'systemd', 'system']).children['notifier.service'] = f(unit, '644');
        S.services.notifier = { active: true, enabled: true, custom: true, pkg: 'systemd', src: unit, desc: 'Notifier', exec: '/opt/notifier/bin/notifier', user: 'notifier', pid: 4520, since: Date.now() - 86400000 };
        log('notifier[4520]', '03:12:44 ERROR failed to enqueue: /var/spool/notifier/queue/msg-20270102-0880006.json: No space left on device');
        log('notifier[4520]', '03:12:45 ERROR failed to enqueue: /var/spool/notifier/queue/msg-20270102-0880007.json: No space left on device');
      },
      down: () => {
        sh('systemctl stop notifier');
        delete S.services.notifier; delete S.inodeFake;
        [['/etc/systemd/system', 'notifier.service'], ['/opt', 'notifier'], ['/var/spool', 'notifier'], ['/etc/cron.d', 'notifier-clean']].forEach(([p, k]) => { const n = getNode(p); if (n?.children?.[k]) delete n.children[k]; });
        delUser('notifier');
      },
    },
    proxy: {
      up: () => {
        const f = (content, mode, owner = 'root') => ({ type: 'file', content, mode, owner, mtime: now() });
        sh('dnf install -y nginx', 'systemctl disable --now httpd', 'systemctl reset-failed');
        addUser({ name: 'api', uid: 987, gid: 987, home: '/opt/api', shell: '/sbin/nologin', groups: ['api'] });
        mkdirp(['opt', 'api']).children['run.sh'] = f('#!/bin/bash\nexec java -jar /opt/api/api.jar --server.port=8080\n', '755');
        const unit = ['[Unit]', 'Description=Shop API', 'After=network.target', '', '[Service]', 'User=api', 'ExecStart=/opt/api/run.sh', '', '[Install]', 'WantedBy=multi-user.target', ''].join('\n');
        mkdirp(['etc', 'systemd', 'system']).children['api.service'] = f(unit, '644');
        S.services.api = { active: true, enabled: true, custom: true, pkg: 'systemd', src: unit, desc: 'Shop API', exec: '/opt/api/run.sh', user: 'api', port: 8080, pid: 4410, since: Date.now() - 3600000, body: '{"status":"UP","service":"shop-api"}' };
        mkdirp(['etc', 'nginx', 'conf.d']).children['shop.conf'] = f(['# 인터넷 예제 그대로 (어제 추가)', 'server {', '    listen 80;', '    server_name shop.example.com;', '', '    location / {', '        proxy_pass http://127.0.0.1:8080;', '        proxy_set_header Host $host;', '        proxy_set_header X-Real-IP $remote_addr;', '    }', '}', ''].join('\n'), '644');
        S.incidentSel = JSON.stringify({ mode: S.selinux, b: S.sel?.bools?.httpd_can_network_connect, p: S.sel?.boolsP?.httpd_can_network_connect });
        S.selinux = 'Enforcing'; S.sel.bools.httpd_can_network_connect = false; S.sel.boolsP.httpd_can_network_connect = false;
        sh('systemctl enable --now nginx', 'curl -s localhost');
      },
      down: () => {
        sh('systemctl disable --now nginx', 'systemctl reset-failed');
        delete S.services.api;
        [['/etc/systemd/system', 'api.service'], ['/opt', 'api'], ['/etc/nginx/conf.d', 'shop.conf']].forEach(([p, k]) => { const n = getNode(p); if (n?.children?.[k]) delete n.children[k]; });
        if (S.incidentSel) { const o = JSON.parse(S.incidentSel); S.selinux = o.mode; S.sel.bools.httpd_can_network_connect = !!o.b; S.sel.boolsP.httpd_can_network_connect = !!o.p; delete S.incidentSel; }
        delUser('api');
      },
    },
    sshkey: {
      up: () => {
        addUser({ name: 'deploy', uid: 1102, gid: 1102, home: '/home/deploy', shell: '/bin/bash', groups: ['deploy'] });
        const { pub, priv } = makeKeyPair('deploy@build01');
        const f = (content, mode, owner, extra = {}) => ({ type: 'file', content, mode, owner, mtime: now(), ...extra });
        const home = mkdirp(['home', 'deploy']); home.owner = 'deploy'; home.mode = '775';
        home.children = { '.bash_profile': f('# .bash_profile\n', '644', 'deploy'), app: { type: 'dir', mode: '755', owner: 'deploy', mtime: now(), children: {} },
          '.ssh': { type: 'dir', mode: '755', owner: 'root', mtime: now(), children: { authorized_keys: f(`${pub}\n`, '666', 'root') } } };
        const root = getNode('/root');
        root.children.deploy_key = f(priv, '600', 'root', { keyPub: pub });
        root.children['deploy_key.pub'] = f(`${pub}\n`, '644', 'root', { keyPub: pub });
        S.incidentSshCfg = getNode('/etc/ssh/sshd_config')?.content ?? null;
        log('sshd[3390]', 'Authentication refused: bad ownership or modes for directory /home/deploy');
      },
      down: () => {
        const h = getNode('/home'); if (h?.children.deploy) delete h.children.deploy;
        const r = getNode('/root'); ['deploy_key', 'deploy_key.pub'].forEach((k) => { if (r?.children[k]) delete r.children[k]; });
        if (S.incidentSshCfg != null && getNode('/etc/ssh/sshd_config')) getNode('/etc/ssh/sshd_config').content = S.incidentSshCfg;
        delete S.incidentSshCfg;
        delUser('deploy');
      },
    },
    journal: {
      up: () => {
        const MiB = 1048576; const ID = '4f1c2a9b7e3d4c58a6b0d2e9f8c7b6a5';
        const jc = getNode('/etc/systemd/journald.conf');
        S.incidentJournal = JSON.stringify({ conf: jc ? jc.content : null });
        if (jc) jc.content = jc.content.replace('#SystemMaxUse=', '# 장애 분석용으로 로그를 오래 남기려고 올림 (2026-03 작업)\nSystemMaxUse=40G');
        const d = mkdirp(['var', 'log', 'journal', ID]); d.children = {};
        // 남은 공간을 96% 까지 채운다 (df / 의 1K 블록 기준)
        const row = runLine('df /').lines.map(plain).find((l) => /rl-root/.test(l)) || '';
        const [, sizeK, usedK] = row.trim().split(/\s+/).map(Number);
        let fill = Math.max(2048 * MiB, Math.round((sizeK * 0.96 - usedK) * 1024));
        const f = (size, jAge) => ({ type: 'file', content: '', mode: '640', owner: 'root', group: 'systemd-journal', mtime: now(), size, jAge });
        d.children['system.journal'] = f(96 * MiB, 0); d.children['user-1000.journal'] = f(8 * MiB, 0);
        fill -= 104 * MiB;
        const n = Math.ceil(fill / (256 * MiB));
        for (let i = 0; i < n; i++) {
          const age = Math.round(((n - i) / n) * 330) + 1;
          d.children[`system@b2e1c6f0a9d84e7c9f31a2b4c5d6e7f8-${(0x1a000 + i * 0x3c1).toString(16).padStart(16, '0')}-000${(0x5f0000000000 + i * 0x10000000).toString(16)}.journal`] = f(Math.min(256 * MiB, fill - i * 256 * MiB), age);
        }
        S.incidentJournalT = Date.now();
        log('kernel', 'XFS (dm-0): space usage 95% on /');
      },
      down: () => {
        const j = getNode('/var/log/journal'); if (j) delete getNode('/var/log').children.journal;
        if (S.incidentJournal) { const o = JSON.parse(S.incidentJournal); const jc = getNode('/etc/systemd/journald.conf'); if (jc && o.conf != null) jc.content = o.conf; delete S.incidentJournal; }
        delete S.incidentJournalT;
      },
    },
    repo: {
      up: () => {
        const d = getNode('/etc/yum.repos.d');
        S.incidentRepo = JSON.stringify({ files: d ? d.children : {}, off: S.repoOff || [], had: S.installed.includes('tcpdump') });
        if (S.installed.includes('tcpdump')) sh('dnf remove -y tcpdump');
        S.offline = true;
        log('dnf[2210]', "Curl error (6): Couldn't resolve host name for https://mirrors.rockylinux.org/mirrorlist?arch=x86_64&repo=BaseOS-9 [Could not resolve host: mirrors.rockylinux.org]");
      },
      down: () => {
        S.offline = false;
        if (S.incidentRepo) {
          const o = JSON.parse(S.incidentRepo); const d = getNode('/etc/yum.repos.d');
          if (d) d.children = o.files; S.repoOff = o.off;
          if (!o.had && S.installed.includes('tcpdump')) sh('dnf remove -y tcpdump');
          delete S.incidentRepo;
        }
        if ((S.mounts || []).some((m) => m.target === '/mnt/iso')) sh('umount /mnt/iso');
      },
    },
    port: {
      up: () => {
        sh('dnf install -y nginx httpd', 'systemctl disable --now nginx httpd', 'systemctl reset-failed');
        const html = mkdirp(['usr', 'share', 'nginx', 'html']); S.incidentNginxIndex = html.children['index.html']?.content ?? null;
        html.children['index.html'] = { type: 'file', content: '<h1>example shop</h1>\n<p>봄 맞이 할인 중</p>', mode: '644', owner: 'root', mtime: now() };
        sh('systemctl enable nginx', 'systemctl enable --now httpd', 'systemctl start nginx');
        S.services.nginx.since = S.services.httpd.since = Date.now() - 9 * 3600000;
      },
      down: () => {
        sh('systemctl disable --now nginx httpd', 'systemctl reset-failed');
        const idx = getNode('/usr/share/nginx/html/index.html'); if (idx && S.incidentNginxIndex != null) idx.content = S.incidentNginxIndex;
        delete S.incidentNginxIndex;
      },
    },
    sudo: {
      up: () => {
        addUser({ name: 'deploy', uid: 1101, gid: 1101, home: '/home/deploy', shell: '/bin/bash', groups: ['deploy'] });
        S.incidentSudoers = getNode('/etc/sudoers')?.content ?? null;
        mkdirp(['etc', 'sudoers.d']).children.deploy = { type: 'file', content: '# 배포 계정: shopapi 재시작만 (어제 추가)\ndeploy ALL=(ALL) NOPASSWD /usr/bin/systemctl restart shopapi\n', mode: '644', owner: 'root', mtime: now() };
        log('sudo[4410]', '>>> /etc/sudoers.d/deploy: syntax error near line 2 <<<');
        log('sudo[4410]', 'ops1 : parse error in /etc/sudoers.d/deploy near line 2 ; TTY=pts/1 ; PWD=/home/ops1 ; USER=root');
      },
      down: () => {
        const d = getNode('/etc/sudoers.d'); if (d?.children?.deploy) delete d.children.deploy;
        if (S.incidentSudoers != null && getNode('/etc/sudoers')) getNode('/etc/sudoers').content = S.incidentSudoers;
        delete S.incidentSudoers;
        delUser('deploy');
      },
    },
    nofile: {
      up: () => {
        const f = (content, mode, owner = 'root') => ({ type: 'file', content, mode, owner, mtime: now() });
        addUser({ name: 'gw', uid: 986, gid: 986, home: '/opt/gateway', shell: '/sbin/nologin', groups: ['gw'] });
        mkdirp(['opt', 'gateway', 'bin']).children.gateway = f('#!/bin/bash\n# API 게이트웨이 (연습용)\nexec java -jar /opt/gateway/gateway.jar', '755');
        const sec = mkdirp(['etc', 'security']);
        S.incidentLimits = sec.children['limits.conf'] ? sec.children['limits.conf'].content : null;
        sec.children['limits.conf'] = f(`${S.incidentLimits ?? '# /etc/security/limits.conf\n#<domain>      <type>  <item>         <value>\n'}\n# 게이트웨이 Too many open files 대응 (어제 추가)\ngw              soft    nofile          65535\ngw              hard    nofile          65535\n`, '644');
        const unit = ['[Unit]', 'Description=API Gateway', 'After=network.target', '', '[Service]', 'User=gw', 'ExecStart=/opt/gateway/bin/gateway', 'Restart=on-failure', '', '[Install]', 'WantedBy=multi-user.target', ''].join('\n');
        mkdirp(['etc', 'systemd', 'system']).children['gateway.service'] = f(unit, '644');
        S.services.gateway = { active: false, enabled: true, custom: true, pkg: 'systemd', src: unit, desc: 'API Gateway', exec: '/opt/gateway/bin/gateway', user: 'gw', nofile: null, needNofile: 65535, failCode: '1/FAILURE', failed: true };
        ['12:01:13', '12:02:40', '12:03:05'].forEach((t) => log('gateway[5120]', `${t} WARN  accept4 failed: java.io.IOException: Too many open files`));
        log('gateway[5120]', 'Exception in thread "main" java.io.IOException: Too many open files');
        log('systemd[1]', 'gateway.service: Main process exited, code=exited, status=1/FAILURE');
        log('systemd[1]', "gateway.service: Failed with result 'exit-code'.");
      },
      down: () => {
        delete S.services.gateway;
        [['/opt', 'gateway'], ['/etc/systemd/system', 'gateway.service'], ['/etc/systemd/system', 'gateway.service.d']].forEach(([p, k]) => { const n = getNode(p); if (n?.children?.[k]) delete n.children[k]; });
        const sec = getNode('/etc/security'); if (sec) { if (S.incidentLimits != null) sec.children['limits.conf'].content = S.incidentLimits; else delete sec.children['limits.conf']; }
        delete S.incidentLimits;
        delUser('gw');
      },
    },
    lvm: {
      up: () => {
        // 빈 디스크 sdb·sdc 가 필요하다. 다른 연습으로 써 버렸을 수 있어 LVM·마운트·fstab 을 통째로 저장했다가 되돌린다.
        S.incidentLvm = JSON.stringify({ lvm: S.lvm, mounts: S.mounts, fstab: getNode('/etc/fstab').content });
        // ops.js 가 S.lvm 객체를 붙잡고 있으므로 바꿔 끼우지 않고 안을 채운다
        const fill = (o) => { S.lvm.disks = o.disks; S.lvm.vgs = o.vgs; };
        fill({ disks: { sdb: { size: 20480, pv: false, fs: null }, sdc: { size: 10240, pv: false, fs: null } }, vgs: {} });
        S.mounts = (S.mounts || []).filter((m) => !/^\/dev\/(sd[bc]|mapper|[a-z]+vg)/.test(m.src || ''));
        sh('pvcreate /dev/sdb', 'vgcreate datavg /dev/sdb', 'lvcreate -n data -l 100%FREE datavg', 'mkfs.xfs /dev/datavg/data', 'mkdir -p /data/upload', 'mount /dev/datavg/data /data',
          "echo '/dev/mapper/datavg-data /data xfs defaults 0 0' >> /etc/fstab", 'mkdir -p /data/upload/2026', "echo '(연습용 자료)' > /data/upload/2026/report-12.pdf");
        const lv = S.lvm.vgs.datavg?.lvs?.data; if (lv) lv.fsUsed = lv.fsSize - 12;
        log('kernel', 'XFS (dm-2): Filesystem has run out of space');
      },
      down: () => {
        sh('umount /data');
        if (S.incidentLvm) { const o = JSON.parse(S.incidentLvm); S.lvm.disks = o.lvm.disks; S.lvm.vgs = o.lvm.vgs; S.mounts = o.mounts; getNode('/etc/fstab').content = o.fstab; delete S.incidentLvm; }
        const root = getNode('/'); if (root?.children.data) delete root.children.data;
      },
    },
    cert: {
      up: () => {
        sh('dnf install -y httpd mod_ssl', 'echo "example shop" > /var/www/html/index.html', `rm -f ${WEB_CONF}`, 'systemctl enable --now httpd');
        const day = 86400000; const t0 = Date.now() + (S.clockSkew || 0) * 1000;
        const f = (content, mode = '644') => ({ type: 'file', content, mode, owner: 'root', mtime: now() });
        const san = ['www.example.com', 'example.com'];
        const oldCrt = makeCert({ cn: 'www.example.com', san, nb: t0 - 366 * day, na: t0 - Math.round(0.4 * day), key: 'www-2026' });
        const newCrt = makeCert({ cn: 'www.example.com', san, nb: t0 - 6 * day, na: t0 + 359 * day, key: 'www-2027' });
        const certs = getParts(['etc', 'pki', 'tls', 'certs']) || mkdirp(['etc', 'pki', 'tls', 'certs']);
        const priv = getParts(['etc', 'pki', 'tls', 'private']) || mkdirp(['etc', 'pki', 'tls', 'private']);
        certs.children['www.example.com.crt'] = f(oldCrt);
        priv.children['www.example.com.key'] = f(makeKey('www-2026'), '600');
        mkdirp(['root', 'renew']).children = {
          'www.example.com.crt': f(newCrt),
          'www.example.com.key': f(makeKey('www-2027'), '600'),
          'www.example.com.csr': f(makeCsr({ cn: 'www.example.com', san, key: 'www-2027' })),
        };
        getParts(['etc', 'httpd', 'conf.d']).children['ssl.conf'] = f(['Listen 443 https', '', '<VirtualHost _default_:443>', '    ServerName www.example.com', '    SSLEngine on', '    SSLCertificateFile /etc/pki/tls/certs/www.example.com.crt', '    SSLCertificateKeyFile /etc/pki/tls/private/www.example.com.key', '</VirtualHost>', ''].join('\n'));
        const hosts = getNode('/etc/hosts'); S.incidentHosts = hosts.content; hosts.content = `${hosts.content.replace(/\n*$/, '')}\n127.0.0.1   www.example.com example.com\n`;
        sh('systemctl restart httpd');
      },
      down: () => {
        const conf = getNode('/etc/httpd/conf.d'); if (conf?.children['ssl.conf']) delete conf.children['ssl.conf'];
        ['/etc/pki/tls/certs', '/etc/pki/tls/private'].forEach((p) => { const d = getNode(p); Object.keys(d?.children || {}).filter((k) => k.startsWith('www.example.com')).forEach((k) => delete d.children[k]); });
        const root = getNode('/root'); if (root?.children.renew) delete root.children.renew;
        if (S.incidentHosts != null) { getNode('/etc/hosts').content = S.incidentHosts; delete S.incidentHosts; }
        sh('systemctl reset-failed', 'systemctl restart httpd');
      },
    },
    perm: {
      up: () => {
        const f = (content, mode, owner) => ({ type: 'file', content, mode, owner, mtime: now() });
        const d = (children, mode, owner) => ({ type: 'dir', children, mode, owner, mtime: now() });
        addUser({ name: 'shop', uid: 985, gid: 985, home: '/opt/shopapi', shell: '/sbin/nologin', groups: ['shop'] });
        mkdirp(['opt']).children.shopapi = d({ bin: d({ shopapi: f('#!/bin/bash\n# 쇼핑 API (연습용)\nexec java -jar /opt/shopapi/shopapi.jar', '755', 'root') }, '755', 'root'), 'shopapi.jar': f('(jar, 연습용)', '644', 'root') }, '755', 'root');
        mkdirp(['var', 'log']).children.shopapi = d({
          'app.log': f('2027-01-01 23:41:07 INFO  Started ShopApi in 4.2 seconds (run by root)', '644', 'root'),
          'app.log.1': f('2026-12-31 09:00:02 INFO  Started ShopApi in 4.0 seconds', '644', 'shop'),
        }, '755', 'shop');
        mkdirp(['var', 'lib']).children.shopapi = d({ cache: d({ 'index.bin': f('(캐시, 연습용)', '644', 'root') }, '755', 'root') }, '755', 'shop');
        const unit = ['[Unit]', 'Description=Shop API', 'After=network.target', '', '[Service]', 'User=shop', 'ExecStart=/opt/shopapi/bin/shopapi', 'Restart=on-failure', '', '[Install]', 'WantedBy=multi-user.target', ''].join('\n');
        mkdirp(['etc', 'systemd', 'system']).children['shopapi.service'] = f(unit, '644', 'root');
        S.services.shopapi = { active: false, enabled: true, custom: true, pkg: 'systemd', src: unit, desc: 'Shop API', exec: '/opt/shopapi/bin/shopapi', user: 'shop', failCode: '1/FAILURE', failed: true, writes: ['/var/log/shopapi/app.log', '/var/lib/shopapi/cache'] };
        log('shopapi[4122]', 'Exception in thread "main" java.io.FileNotFoundException: /var/log/shopapi/app.log (Permission denied)');
        log('systemd[1]', 'shopapi.service: Main process exited, code=exited, status=1/FAILURE');
        log('systemd[1]', "shopapi.service: Failed with result 'exit-code'.");
      },
      down: () => {
        delete S.services.shopapi;
        [['/opt', 'shopapi'], ['/var/log', 'shopapi'], ['/var/lib', 'shopapi'], ['/etc/systemd/system', 'shopapi.service']].forEach(([p, k]) => { const n = getNode(p); if (n?.children?.[k]) delete n.children[k]; });
        delUser('shop');
      },
    },
    cron: {
      up: () => {
        const CRON = '30 2 * * * /opt/backup/backup.sh >> /var/log/backup.log 2>&1';
        const f = (content, mode = '644') => ({ type: 'file', content, mode, owner: 'root', mtime: now() });
        mkdirp(['opt', 'backup']).children['backup.sh'] = f(['#!/bin/bash', '# 매일 백업 (연습용, 협력사 수정본)', 'mkdir -p /backup', 'touch /backup/db-$(date +%F).sql.gz', 'echo "backup done $(date +%F)"', ''].join('\r\n'), '755');
        if (!S.crontabs) S.crontabs = {};
        S.incidentCron = S.crontabs.root ?? null;
        S.crontabs.root = [S.crontabs.root, CRON].filter(Boolean).join('\n');
        const days = [3, 2, 1].map((d) => new Date(Date.now() - d * 86400000 + 9 * 3600000).toISOString().slice(5, 10));
        const mon = (md) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+md.slice(0, 2) - 1] + ' ' + String(+md.slice(3)).padStart(2);
        const logDir = mkdirp(['var', 'log']);
        S.incidentCronLog = logDir.children.cron ? logDir.children.cron.content : null;
        logDir.children.cron = f([...(S.incidentCronLog ? [S.incidentCronLog] : []), ...days.flatMap((md, i) => [`${mon(md)} 02:01:01 rocky CROND[${40100 + i * 311}]: (root) CMD (run-parts /etc/cron.hourly)`, `${mon(md)} 02:30:01 rocky CROND[${40122 + i * 311}]: (root) CMD (/opt/backup/backup.sh >> /var/log/backup.log 2>&1)`])].join('\n'), '600');
        logDir.children['backup.log'] = f([...['2026-12-27', '2026-12-28', '2026-12-29'].map((d) => `backup done ${d}`), ...days.map(() => '/bin/sh: /opt/backup/backup.sh: /bin/bash^M: bad interpreter: No such file or directory')].join('\n'));
        mkdirp(['backup']).children = { 'db-2026-12-29.sql.gz': f('(압축된 백업, 연습용)') };
      },
      down: () => {
        if (S.crontabs) { if (S.incidentCron) S.crontabs.root = S.incidentCron; else delete S.crontabs.root; }
        delete S.incidentCron;
        const opt = getNode('/opt'); if (opt?.children.backup) delete opt.children.backup;
        const logDir = getNode('/var/log');
        if (logDir) { if (S.incidentCronLog) logDir.children.cron.content = S.incidentCronLog; else delete logDir.children.cron; delete logDir.children['backup.log']; }
        delete S.incidentCronLog;
        const root = getNode('/'); if (root?.children.backup) delete root.children.backup;
      },
    },
    oom: {
      up: () => {
        mkdirp(['opt', 'report', 'bin']).children.reportd = { type: 'file', content: '#!/bin/bash\n# 보고서 배치 (연습용)', mode: '755', owner: 'root', mtime: now() };
        S.services.reportd = { active: false, enabled: true, pkg: 'bash', desc: 'Nightly Report Batch', pid: 3821, user: 'root', exec: '/opt/report/bin/reportd --heap 3g', failCode: '9/KILL', failResult: 'oom-kill', failed: true };
        const n = getNode('/etc/fstab'); S.incidentFstab = n.content; n.content = n.content.replace(/^(\/dev\/mapper\/rl-swap\s)/m, '#$1');
        S.noPartSwap = true; S.swaps = [];
        log('kernel', 'java invoked oom-killer: gfp_mask=0x140cca(GFP_HIGHUSER_MOVABLE|__GFP_COMP), order=0, oom_score_adj=0');
        log('kernel', 'Free swap  = 0kB');
        log('kernel', 'Total swap = 0kB');
        log('kernel', 'Out of memory: Killed process 3821 (java) total-vm:6212744kB, anon-rss:3489120kB, file-rss:0kB, shmem-rss:0kB, UID:0 pgtables:7248kB oom_score_adj:0');
        log('systemd[1]', 'reportd.service: A process of this unit has been killed by the OOM killer.');
        log('systemd[1]', 'reportd.service: Main process exited, code=killed, status=9/KILL');
        log('systemd[1]', "reportd.service: Failed with result 'oom-kill'.");
      },
      down: () => {
        delete S.services.reportd;
        const opt = getNode('/opt'); if (opt?.children.report) delete opt.children.report;
        const n = getNode('/etc/fstab'); if (S.incidentFstab != null) n.content = S.incidentFstab; delete S.incidentFstab;
        S.noPartSwap = false;
      },
    },
    ssh: {
      up: () => {
        sh("sed -i 's/^#\\?Port .*/Port 2222/' /etc/ssh/sshd_config", 'semanage port -d -t ssh_port_t -p tcp 2222', 'firewall-cmd --remove-port=2222/tcp', 'firewall-cmd --permanent --remove-port=2222/tcp', 'systemctl restart sshd');
      },
      down: () => sh("sed -i 's/^Port .*/#Port 22/' /etc/ssh/sshd_config", 'semanage port -d -t ssh_port_t -p tcp 2222', 'firewall-cmd --remove-port=2222/tcp', 'firewall-cmd --permanent --remove-port=2222/tcp', 'systemctl reset-failed', 'systemctl restart sshd'),
    },
    conf: {
      up: () => {
        sh('dnf install -y httpd', 'echo "order notice page" > /var/www/html/index.html', `rm -f ${WEB_CONF}`, 'systemctl enable --now httpd',
          `printf '# 도메인 이름 추가 (어제 변경)\\nServerName www.example.com\\nServerAdmin webmaster@example.com\\nDocumentRooot "/var/www/html"\\n' > ${SITE_CONF}`, 'systemctl restart httpd');
      },
      down: () => sh(`rm -f ${SITE_CONF}`, 'systemctl reset-failed', 'systemctl restart httpd'),
    },
    lock: {
      up: () => {
        if (!S.users.some((u) => u.name === 'deploy')) { sh('useradd deploy'); S.incidentMadeUser = true; }
        S.fail.deploy = [0, 1, 2, 3, 4, 5].map((k) => [`2027-01-01 02:1${k}:0${k}`, '192.0.2.77']);
        S.locked.deploy = true;
        log('sshd[2210]', 'pam_faillock(sshd:auth): Consecutive login failures for user deploy account temporarily locked');
        log('sshd[2210]', 'Failed password for deploy from 192.0.2.77 port 51022 ssh2');
        log('sshd[2214]', 'User deploy not allowed because account is locked');
      },
      down: () => { delete S.fail.deploy; delete S.locked.deploy; if (S.incidentMadeUser) { sh('userdel -r deploy'); delete S.incidentMadeUser; } },
    },
    fstab: {
      up: () => { const n = fstabNode(); S.incidentFstab = n.content; n.content = `${n.content.replace(/\n*$/, '\n')}${FSTAB_BAD.join('\n')}\n`; },
      down: () => { const n = fstabNode(); if (S.incidentFstab != null) n.content = S.incidentFstab; delete S.incidentFstab; },
    },
  };
  const ACTIVE = { dns: () => !!S.dnsDemo, disk: () => !!S.diskDemo, net: () => !!S.netDemo, ntp: () => !!S.ntp?.demo, slow: () => !!S.perfDemo };
  // 켜져 있는 연습만 멈춘다 (ntp-demo stop 은 chrony.conf 를 기본값으로 되돌리므로)
  const stopDemo = (name) => {
    if (SETUP[name]) { if (S.incident?.name === name) { try { SETUP[name].down(); } catch { /* 이미 치움 */ } } return; }
    if (!ACTIVE[name]()) return;
    try { C[SCENARIOS[name].demo](['stop']); } catch { /* 이미 멈춤 */ }
  };

  /** 해결 여부와 덧붙일 말 */
  const EXAM_N = 3;
  const stamp = () => { const d = new Date(Date.now() + 9 * 3600 * 1000); return d.toISOString().slice(0, 16).replace('T', ' '); };
  // 확인만 하는 명령 (보고서에서 '확인' 과 '조치' 를 나눈다)
  const LOOK = /^(sudo\s+)?(cat|ls|ll|grep|egrep|df|du|free|ss|netstat|ip|journalctl|dmesg|dig|host|nslookup|getent|ping|curl|tail|head|less|more|wc|top|uptime|ps|pidstat|vmstat|iostat|id|lsof|lsblk|blkid|timedatectl|chronyc|ausearch|sealert|stat|which|type|history|clear|pwd|cd|echo \$|awk|sort|uniq|find|tree)(\s|$)|^(sudo\s+)?(systemctl\s+(status|is-active|is-enabled|--failed|list-units|cat)|firewall-cmd\s+(--list|--state|--get|--query)|nmcli\s+(con(nection)?\s+show|dev(ice)?(\s+status)?\s*$|-g)|semanage\s+\S+\s+-l|httpd\s+-t|apachectl\s+(configtest|-t)|sshd\s+-[tT]|visudo\s+-c|findmnt|swapon\s+(--show|-s)\s*$|passwd\s+-S|faillock\s+--user\s+\S+\s*$|incident)/;
  const report = (i) => {
    const sc = SCENARIOS[i.name];
    const cmds = (i.cmds || S.history.slice(i.hist0)).flatMap((l) => l.split(/\s*(?:;|&&)\s*/)).map((l) => l.trim())
      .filter((l) => l && !/^(sudo\s+)?(incident|clear|history)(\s|$)|^sudo\s+-i$|^exit$/.test(l));
    const uniq = (xs) => [...new Set(xs)];
    const looked = uniq(cmds.filter((c) => LOOK.test(c))).slice(0, 8);
    const did = uniq(cmds.filter((c) => !LOOK.test(c))).slice(0, 10);
    const quote = (sc.ticket.find((l) => l.startsWith('"')) || sc.ticket[1] || '').replace(/^"|"$/g, '');
    return [
      '========== 장애 처리 보고서 ==========',
      `제목      : ${sc.title}`,
      `대상      : ${S.hostname}`,
      `접수 시각 : ${i.at0}`,
      `조치 완료 : ${i.at1 || stamp()} (걸린 시간 ${fmt(i.took ?? Date.now() - i.start)}, 힌트 ${i.hints}개)`,
      '',
      '1. 증상', `   ${quote}`,
      '2. 원인', `   ${sc.report.cause}`,
      '3. 확인한 내용', ...(looked.length ? looked.map((c) => `   - ${c}`) : ['   (기록 없음)']),
      '4. 조치 내용', ...(did.length ? did.map((c) => `   - ${c}`) : ['   (기록 없음)']),
      '5. 재발 방지', `   ${sc.report.prevent}`,
      '======================================',
      { t: '(파일로 남기려면 incident report > /root/report.txt · 실제 보고서에는 영향 범위와 연락한 사람도 적습니다)', c: 'dim' },
    ];
  };
  // 상황 하나 준비하기 (다른 상황은 치운다). 실패하면 오류 결과
  const begin = (name) => {
    Object.keys(SCENARIOS).forEach((k) => stopDemo(k));
    if (SETUP[name]) SETUP[name].up();
    else { const r = C[SCENARIOS[name].demo](['start']); if (r.code) return r; }
    S.incident = { name, start: Date.now(), hints: 0, done: false, hist0: S.history.length, at0: stamp() };
    return null;
  };
  const judge = (name) => {
    if (name === 'dns') {
      const q = dns.query('repo.corp.example');
      if (!q.ip) {
        const h = dns.lookup('repo.corp.example');
        return { ok: false, why: h.hosts ? '/etc/hosts 에 적어 이 이름 하나만 맞췄어요. 다른 내부 이름(ntp, db01 등)은 여전히 안 풀립니다. DNS 서버 설정을 고치세요.' : `DNS 로 아직 안 풀려요 (${q.error === 'TIMEOUT' ? '지금 DNS 서버에 닿지 않음' : '찾을 수 없음'}).` };
      }
      const con = (S.net?.cons || []).find((c) => c.active && !c.controller && c.type === 'ethernet');
      if (!con || !(con.dns || '').split(',').includes('192.0.2.53')) return { ok: false, why: '지금은 풀리지만 /etc/resolv.conf 만 고쳤어요. nmcli con up 이나 재부팅 때 NetworkManager 가 연결 설정(ipv4.dns)으로 다시 써서 되돌아갑니다.' };
      const notes = [];
      if (q.skipped > 0) notes.push('닿지 않는 외부 DNS 가 앞에 남아 있어 이름을 풀 때마다 몇 초씩 기다립니다. 폐쇄망에서는 빼세요.');
      if (!(con.search || '').split(',').includes('corp.example')) notes.push('ipv4.dns-search corp.example 을 넣으면 repo 처럼 짧은 이름도 풀립니다.');
      return { ok: true, note: notes.join(' ') || '연결 설정에 넣어서 재부팅해도 유지되고, 짧은 이름도 풀립니다.' };
    }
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
    if (name === 'web') {
      if (S.selinux !== 'Enforcing') return { ok: false, why: `SELinux 가 ${S.selinux} 입니다. 끄거나 Permissive 로 두는 것은 해결로 치지 않아요 (setenforce 1 로 되돌리고 원인을 고치세요).` };
      const first = plain(runLine('curl -I localhost').lines[0] || '');
      if (!/ 200 /.test(first)) return { ok: false, why: `아직 ${first || '응답 없음'} 입니다.` };
      const rule = S.sel.fcontext.some((f) => f.spec.startsWith('/data/www') && f.type === 'httpd_sys_content_t');
      return { ok: true, note: rule ? 'semanage fcontext 로 규칙까지 남겨서 restorecon 이나 전체 재라벨 뒤에도 유지됩니다.' : '주의: 규칙 없이 chcon 으로만 바꿨다면 restorecon 이나 전체 재라벨 때 되돌아갑니다. semanage fcontext 로 규칙을 남기세요.' };
    }
    if (name === 'umask') {
      const code = (p) => (plain(runLine(`curl -sI localhost${p}`).lines[0] || '').match(/ (\d{3}) /) || [])[1];
      for (const p of ['/', '/img/logo.png', '/img/banner-2027.png', '/event/']) { const c = code(p); if (c !== '200') return { ok: false, why: `curl -I localhost${p} 가 아직 ${c || '응답 없음'} 이에요.` }; }
      if (!/^\s*umask\s+0?27\b/m.test(getNode('/etc/profile.d/hardening.sh')?.content || '')) return { ok: false, why: '/etc/profile.d/hardening.sh 의 umask 027 을 지우거나 바꿨어요. 보안 조치는 전체에 그대로 두고, 배포 계정이나 웹 폴더만 따로 맞춥니다.' };
      // 다음 배포 흉내: deploy 가 로그인해 새 폴더와 파일을 만든다
      const files = ['/etc/profile', '/etc/bashrc', ...Object.keys(getNode('/etc/profile.d')?.children || {}).filter((k) => k.endsWith('.sh')).sort().map((k) => `/etc/profile.d/${k}`), '/home/deploy/.bash_profile', '/home/deploy/.bashrc'];
      let um = '022';
      files.forEach((p) => (getNode(p)?.content || '').split('\n').forEach((l) => { const m = l.match(/^\s*umask\s+([0-7]{3,4})\s*(#.*)?$/); if (m) um = m[1].slice(-3); }));
      const mode = (base) => base.split('').map((d, i) => String(+d & ~+um[i])).join('');
      const img = getNode('/usr/share/nginx/html/shop/img');
      if (!img) return { ok: false, why: 'img 폴더가 없어졌어요.' };
      const shop = getNode('/usr/share/nginx/html/shop');
      const inherit = (p) => (p.setgid ? { group: p.group || p.owner } : {});
      shop.children['next-release'] = { type: 'dir', children: {}, mode: mode('777'), owner: 'deploy', ...inherit(shop), ...(shop.setgid ? { setgid: true } : {}), mtime: now() };
      shop.children['next-release'].children['index.html'] = { type: 'file', content: 'next', mode: mode('666'), owner: 'deploy', ...inherit(shop.children['next-release']), mtime: now() };
      img.children['next-test.png'] = { type: 'file', content: 'PNG', mode: mode('666'), owner: 'deploy', ...inherit(img), mtime: now() };
      const next = [code('/img/next-test.png'), code('/next-release/')];
      delete img.children['next-test.png']; delete shop.children['next-release'];
      if (next.some((c) => c !== '200')) return { ok: false, why: `지금 파일은 고쳤지만, deploy 가 다음에 올리는 파일도 403 입니다(umask ${um} 로 만들면 파일 ${mode('666')}, 폴더 ${mode('777')}). deploy 만 umask 022 를 쓰게 하거나(~deploy/.bashrc 맨 끝), 웹 폴더 그룹을 nginx 로 바꾸고 폴더에 setgid 를 거세요: chgrp -R nginx /usr/share/nginx/html/shop && find /usr/share/nginx/html/shop -type d -exec chmod 2755 {} \\;` };
      return { ok: true, note: '403 은 파일 권한, SELinux 표시, 폴더의 x 권한 순으로 봅니다. error.log 의 13: Permission denied 가 권한이고, SELinux 면 ausearch 에 avc 거부가 같이 남습니다. umask 는 "새로 만드는 것" 에만 먹어서 조치 당일엔 멀쩡하다가 다음 배포 때 터집니다. 배포 스크립트 끝에 권한 정리와 curl -I 확인을 넣어 두면 어느 쪽이 바뀌어도 바로 잡힙니다.' };
    }
    if (name === 'expire') {
      if (!S.crontabs?.batch || !/daily_report/.test(S.crontabs.batch)) return { ok: false, why: 'batch 의 crontab 이 없어졌어요. 배치는 그대로 두고 계정 만료만 풀어야 합니다.' };
      if (!/^PASS_MAX_DAYS\s+90\b/m.test(getNode('/etc/login.defs')?.content || '')) return { ok: false, why: '/etc/login.defs 의 PASS_MAX_DAYS 를 바꿔 전체 정책을 풀었어요. 사람 계정은 90일 정책을 지키고 서비스 계정만 예외로 둡니다. 되돌리세요: PASS_MAX_DAYS 90' };
      const chk = runLine('chage -l batch').lines.map(plain).join('\n');
      const expTxt = (chk.match(/Password expires\s*:\s*(.+)/) || [])[1] || '';
      if (/password must be changed/.test(chk) || (expTxt !== 'never' && new Date(expTxt) < new Date())) return { ok: false, why: '아직 만료 상태예요. chage -l batch 로 Password expires 를 보세요.' };
      if (!/Password expires\s*:\s*never/.test(chk)) return { ok: false, why: '지금은 풀렸지만 만료일이 정해져 있어 다시 멈춥니다(chage -l batch 의 Password expires). 사람이 로그인하지 않는 서비스 계정은 chage -M 99999 batch 로 만료에서 뺍니다.' };
      return { ok: true, note: 'cron 이 안 돌면 스크립트보다 /var/log/cron 부터 봅니다. PAM ERROR 는 계정 문제(만료·잠김·access.conf), "ORPHAN" 은 없는 계정, 아무 줄도 없으면 crond 가 죽었거나 시간 표기가 틀린 것입니다. 점검 기준의 "비밀번호 최대 사용 기간" 은 사람 계정 대상이고, 서비스 계정은 로그인을 막고(/sbin/nologin, passwd -l) 만료는 빼는 것이 보통입니다. 예외는 사유와 함께 보고서에 남깁니다.' };
    }
    if (name === 'inode') {
      const df = runLine('df -i /').lines.map(plain).join('\n');
      const use = +((df.match(/(\d+)% \/$/m) || [])[1] || 100);
      if (use >= 90) return { ok: false, why: `/ 의 inode 가 아직 ${use}% 예요 (df -i /).` };
      const q = getNode('/var/spool/notifier/queue');
      if (!q || q.type !== 'dir' || q.owner !== 'notifier') return { ok: false, why: '큐 폴더까지 지워졌거나 소유자가 바뀌었어요. notifier 가 다시 못 씁니다. mkdir -p /var/spool/notifier/queue && chown notifier:notifier /var/spool/notifier/queue && chmod 750 /var/spool/notifier/queue' };
      const cronDir = getNode('/etc/cron.d');
      const texts = [...Object.values(cronDir?.children || {}).map((n) => n.content || ''), getNode('/etc/crontab')?.content || '', ...Object.values(S.crontabs || {})];
      if (!texts.some((x) => x.split('\n').some((l) => !l.trim().startsWith('#') && l.includes('/var/spool/notifier') && /-delete|rm /.test(l)))) return { ok: false, why: '지금은 비웠지만 지우는 사람이 없으니 또 찹니다. 같은 find ... -delete 를 /etc/cron.d 에 매일 돌도록 남기세요. 예: echo "30 4 * * * root find /var/spool/notifier/queue -type f -mtime +7 -delete" > /etc/cron.d/notifier-clean' };
      return { ok: true, note: 'inode 는 "파일 하나당 하나" 씩 쓰는 번호표입니다. 작은 파일이 수백만 개 쌓이는 곳(메일 큐, PHP 세션, 캐시, 잘게 쪼갠 로그)이 흔한 범인이고, df -h 만 보는 감시로는 못 잡습니다. xfs 는 inode 를 필요할 때 늘리지만 한도(imaxpct)가 있고, ext4 는 만들 때 정한 수에서 못 늘립니다. rm 큐/* 가 Argument list too long 이면 find -delete 나 find ... -print0 | xargs -0 rm 으로 지웁니다.' };
    }
    if (name === 'proxy') {
      if (S.selinux !== 'Enforcing') return { ok: false, why: `SELinux 가 ${S.selinux} 예요. 끄면 502 는 사라지지만 보안 점검에서 바로 지적되고 다른 보호도 같이 꺼집니다. setenforce 1 로 되돌리고 필요한 것만 허용하세요.` };
      if (!S.services.api?.active) return { ok: false, why: '백엔드 api 서비스가 멈춰 있어요.' };
      const first = plain(runLine('curl -sI localhost').lines[0] || '');
      if (!/ 200 /.test(first)) return { ok: false, why: `curl -I localhost 가 아직 ${first || '응답 없음'} 이에요.` };
      if (!S.sel.boolsP.httpd_can_network_connect) return { ok: false, why: '지금은 되지만 -P 없이 켜서 재부팅하면 다시 꺼집니다. setsebool -P httpd_can_network_connect on' };
      return { ok: true, note: '502 의 이유는 늘 nginx error.log 에 있습니다. 111 은 백엔드가 안 받는 것, 13 은 권한(대개 SELinux), 110 은 시간 초과입니다. 백엔드를 http_port_t 포트(8008·8009·9000 등)로 옮기거나 semanage port 로 표시를 바꾸는 방법도 있지만, 여러 포트로 프록시하면 boolean 이 가장 단순합니다. DB 로 직접 붙는 PHP 라면 httpd_can_network_connect_db 가 따로 있습니다.' };
    }
    if (name === 'sshkey') {
      if (/^\s*StrictModes\s+no\b/im.test(getNode('/etc/ssh/sshd_config')?.content || '')) return { ok: false, why: 'StrictModes no 로 검사를 끄면 남이 authorized_keys 를 바꿔 끼울 수 있게 됩니다. 권한을 바로잡으세요.' };
      const ak = getNode('/home/deploy/.ssh/authorized_keys');
      if (!ak) return { ok: false, why: 'authorized_keys 가 없어졌어요.' };
      const out = runLine('ssh -i /root/deploy_key -o BatchMode=yes deploy@localhost id').lines.map(plain).join('\n');
      if (S.last || !/uid=1102\(deploy\)/.test(out)) return { ok: false, why: '아직 deploy 로 키 로그인이 안 돼요. tail /var/log/secure 에서 이번에 걸린 곳을 보세요.' };
      if (ak.owner !== 'deploy') return { ok: false, why: '로그인은 되지만 authorized_keys 주인이 아직 root 예요. 계정이 자기 키를 관리할 수 있게 chown deploy:deploy 로 돌려 두세요.' };
      return { ok: true, note: 'sshd 는 남이 고칠 수 있는 곳에 있는 authorized_keys 를 믿지 않습니다(StrictModes). 클라이언트는 그냥 Permission denied 만 보여 주니, 키 로그인 문제는 항상 서버의 /var/log/secure (또는 journalctl -u sshd) 부터 보세요. SELinux 환경에서 키 파일을 다른 곳에서 복사해 왔다면 restorecon -Rv ~/.ssh 도 필요합니다.' };
    }
    if (name === 'journal') {
      const dir = getNode('/var/log/journal/4f1c2a9b7e3d4c58a6b0d2e9f8c7b6a5');
      if (!dir?.children['system.journal']) return { ok: false, why: '/var/log/journal 을 통째로 지웠어요. 지금 쓰고 있는 system.journal 까지 사라지면 journald 가 기록을 잃습니다. 보관 파일만 journalctl --vacuum-* 으로 지우세요.' };
      const row = runLine('df /').lines.map(plain).find((l) => /rl-root/.test(l)) || '';
      const pct = +((row.match(/(\d+)%/) || [])[1] || 100);
      if (pct >= 80) return { ok: false, why: `/ 사용률이 아직 ${pct}% 예요.` };
      const kv = {}; let sec = '';
      (getNode('/etc/systemd/journald.conf')?.content || '').split('\n').forEach((l) => { const t = l.trim(); const s = t.match(/^\[(\w+)\]$/); if (s) { sec = s[1]; return; } const e = t.match(/^(\w+)\s*=\s*(.*)$/); if (e && sec === 'Journal') kv[e[1]] = e[2]; });
      const m = String(kv.SystemMaxUse || '').match(/^(\d+(?:\.\d+)?)\s*([KMGT]?)/i);
      const max = kv.SystemMaxUse == null ? 0 : m ? +m[1] * 1024 ** ' KMGT'.indexOf((m[2] || ' ').toUpperCase()) / 1024 ** 3 : 99;
      if (max > 4) return { ok: false, why: `지금은 비웠지만 journald.conf 의 SystemMaxUse=${kv.SystemMaxUse} 가 그대로라 다시 찹니다.` };
      if ((S.services['systemd-journald']?.since || 0) < (S.incidentJournalT || 0)) return { ok: false, why: '설정은 고쳤지만 journald 가 아직 옛 설정으로 돌고 있어요. systemctl restart systemd-journald' };
      return { ok: true, note: `/ 사용률 ${pct}%. 크기 제한(SystemMaxUse)과 함께 MaxRetentionSec=3month 처럼 기간 제한을 둘 수도 있습니다. 로그를 오래 보관해야 하면 로컬 디스크를 키우기보다 rsyslog 로 로그 서버에 보내는 편이 낫습니다. 디스크 경보 때는 du 로 좁혀 가다 /var/log/journal 이 나오면 journalctl --disk-usage 부터 보세요.` };
    }
    if (name === 'repo') {
      if (!S.installed.includes('tcpdump')) return { ok: false, why: 'tcpdump 가 아직 설치되지 않았어요 (rpm -q tcpdump).' };
      runLine('dnf repolist');
      if (S.last) return { ok: false, why: 'tcpdump 는 깔렸지만 dnf repolist 가 아직 에러를 내요. 인터넷 저장소를 꺼 두지 않으면 다음 작업자도 같은 에러를 봅니다.' };
      return { ok: true, note: 'mount 는 재부팅하면 풀립니다. 이 서버에서 계속 DVD 저장소를 쓸 거면 fstab 에 /dev/sr0 /mnt/iso iso9660 ro,nofail 0 0 을 넣고, 여러 대라면 한 대에 사내 미러(createrepo_c + httpd)를 두는 편이 낫습니다. DVD 에 없는 패키지(EPEL 등)는 인터넷 되는 PC 에서 dnf download --resolve 로 받아 옮깁니다.' };
    }
    if (name === 'port') {
      const ng = S.services.nginx; const ht = S.services.httpd;
      if (!ng?.active) return { ok: false, why: 'nginx 가 아직 떠 있지 않아요.' };
      if (!ng.enabled) return { ok: false, why: 'nginx 는 떴지만 자동 시작(enabled)이 아니에요. 다음 점검 재부팅 때 또 안 뜹니다.' };
      if (ht?.enabled && (ht.port || 80) === (ng.port || 80)) return { ok: false, why: 'httpd 가 아직 부팅 때 자동으로 뜨게 되어 있어요. 다음 재부팅에 같은 일이 생깁니다 (systemctl disable httpd).' };
      const server = plain(runLine('curl -sI localhost').lines.find((l) => /^Server:/.test(plain(l))) || '');
      if (!/nginx/.test(server)) return { ok: false, why: `curl -I localhost 의 응답이 아직 nginx 가 아니에요 (${server || '응답 없음'}).` };
      return { ok: true, note: '재부팅 뒤에는 "떠 있나" 만이 아니라 "맞는 프로그램이 그 포트를 잡았나" 까지 봐야 합니다. 안 쓰는 httpd 는 dnf remove 로 지워 두면 다시 실수로 켜질 일이 없습니다. 점검 전후로 systemctl list-units --state=failed 를 비교하는 습관도 좋습니다.' };
    }
    if (name === 'sudo') {
      const txt = (r) => (r.lines || []).map(plain).join('\n');
      const chk = runLine('visudo -c');
      if (S.last) return { ok: false, why: `visudo -c 가 아직 통과하지 않아요: ${txt(chk).split('\n').filter((l) => !/parsed OK/.test(l))[0] || ''}` };
      const main = getNode('/etc/sudoers')?.content || '';
      if (!/^%wheel\s+ALL=\(ALL\)\s+ALL\s*$/m.test(main) || !/^[#@]includedir\s+\/etc\/sudoers\.d\s*$/m.test(main)) return { ok: false, why: '/etc/sudoers 의 %wheel 줄이나 includedir 줄이 바뀌었어요. 운영팀 권한과 sudoers.d 읽기는 그대로 두세요.' };
      const l = txt(runLine('sudo -l -U deploy'));
      if (/\)\s+(NOPASSWD:\s*)?ALL\b/.test(l)) return { ok: false, why: 'deploy 에 ALL 권한이 있어요. 요청은 shopapi 재시작만입니다.' };
      if (!/NOPASSWD:.*\/usr\/bin\/systemctl restart shopapi/.test(l)) return { ok: false, why: 'deploy 가 비밀번호 없이 systemctl restart shopapi 를 할 수 없어요 (sudo -l -U deploy 로 확인).' };
      return { ok: true, note: 'sudoers 파일 하나가 틀리면 그 서버의 sudo 가 통째로 멈춥니다. 원격으로만 들어가는 서버라면 root 세션을 하나 열어 둔 채로 고치고, 다른 창에서 sudo 가 되는 것을 본 뒤에 닫으세요. 새 규칙은 visudo -cf 파일 로 먼저 검사합니다.' };
    }
    if (name === 'nofile') {
      const s = S.services.gateway;
      if (!s) return { ok: false, why: 'gateway 서비스가 사라졌어요.' };
      if (s.user !== 'gw') return { ok: false, why: 'gateway 를 root 로 돌리게 바꿨어요. 한도 문제는 계정이 아니라 LimitNOFILE 로 풉니다.' };
      const dir = getNode('/etc/systemd/system/gateway.service.d');
      const onDisk = [getNode('/etc/systemd/system/gateway.service')?.content || '', ...Object.values(dir?.children || {}).map((x) => x.content || '')].join('\n');
      const want = ((onDisk.match(/^\s*LimitNOFILE\s*=\s*(\d+)/gm) || []).pop() || '').replace(/\D+/, '');
      if (!want || +want < 65535) return { ok: false, why: 'unit 이나 drop-in 에 LimitNOFILE=65535 가 없어요. limits.conf 는 서비스에 적용되지 않습니다.' };
      if (+(s.nofile || 0) < 65535) return { ok: false, why: '파일에는 적었지만 systemd 가 아직 모릅니다. systemctl daemon-reload 를 하세요.' };
      if (!s.active) return { ok: false, why: '한도는 바뀌었지만 gateway 가 아직 멈춰 있어요. systemctl restart gateway' };
      const viaDrop = Object.values(dir?.children || {}).some((x) => /LimitNOFILE/.test(x.content || ''));
      return { ok: true, note: `${viaDrop ? '' : '원본 unit 을 직접 고쳤네요. 패키지가 설치한 unit(/usr/lib/systemd/system)은 업데이트 때 덮어써지니, 바꿀 때는 drop-in(systemctl edit)을 쓰는 습관을 들이세요. '}limits.conf 는 ssh 로 로그인한 세션(ulimit -n)에만 먹습니다. 서비스가 실제로 받은 한도는 cat /proc/$(pidof gateway)/limits 로, 지금 연 개수는 ls /proc/$(pidof gateway)/fd | wc -l 로 확인하세요.` };
    }
    if (name === 'lvm') {
      const lv = S.lvm?.vgs?.datavg?.lvs?.data;
      if (!lv) return { ok: false, why: 'datavg 의 data LV 가 없어졌어요. 자료가 있는 볼륨은 지우면 안 됩니다.' };
      if (!(S.mounts || []).some((m) => m.target === '/data')) return { ok: false, why: '/data 가 마운트되어 있지 않아요. mount -a 로 다시 붙이세요.' };
      if (lv.size > lv.fsSize + 8) return { ok: false, why: 'LV 는 늘었지만 파일시스템은 그대로예요. xfs_growfs /data (또는 다음부터 lvextend -r).' };
      const pct = Math.round((lv.fsUsed / lv.fsSize) * 100);
      if (pct >= 85) return { ok: false, why: `/data 사용률이 아직 ${pct}% 예요. 새 디스크를 datavg 에 넣고 늘리세요.` };
      if (!/^\S*datavg-data\s+\/data\s/m.test(getNode('/etc/fstab')?.content || '')) return { ok: false, why: 'fstab 의 /data 줄이 사라졌어요. 재부팅하면 안 붙습니다.' };
      return { ok: true, note: `사용률 ${pct}% 로 내려갔습니다. xfs 는 늘릴 수만 있고 줄일 수 없으니 필요한 만큼만 늘리는 것이 원칙입니다. 그리고 무엇이 얼마나 빨리 느는지(du -sh /data/*) 보고 다음 증설 시점과 보관 정책을 정해 두세요.` };
    }
    if (name === 'cert') {
      const conf = getNode('/etc/httpd/conf.d/ssl.conf');
      if (!conf) return { ok: false, why: 'ssl.conf 가 없어졌어요. https 를 끄는 건 해결이 아닙니다.' };
      const val = (k) => ((conf.content.match(new RegExp(`^\\s*${k}\\s+(\\S+)`, 'm')) || [])[1] || '').replace(/"/g, '');
      if (!/^\s*SSLEngine\s+on/mi.test(conf.content)) return { ok: false, why: 'SSLEngine on 이 빠졌어요.' };
      const cn = getNode(val('SSLCertificateFile')); const kn = getNode(val('SSLCertificateKeyFile'));
      const crt = cn && parsePem(cn.content).find((x) => x.t === 'crt'); const key = kn && parsePem(kn.content).find((x) => x.t === 'key');
      const t0 = Date.now() + (S.clockSkew || 0) * 1000;
      if (!crt) return { ok: false, why: 'ssl.conf 에 적힌 인증서 파일을 읽을 수 없어요.' };
      if (crt.na < t0) return { ok: false, why: '서버에 걸린 인증서가 아직 만료된 인증서예요. /root/renew 의 새 인증서를 확인하세요.' };
      if (crt.issuer === `CN = ${crt.cn}`) return { ok: false, why: '자체 서명 인증서로 바꿨어요. 브라우저 경고는 그대로 납니다. 받은 갱신 인증서를 쓰세요.' };
      if (!key || key.key !== crt.key) return { ok: false, why: '인증서와 키가 짝이 아니에요 (modulus 비교). 새 인증서는 새 키로 만든 CSR 로 나왔습니다.' };
      if (+String(kn.mode).slice(-2) !== 0) return { ok: false, why: `키 파일(${val('SSLCertificateKeyFile')})을 다른 사람도 읽을 수 있어요. chmod 600 으로 막으세요.` };
      if (!S.services.httpd?.active) return { ok: false, why: 'httpd 가 꺼져 있어요.' };
      if (!S.tlsLive || S.tlsLive.serial !== crt.serial) return { ok: false, why: '파일은 바꿨지만 httpd 가 아직 옛 인증서를 내보내요. systemctl restart(또는 reload) httpd 를 하세요.' };
      return { ok: true, note: '다음에는 만료 전에 알 수 있게: openssl x509 -checkend 2592000 -noout -in 인증서 (30일 안에 만료면 "will expire", 종료 코드 1). 이걸 cron 이나 모니터링에 걸어 두세요. 그리고 인증서만 바꾸고 키를 안 바꾸면 httpd 가 AH02565 로 아예 안 뜬다는 것도 기억해 두세요.' };
    }
    if (name === 'perm') {
      const s = S.services.shopapi;
      if (!s) return { ok: false, why: 'shopapi 서비스가 사라졌어요.' };
      if (s.user !== 'shop') return { ok: false, why: 'shopapi 를 root 로 돌리게 바꾸면 뜨긴 하지만, 앱에 구멍이 생기면 서버 전체가 넘어갑니다. User=shop 으로 두고 파일 주인을 고치세요.' };
      const loose = ['/var/log/shopapi', '/var/log/shopapi/app.log', '/var/lib/shopapi/cache'].find((p) => { const n = getNode(p); return n && +String(n.mode).slice(-1) & 2; });
      if (loose) return { ok: false, why: `${loose} 를 누구나 쓸 수 있게(777/666) 열었어요. 증상은 사라지지만 보안 점검에서 지적됩니다. 권한은 되돌리고 주인을 shop 으로 바꾸세요.` };
      if (!s.active) return { ok: false, why: 'shopapi 가 아직 안 떠 있어요. 고친 뒤 systemctl restart shopapi' };
      return { ok: true, note: '서비스 계정으로 도는 앱을 시험할 때는 sudo -u shop /opt/shopapi/bin/shopapi 처럼 같은 계정으로 실행하세요. root 로 한 번 돌리면 그때 생긴 로그·캐시·PID 파일이 root 소유로 남아 다음 정상 기동을 막습니다.' };
    }
    if (name === 'cron') {
      if (!/^\S+(\s+\S+){4}\s+\/opt\/backup\/backup\.sh/m.test(S.crontabs?.root || '')) return { ok: false, why: 'root 의 crontab 에서 백업 줄이 사라졌어요. 스크립트를 고쳐야지 일정을 지우면 안 됩니다.' };
      const sc = getNode('/opt/backup/backup.sh');
      if (!sc) return { ok: false, why: '/opt/backup/backup.sh 가 없어요.' };
      if (sc.content.includes('\r')) return { ok: false, why: '스크립트에 아직 윈도 줄 끝(\\r, cat -A 에서 ^M)이 남아 있어요.' };
      if (!/^[1357]$/.test(sc.mode.slice(-3, -2))) return { ok: false, why: '스크립트에 실행 권한이 없어요. cron 이 직접 실행하므로 chmod +x 가 필요합니다.' };
      if (!sc.content.startsWith('#!/bin/bash')) return { ok: false, why: '스크립트 첫 줄(#!/bin/bash)이 바뀌었어요.' };
      const today = new Date(Date.now() + (S.clockSkew || 0) * 1000 + 9 * 3600000).toISOString().slice(0, 10);
      if (!getNode(`/backup/db-${today}.sql.gz`)) return { ok: false, why: '고친 스크립트를 한 번 직접 돌려 오늘 날짜 백업(/backup/db-오늘.sql.gz)이 생기는지 확인하세요. 새벽까지 기다리지 않고 확인하는 게 실무 습관입니다.' };
      return { ok: true, note: 'cron 이 결과를 /var/log/backup.log 로 남겨 둔 덕에 원인을 바로 찾았습니다. 스크립트에 >> 로그 2>&1 을 붙여 두는 습관, 그리고 윈도에서 고친 파일은 올린 뒤 file 로 줄 끝을 확인하는 습관을 들이세요.' };
    }
    if (name === 'oom') {
      const swapOn = !S.noPartSwap || (S.swaps || []).length > 0;
      if (!swapOn) return { ok: false, why: '아직 swap 이 없어요 (free -h 의 Swap 이 0).' };
      const fst = (getNode('/etc/fstab')?.content || '').split('\n').filter((l) => /^[^#\s]\S*\s+\S+\s+swap\s/.test(l)).map((l) => l.split(/\s+/)[0]);
      const persists = (!S.noPartSwap && fst.includes('/dev/mapper/rl-swap')) || (S.swaps || []).some((s) => fst.includes(s.path));
      if (!persists) return { ok: false, why: 'swap 을 지금만 켰어요. /etc/fstab 에 없으면 재부팅 뒤 다시 사라집니다.' };
      if (!S.services.reportd?.active) return { ok: false, why: 'swap 은 돌아왔지만 reportd 가 아직 멈춰 있어요.' };
      return { ok: true, note: 'swap 은 버티는 시간을 벌어 줄 뿐입니다. 배치가 실제로 얼마나 쓰는지(--heap 3g 같은 자바 힙 설정) 보고, 필요하면 메모리를 늘리거나 힙을 줄이세요. 누가 왜 swap 을 껐는지도 확인해 두세요.' };
    }
    if (name === 'ssh') {
      const cfg = getNode('/etc/ssh/sshd_config')?.content || '';
      if (!/^Port\s+2222\s*$/m.test(cfg)) return { ok: false, why: '요청은 포트 2222 유지입니다. 설정을 22 로 되돌리면 점검 조치가 취소됩니다.' };
      if (S.selinux !== 'Enforcing') return { ok: false, why: `SELinux 가 ${S.selinux} 입니다. 끄는 것은 해결로 치지 않아요 (setenforce 1 로 되돌리고 포트 표시를 추가하세요).` };
      if (!S.services.sshd?.active) return { ok: false, why: 'sshd 가 아직 멈춰 있어요.' };
      if (!/:2222\s/.test(runLine('ss -tlnp').lines.map(plain).join('\n'))) return { ok: false, why: 'sshd 가 2222 에서 듣고 있지 않아요.' };
      if (!S.fw.ports.includes('2222/tcp')) return { ok: false, why: '방화벽이 지금 2222 를 막고 있어요 (firewall-cmd --list-ports).' };
      if (!S.fw.pPorts.includes('2222/tcp')) return { ok: false, why: '방화벽을 지금만 열었어요. 재부팅하면 다시 막힙니다 (--permanent 로 저장).' };
      const still22 = (S.fw.pServices || []).includes('ssh');
      return { ok: true, note: still22 ? '새 포트로 접속이 되는 것을 확인했으면 firewall-cmd --permanent --remove-service=ssh 로 22 도 닫아 마무리합니다. 포트를 바꿀 때는 기존 세션을 닫지 말고, 새 창으로 2222 접속부터 확인하세요.' : '22 까지 정리했어요. 다음에는 포트를 바꾸기 전에 SELinux 표시와 방화벽을 먼저 열고 재시작하세요.' };
    }
    if (name === 'conf') {
      const site = getNode(SITE_CONF)?.content;
      if (site == null || !/^\s*ServerName\s+www\.example\.com/m.test(site)) return { ok: false, why: '설정 파일(또는 ServerName 줄)을 지우면 바꾸려던 설정도 사라져요. 틀린 줄만 고치세요.' };
      const first = plain(runLine('curl -I localhost').lines[0] || '');
      if (!/ 200 /.test(first)) return { ok: false, why: `아직 ${first || '응답 없음'} 입니다.` };
      return { ok: true, note: '다음에는 설정을 고친 뒤 재시작하기 전에 httpd -t 부터 돌리세요. 문법이 틀리면 서비스를 멈추지 않고 미리 알 수 있습니다.' };
    }
    if (name === 'lock') {
      if ((S.fail.deploy || []).length) return { ok: false, why: '아직 로그인 실패 기록(faillock) 때문에 잠겨 있어요.' };
      if (S.locked.deploy) return { ok: false, why: '실패 기록은 지웠지만 계정 자체가 잠겨 있어요 (passwd -S deploy 가 LK).' };
      return { ok: true, note: '실무에서는 풀기 전에 실패한 곳(192.0.2.77)이 정상 사용자인지 확인하고, 모르는 곳이면 보안팀에 알립니다.' };
    }
    if (name === 'fstab') {
      const v = runLine('findmnt --verify'); const m = runLine('mount -a');
      const cur = fstabNode()?.content || '';
      const lost = (S.incidentFstab || '').split('\n').filter((l) => /^\S/.test(l) && !l.startsWith('#')).filter((l) => !cur.split('\n').includes(l));
      if (lost.length) return { ok: false, why: `원래 있던 줄까지 지워졌어요: ${lost[0]}` };
      if (v.lines.some((l) => /\[E\]/.test(plain(l)))) return { ok: false, why: 'findmnt --verify 에 아직 오류(E)가 있어요.' };
      if (m.lines.some((l) => /mount:/.test(plain(l)))) return { ok: false, why: 'mount -a 가 아직 오류를 냅니다.' };
      const bak = Object.keys(getNode('/etc')?.children || {}).some((k) => /^fstab[.-]/.test(k));
      return { ok: true, note: bak ? '고치기 전에 백업을 남겼어요. 좋은 습관입니다.' : '다음에는 고치기 전에 cp -p /etc/fstab /etc/fstab.bak 으로 백업을 남기세요.' };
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
    if (sub === 'list') {
      const rec = (hooks.records && hooks.records()) || {};
      return R(Object.entries(SCENARIOS).map(([k, v]) => { const r = rec[k]; return `${k.padEnd(5)} ${'★'.repeat(v.level)}${'☆'.repeat(3 - v.level)} ${v.title}${r ? `  ✓ ${r.n}번, 최고 ${fmt(r.ms)}·힌트 ${r.hints}` : ''}`; }));
    }
    if (sub === 'exam') {
      if (!isRoot()) return E('incident: root 로 실행하세요 (sudo -i)');
      if (i && !i.done) return E(`이미 받은 장애가 있어요: ${SCENARIOS[i.name].title}. 포기하려면 incident giveup`);
      // 입문·중급·고급에서 하나씩, 쉬운 것부터
      const pick = (lv) => { const ks = Object.keys(SCENARIOS).filter((k) => SCENARIOS[k].level === lv); return ks[Math.floor(Math.random() * ks.length)]; };
      const list = [1, 2, 3].map(pick).filter(Boolean).slice(0, EXAM_N);
      const r = begin(list[0]); if (r) return r;
      S.exam = { list, idx: 0, start: Date.now(), hints: 0 };
      return R([
        { t: `장애 대응 모의고사: 장애 ${EXAM_N}개(입문·중급·고급 하나씩)를 이어서 풉니다. 하나를 해결하면 다음 장애가 바로 나오고, 전체 시간과 힌트 수를 기록합니다.`, c: 'dim' },
        '', `[1/${EXAM_N}]`, ...show(S.incident), '',
        { t: '고쳤다고 생각하면 incident check · 막히면 incident hint · 그만하려면 incident giveup', c: 'dim' },
      ]);
    }
    if (sub === 'start') {
      if (!isRoot()) return E('incident: root 로 실행하세요 (sudo -i)');
      if (i && !i.done) return E(`이미 받은 장애가 있어요: ${SCENARIOS[i.name].title}. 포기하려면 incident giveup`);
      const keys = Object.keys(SCENARIOS);
      // 이름 없이 받으면 아직 안 푼 상황부터, 다 풀었으면 바로 전 상황은 빼고 고른다
      const rec = (hooks.records && hooks.records()) || {};
      const fresh = keys.filter((k) => !rec[k]);
      const pool = fresh.length ? fresh : keys.filter((k) => k !== i?.name);
      const name = a[1] ? a[1] : pool[Math.floor(Math.random() * pool.length)];
      if (!SCENARIOS[name]) return E(`incident: 모르는 상황 '${name}'. incident list 로 보세요`);
      S.exam = null;
      const r = begin(name); if (r) return r;
      return R([
        { t: '장애 대응 실전 모드입니다. 단계 안내 없이 원인을 찾아 고쳐 보세요.', c: 'dim' },
        '',
        ...show(S.incident),
        '',
        { t: '고쳤다고 생각하면 incident check · 막히면 incident hint · 그만하려면 incident giveup', c: 'dim' },
      ]);
    }
    if (!i) return R([{ t: '받은 장애가 없어요. sudo -i 뒤 incident start 로 시작하세요 (incident list: 상황 목록)', c: 'dim' }]);
    if (sub === 'status') return R((S.exam ? [`모의고사 ${S.exam.idx + 1}/${EXAM_N} · 전체 ${fmt(Date.now() - S.exam.start)}`] : []).concat(show(i)).concat(i.done ? [{ t: '이미 해결한 장애입니다. 새로 받으려면 incident start', c: 'dim' }] : []));
    if (sub === 'report') {
      if (!i.done) return E('아직 해결하지 않은 장애예요. 해결한 뒤 incident check 가 통과하면 보고서를 만들 수 있어요.');
      return R(report(i));
    }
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
      i.done = true; i.took = Date.now() - i.start; i.cmds = S.history.slice(Math.min(i.hist0, S.history.length)); i.at1 = stamp();
      let best = false;
      try { best = !!(hooks.onSolved && hooks.onSolved({ name: i.name, ms: i.took, hints: i.hints })); } catch { /* 기록 실패는 무시 */ }
      const ex = S.exam;
      if (ex && ex.list[ex.idx] === i.name) {
        ex.hints += i.hints; ex.idx += 1;
        const head = [{ t: `해결했습니다 (${ex.idx}/${EXAM_N}): ${SCENARIOS[i.name].title}`, c: 'ok' }, `걸린 시간 ${fmt(i.took)} · 힌트 ${i.hints}개`, j.note];
        if (ex.idx < EXAM_N) {
          stopDemo(i.name);
          const r = begin(ex.list[ex.idx]); if (r) { S.exam = null; return R([...head, '다음 장애를 준비하지 못해 모의고사를 끝냈어요.']); }
          return R([...head, '', `[${ex.idx + 1}/${EXAM_N}] 다음 장애`, ...show(S.incident)]);
        }
        const total = Date.now() - ex.start; S.exam = null;
        let bestEx = false;
        try { bestEx = !!(hooks.onSolved && hooks.onSolved({ name: 'exam', ms: total, hints: ex.hints })); } catch { /* 무시 */ }
        return R([...head, '', { t: `모의고사 끝: ${EXAM_N}개 모두 해결, 전체 ${fmt(total)} · 힌트 ${ex.hints}개${bestEx ? '  (최고 기록)' : ''}`, c: 'ok' }, { t: '다시 도전: incident exam · 연습 상황 치우기: incident giveup', c: 'dim' }]);
      }
      return R([
        { t: `해결했습니다: ${SCENARIOS[i.name].title}`, c: 'ok' },
        `걸린 시간 ${fmt(i.took)} · 힌트 ${i.hints}개${best ? '  (최고 기록)' : ''}`,
        j.note,
        { t: `보고서로 정리하려면 incident report · 단계별 연습 /drill/${SCENARIOS[i.name].drill} · 다른 장애는 incident start`, c: 'dim' },
      ]);
    }
    if (sub === 'giveup' || sub === 'stop') {
      const name = i.name; const was = i.done;
      stopDemo(name); S.incident = null;
      if (S.exam) { const n = S.exam.idx; S.exam = null; if (!was) return R([`모의고사를 그만뒀어요 (${n}/${EXAM_N} 해결). 이번 장애 풀이: ${SCENARIOS[name].title}`, ...SCENARIOS[name].hints.map((h, k) => `  ${k + 1}. ${h}`)]); }
      if (was) return R([{ t: '연습 상황을 치웠어요.', c: 'dim' }]);
      return R([
        `풀이: ${SCENARIOS[name].title}`,
        ...SCENARIOS[name].hints.map((h, k) => `  ${k + 1}. ${h}`),
        { t: `단계별 연습: /drill/${SCENARIOS[name].drill} (연습 상황은 치웠어요)`, c: 'dim' },
      ]);
    }
    return E('사용법: incident start [dns|disk|net|ntp|slow|web|lock|fstab|conf|ssh|lvm|cert|perm|sudo|nofile|port|repo|journal|sshkey|proxy|inode|expire|umask|cron|oom] | exam | status | hint | check | report | giveup | list  (체험 셸에만 있는 연습용 명령)');
  };
}
