// 체험 셸의 실무 명령: 네트워크 본딩(nmcli 상태 유지), ISO 마운트, 로컬 저장소(dnf repolist·download, createrepo_c), 스왑
// shell.js 의 createRockyShell 안에서 installOps(ctx) 로 붙인다. 저장 상태(S)에 없던 값은 여기서 처음 만든다.

const ISO_PATH = '/root/Rocky-9.6-x86_64-dvd.iso';
const GPG_KEY = '/etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-9';
const BOND_MODES = {
  'balance-rr': 'load balancing (round-robin)', 'active-backup': 'fault-tolerance (active-backup)', 'balance-xor': 'load balancing (xor)',
  broadcast: 'fault-tolerance (broadcast)', '802.3ad': 'IEEE 802.3ad Dynamic link aggregation', 'balance-tlb': 'transmit load balancing', 'balance-alb': 'adaptive load balancing',
};
const MODE_BY_NUM = ['balance-rr', 'active-backup', 'balance-xor', 'broadcast', '802.3ad', 'balance-tlb', 'balance-alb'];
const DEPS = {
  httpd: ['apr', 'apr-util', 'httpd-core', 'httpd-filesystem', 'httpd-tools', 'mod_http2', 'mod_lua', 'rocky-logos-httpd'],
  nginx: ['nginx-core', 'nginx-filesystem', 'rocky-logos-httpd'],
  'mariadb-server': ['mariadb', 'mariadb-common', 'mariadb-errmsg', 'perl-DBD-MariaDB'],
  git: ['git-core', 'git-core-doc', 'perl-Git', 'perl-Error'],
};

export function installOps(ctx) {
  const { S, C, R, E, getNode, resolve, mkdirp, isRoot, needRoot, installed, now, pad, PACKAGES } = ctx;
  const file = (content, mode = '644', extra = {}) => ({ type: 'file', content, mode, owner: 'root', mtime: now(), ...extra });
  const dir = (children = {}) => ({ type: 'dir', children, mode: '755', owner: 'root', mtime: now() });
  const setFile = (path, node) => { const p = path.split('/').filter(Boolean); mkdirp(p.slice(0, -1)).children[p[p.length - 1]] = node; };
  const delFile = (path) => { const p = path.split('/').filter(Boolean); const d = getNode(p.slice(0, -1)); if (d && d.children) delete d.children[p[p.length - 1]]; };
  const uuid = (seed) => {
    let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const hex = (n) => (Math.imul(h, n) >>> 0).toString(16).padStart(8, '0');
    return `${hex(1)}-${hex(3).slice(0, 4)}-4${hex(5).slice(0, 3)}-a${hex(7).slice(0, 3)}-${hex(11)}${hex(13).slice(0, 4)}`;
  };

  // ---------- 처음 상태 (예전에 저장된 상태에도 없으면 만든다) ----------
  if (!getNode(ISO_PATH.split('/').filter(Boolean))) setFile(ISO_PATH, file('', '644', { size: 10_952_376_320 }));
  if (!getNode(GPG_KEY.split('/').filter(Boolean))) setFile(GPG_KEY, file('-----BEGIN PGP PUBLIC KEY BLOCK-----\n(Rocky Enterprise Software Foundation - Release key 2022)\n-----END PGP PUBLIC KEY BLOCK-----'));
  S.net ||= {
    devs: { ens18: 'bc:24:11:5a:3e:7f', ens19: 'bc:24:11:5a:3e:80', ens20: 'bc:24:11:5a:3e:81' },
    cons: [{ name: 'ens18', uuid: '6a1e5c2b-3f4d-4e8a-9b7c-1d2e3f4a5b6c', type: 'ethernet', ifname: 'ens18', method: 'manual', addr: '192.168.10.50/24', gw: '192.168.10.1', dns: '8.8.8.8', active: true }],
    n: 3,
  };
  S.mounts ||= [];
  S.swaps ||= [];
  S.repoOff ||= [];
  S.lvm ||= { disks: { sdb: { size: 20480, pv: false, fs: null }, sdc: { size: 10240, pv: false, fs: null } }, vgs: {} };
  S.exports ||= [];

  // ---------- 네트워크 ----------
  const N = S.net;
  const conOf = (name) => N.cons.find((c) => c.name === name || c.uuid === name);
  const activeOn = (ifname) => N.cons.find((c) => c.active && c.ifname === ifname);
  const bondMode = (c) => {
    const m = (c.opts || '').match(/mode=([\w.-]+)/); const v = m ? m[1] : 'balance-rr';
    return /^\d$/.test(v) ? MODE_BY_NUM[+v] : v;
  };
  const ports = (bond) => N.cons.filter((c) => c.active && c.controller === bond.ifname);
  // 케이블·스위치 쪽 링크가 끊긴 장치 (실전 bond 가 정한다)
  const linkUp = (d) => !(N.down || []).includes(d);
  // 실제로 적용된 본딩 옵션은 con up 때의 값 (con mod 만 하면 파일만 바뀜)
  const miiOf = (b) => { const m = ((b.applied ?? b.opts) || '').match(/miimon=(\d+)/); return m ? +m[1] : 100; };
  // active-backup 의 현재 활성 포트: miimon 이 있으면 링크가 살아 있는 포트로 넘어가고, 0 이면 끊겨도 그대로
  const activePort = (b) => {
    const ps = ports(b); if (!ps.length) return null;
    const cur = ps.find((p) => p.ifname === b.curActive) || ps[0];
    if (miiOf(b) > 0 && !linkUp(cur.ifname)) { const alt = ps.find((p) => linkUp(p.ifname)); if (alt) { b.curActive = alt.ifname; return alt; } }
    b.curActive = cur.ifname; return cur;
  };
  // 본딩을 거쳐 밖으로 나갈 수 있는지
  ctx.bondUp = (ifname) => { const b = N.cons.find((c) => c.type === 'bond' && c.active && c.ifname === ifname); if (!b) return false; const p = activePort(b); return !!p && linkUp(p.ifname); };
  function syncBonds() {
    N.cons.filter((c) => c.type === 'bond').forEach((b) => {
      const path = `/proc/net/bonding/${b.ifname}`;
      if (!b.active) { delFile(path); return; }
      const mode = bondMode(b); const ps = ports(b); const mii = miiOf(b);
      const act = activePort(b);
      const lines = ['Ethernet Channel Bonding Driver: v5.14.0-570.17.1.el9_6.x86_64', '', `Bonding Mode: ${BOND_MODES[mode] || mode}`];
      if (mode === 'active-backup') lines.push('Primary Slave: None', `Currently Active Slave: ${act ? act.ifname : 'None'}`);
      // miimon 0 이면 드라이버가 링크를 보지 않으므로 끊긴 포트도 up 으로 보인다
      const seen = (d) => (mii > 0 ? linkUp(d) : true);
      lines.push(`MII Status: ${ps.some((p) => seen(p.ifname)) ? 'up' : 'down'}`, `MII Polling Interval (ms): ${mii}`, 'Up Delay (ms): 0', 'Down Delay (ms): 0', 'Peer Notification Delay (ms): 0');
      ps.forEach((p) => lines.push('', `Slave Interface: ${p.ifname}`, `MII Status: ${seen(p.ifname) ? 'up' : 'down'}`, `Speed: ${seen(p.ifname) ? '1000 Mbps' : 'Unknown'}`, `Duplex: ${seen(p.ifname) ? 'full' : 'Unknown'}`, `Link Failure Count: ${seen(p.ifname) ? 0 : 1}`, `Permanent HW addr: ${N.devs[p.ifname]}`, 'Slave queue ID: 0'));
      setFile(path, file(lines.join('\n'), '444'));
    });
  }
  const KEYS = ['type', 'con-name', 'ifname', 'port-type', 'slave-type', 'controller', 'master', 'bond.options', 'mode', 'miimon', 'ipv4.addresses', 'ipv4.gateway', 'ipv4.dns', 'ipv4.dns-search', 'ipv4.ignore-auto-dns', 'ipv4.method', 'autoconnect', 'connection.autoconnect-ports', 'connection.autoconnect-slaves', 'ip4', 'gw4'];
  const parseKV = (args) => {
    const kv = {}; const bad = [];
    for (let i = 0; i < args.length; i++) {
      const k = args[i].replace(/^\+/, '');
      if (args[i].startsWith('+')) (kv.__plus ||= []).push(k);
      if (!KEYS.includes(k)) { bad.push(args[i]); continue; }
      kv[k] = args[++i] ?? '';
    }
    return [kv, bad];
  };
  const applyIp = (c, kv) => {
    if (kv['ipv4.addresses'] !== undefined || kv.ip4) c.addr = kv['ipv4.addresses'] ?? kv.ip4;
    if (kv['ipv4.gateway'] !== undefined || kv.gw4) c.gw = kv['ipv4.gateway'] ?? kv.gw4;
    const add = (cur, v, k) => { const x = v.replace(/[ ,]+/g, ','); return (kv.__plus || []).includes(k) && cur ? [...new Set([...cur.split(','), ...x.split(',')])].join(',') : x; };
    if (kv['ipv4.dns'] !== undefined) c.dns = add(c.dns, kv['ipv4.dns'], 'ipv4.dns');
    if (kv['ipv4.dns-search'] !== undefined) c.search = add(c.search, kv['ipv4.dns-search'], 'ipv4.dns-search');
    if (kv['ipv4.ignore-auto-dns'] !== undefined) c.ignoreAuto = /^(yes|true|1)$/i.test(kv['ipv4.ignore-auto-dns']);
    if (kv['ipv4.method'] !== undefined) c.method = kv['ipv4.method'];
    if (kv['bond.options'] !== undefined) c.opts = kv['bond.options'];
    if (kv.mode) c.opts = `mode=${kv.mode}${kv.miimon ? `,miimon=${kv.miimon}` : ',miimon=100'}`;
  };
  const ipErr = (c) => {
    const okIp = (x) => { const m = x.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/); return m && m.slice(1, 5).every((o) => +o <= 255) && +m[5] <= 32; };
    if (c.addr && !c.addr.split(',').every(okIp)) return `ipv4.addresses: invalid IP address: ${c.addr}`;
    if (c.method === 'manual' && !c.addr) return "ipv4.addresses: this property cannot be empty for 'method=manual'";
    if (c.method && !['auto', 'manual', 'disabled', 'link-local', 'shared'].includes(c.method)) return `ipv4.method: invalid IPv4 method '${c.method}'`;
    return null;
  };
  const activate = (c) => {
    N.cons.filter((x) => x !== c && x.active && x.ifname === c.ifname).forEach((x) => { x.active = false; });
    c.active = true;
    if (c.type === 'bond') c.applied = c.opts;
    if (c.type === 'bond') N.cons.filter((p) => p.controller === c.ifname && N.devs[p.ifname] && !activeOn(p.ifname)).forEach((p) => { p.active = true; });
    N.n += 1;
    syncBonds();
    return `Connection successfully activated (${c.type === 'bond' ? 'controller waiting for ports' : 'D-Bus active path'}${c.type === 'bond' ? ') (D-Bus active path' : ''}: /org/freedesktop/NetworkManager/ActiveConnection/${N.n})`;
  };
  const typeName = (t) => (t === 'ethernet' ? 'ethernet' : t);
  const conTable = (list) => ['NAME          UUID                                  TYPE      DEVICE', ...list.map((c) => `${pad(c.name, 13)} ${c.uuid}  ${pad(typeName(c.type), 9)} ${c.active ? c.ifname : '--'}`)];
  const devRows = () => {
    const rows = Object.keys(N.devs).map((d) => { const c = activeOn(d); return [d, 'ethernet', c ? 'connected' : 'disconnected', c ? c.name : '--']; });
    N.cons.filter((c) => c.type === 'bond' && c.active).forEach((b) => rows.unshift([b.ifname, 'bond', ports(b).length || b.method !== 'auto' ? 'connected' : 'connecting (getting IP configuration)', b.name]));
    rows.push(['lo', 'loopback', 'connected (externally)', 'lo']);
    return ['DEVICE  TYPE      STATE                   CONNECTION', ...rows.map(([d, t, s, c]) => `${pad(d, 7)} ${pad(t, 9)} ${pad(s, 23)} ${c}`)];
  };

  C.nmcli = (a) => {
    const args = a.filter((x, i) => !(x.startsWith('-') && i === 0));
    const obj = args[0] || ''; const verb = args[1] || ''; const rest = args.slice(2);
    if (/^d(ev(ice)?)?$/.test(obj)) {
      if (!verb || /^s(tatus)?$/.test(verb)) return R(devRows());
      if (['disconnect', 'connect'].includes(verb)) {
        if (!isRoot()) return E('Error: Failed to perform the operation: Insufficient privileges');
        const d = rest[0]; if (!N.devs[d]) return E(`Error: Device '${d || ''}' not found.`, 10);
        if (verb === 'disconnect') { const c = activeOn(d); if (c) c.active = false; syncBonds(); return R([`Device '${d}' successfully disconnected.`]); }
        const c = N.cons.find((x) => x.ifname === d); if (!c) return E(`Error: Connection activation failed: No suitable connection found for device '${d}'.`, 4);
        activate(c); return R([`Device '${d}' successfully activated with '${c.uuid}'.`]);
      }
      return R(devRows());
    }
    if (/^c(on(nection)?)?$/.test(obj)) {
      if (!verb || verb === 'show' || verb === 's') {
        const name = rest.filter((x) => x !== '--active')[0];
        if (!name) return R(conTable(rest.includes('--active') ? N.cons.filter((c) => c.active) : N.cons));
        const c = conOf(name); if (!c) return E(`Error: ${name} - no such connection profile.`, 10);
        const out = [`connection.id:                          ${c.name}`, `connection.uuid:                        ${c.uuid}`, `connection.type:                        ${c.type === 'bond' ? 'bond' : '802-3-ethernet'}`, `connection.interface-name:              ${c.ifname}`, 'connection.autoconnect:                 yes'];
        if (c.controller) out.push(`connection.controller:                  ${c.controller}`, 'connection.port-type:                   bond');
        if (c.type === 'bond') out.push(`bond.options:                           ${c.opts}`);
        if (!c.controller) out.push(`ipv4.method:                            ${c.method}`, `ipv4.dns:                               ${c.dns || '--'}`, `ipv4.dns-search:                        ${c.search || '--'}`, `ipv4.ignore-auto-dns:                   ${c.ignoreAuto ? 'yes' : 'no'}`, `ipv4.addresses:                         ${c.addr || '--'}`, `ipv4.gateway:                           ${c.gw || '--'}`);
        out.push(`GENERAL.STATE:                          ${c.active ? 'activated' : '--'}`);
        return R(out);
      }
      if (!isRoot()) return E('Error: Failed to modify connection: Insufficient privileges', 1);
      if (verb === 'add' || verb === 'a') {
        const [kv, bad] = parseKV(rest);
        if (bad.length) return E(`Error: invalid or not allowed setting '${bad[0]}': '${bad[0]}' not among [${KEYS.slice(0, 6).join(', ')}, ...].`, 2);
        const type = kv.type === '802-3-ethernet' ? 'ethernet' : kv.type;
        if (!type) return E("Error: 'type' argument is required.", 2);
        if (!['ethernet', 'bond'].includes(type)) return E(`Error: invalid connection type; '${type}' not among [ethernet, bond] (체험판은 ethernet, bond만 지원해요).`, 2);
        const ifname = kv.ifname || (type === 'bond' ? `nm-bond${N.cons.filter((c) => c.type === 'bond').length || ''}` : '');
        if (type === 'ethernet' && !N.devs[ifname]) return E(`Error: Failed to add connection: interface '${ifname || ''}' not found. (이 서버의 NIC: ${Object.keys(N.devs).join(', ')})`, 2);
        const name = kv['con-name'] || (type === 'bond' ? ifname : `${type}-${ifname}`);
        if (conOf(name)) return E(`Error: Failed to add '${name}' connection: connection.id: '${name}' already exists`, 2);
        const controller = kv.controller || kv.master;
        const portType = kv['port-type'] || kv['slave-type'];
        if (controller && portType !== 'bond') return E("Error: 'port-type' (or 'slave-type') is required when 'controller' is set.", 2);
        if (controller && !N.cons.some((c) => c.type === 'bond' && (c.ifname === controller || c.name === controller))) return E(`Error: Failed to add '${name}' connection: controller '${controller}' not found. 먼저 type bond 연결을 만드세요.`, 2);
        const c = { name, uuid: uuid(name + N.n), type, ifname, active: false };
        if (controller) c.controller = N.cons.find((b) => b.type === 'bond' && (b.ifname === controller || b.name === controller)).ifname;
        else { c.method = 'auto'; c.addr = ''; c.gw = ''; c.dns = ''; }
        if (type === 'bond') c.opts = 'mode=balance-rr';
        applyIp(c, kv);
        if (type === 'bond' && kv['bond.options'] !== undefined && !/mode=/.test(c.opts)) c.opts = `mode=balance-rr,${c.opts}`;
        const err = ipErr(c); if (err) return E(`Error: Failed to add '${name}' connection: ${err}`, 2);
        N.cons.push(c);
        // 실제 nmcli 도 autoconnect=yes 이고 장치가 있으면 만들자마자 켠다
        if (type === 'bond' || !controller || N.cons.some((b) => b.ifname === c.controller && b.active)) { N.n += 1; N.cons.filter((x) => x !== c && x.active && x.ifname === c.ifname).forEach((x) => { x.active = false; }); c.active = true; }
        syncBonds();
        return R([`Connection '${name}' (${c.uuid}) successfully added.`]);
      }
      const c = conOf(rest[0]);
      if (['modify', 'mod', 'm', 'up', 'down', 'delete', 'del'].includes(verb) && !c) return E(`Error: unknown connection '${rest[0] || ''}'.`, 10);
      if (verb === 'modify' || verb === 'mod' || verb === 'm') {
        const [kv, bad] = parseKV(rest.slice(1));
        if (bad.length) return E(`Error: invalid or not allowed setting '${bad[0]}'.`, 2);
        if (!Object.keys(kv).length) return E('Error: <setting>.<property> argument is missing.', 2);
        const next = { ...c }; applyIp(next, kv);
        const err = ipErr(next); if (err) return E(`Error: Failed to modify connection '${c.name}': ${err}`, 2);
        Object.assign(c, next); syncBonds();
        return R([]);
      }
      if (verb === 'up') {
        if (c.controller && !N.cons.some((b) => b.ifname === c.controller && b.active)) activate(N.cons.find((b) => b.ifname === c.controller));
        return R([activate(c)]);
      }
      if (verb === 'down') { if (!c.active) return E(`Error: '${c.name}' is not an active connection.`, 10); c.active = false; if (c.type === 'bond') ports(c).forEach((p) => { p.active = false; }); syncBonds(); return R([`Connection '${c.name}' successfully deactivated (D-Bus active path: /org/freedesktop/NetworkManager/ActiveConnection/${N.n})`]); }
      if (verb === 'delete' || verb === 'del') {
        if (c.name === 'ens18') return E('Error: 체험판에서는 기본 연결(ens18)을 지우지 않아요. 지우면 서버에 접속할 수 없게 됩니다.', 1);
        if (c.type === 'bond') N.cons.filter((x) => x.controller === c.ifname).forEach((x) => { x.active = false; });
        N.cons = N.cons.filter((x) => x !== c);
        syncBonds();
        return R([`Connection '${c.name}' (${c.uuid}) successfully deleted.`]);
      }
      if (verb === 'reload') return R([]);
      return E(`Error: argument '${verb}' not understood. Try passing --help instead.`, 2);
    }
    if (/^g(en(eral)?)?$/.test(obj)) return R(['STATE      CONNECTIVITY  WIFI-HW  WIFI     WWAN-HW  WWAN', 'connected  full          missing  enabled  missing  enabled']);
    const out = [];
    N.cons.filter((c) => c.active).forEach((c) => {
      out.push(`${c.ifname}: connected to ${c.name}`, c.type === 'bond' ? '        "bond"' : '        "Red Hat Virtio"', `        ${c.type === 'bond' ? 'bond' : 'ethernet (virtio_net)'}, ${(N.devs[c.ifname] || 'bc:24:11:5a:3e:90').toUpperCase()}, ${c.type === 'bond' ? 'sw' : 'hw'}, mtu 1500`);
      if (c.controller) out.push(`        controller ${c.controller}`);
      if (c.addr) out.push(`        inet4 ${c.addr}`);
      if (c.gw) out.push(`        route4 default via ${c.gw} metric 100`);
      out.push('');
    });
    Object.keys(N.devs).filter((d) => !activeOn(d)).forEach((d) => out.push(`${d}: disconnected`, '        "Red Hat Virtio"', `        1 connection available`, ''));
    out.push('DNS configuration:', `        servers: ${(conOf('ens18')?.dns || '8.8.8.8').replace(/,/g, ' ')}`, '        interface: ens18');
    return R(out);
  };

  const ipBlocks = () => {
    const blocks = [{ name: 'lo', lines: ['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000', '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00'], inet: '127.0.0.1/8', brief: ['lo', 'UNKNOWN', '127.0.0.1/8'] }];
    let i = 2;
    const bonds = N.cons.filter((c) => c.type === 'bond' && c.active);
    Object.keys(N.devs).forEach((d) => {
      const c = activeOn(d); const port = c && c.controller;
      const bond = port && bonds.find((b) => b.ifname === c.controller);
      const mac = port && bond ? N.devs[ports(bond)[0].ifname] : N.devs[d];
      const up = linkUp(d);
      const flags = `<${up ? '' : 'NO-CARRIER,'}BROADCAST,MULTICAST,${port ? 'SLAVE,' : ''}UP${up ? ',LOWER_UP' : ''}>`;
      blocks.push({ name: d, lines: [`${i}: ${d}: ${flags} mtu 1500 qdisc fq_codel ${port ? `master ${c.controller} ` : ''}state ${up ? 'UP' : 'DOWN'} group default qlen 1000`, `    link/ether ${mac} brd ff:ff:ff:ff:ff:ff${port ? ` permaddr ${N.devs[d]}` : ''}`, `    altname enp0s${18 + i - 2}`], inet: c && !port ? c.addr : '', brief: [d, up ? 'UP' : 'DOWN', c && !port ? c.addr || '' : ''] });
      i += 1;
    });
    bonds.forEach((b) => {
      const ps = ports(b);
      blocks.push({ name: b.ifname, lines: [`${i}: ${b.ifname}: <BROADCAST,MULTICAST,MASTER,UP${ps.length ? ',LOWER_UP' : ''}> mtu 1500 qdisc noqueue state ${ps.length ? 'UP' : 'DOWN'} group default qlen 1000`, `    link/ether ${ps[0] ? N.devs[ps[0].ifname] : 'aa:bb:cc:00:00:01'} brd ff:ff:ff:ff:ff:ff`], inet: b.addr, brief: [b.ifname, ps.length ? 'UP' : 'DOWN', b.addr || ''] });
      i += 1;
    });
    return blocks;
  };
  // ethtool 장치: 링크(케이블·스위치 포트)가 살아 있는지
  C.ethtool = (a) => {
    const d = a.filter((x) => !x.startsWith('-'))[0];
    if (!d) return E('ethtool: bad command line argument(s)\nFor more information run ethtool -h', 1);
    if (!N.devs[d]) return E(['netlink error: no device matches name (offset 24)', 'netlink error: No such device'], 1);
    const up = linkUp(d);
    return R([`Settings for ${d}:`, '\tSupported ports: [ TP ]', '\tSupported link modes:   1000baseT/Full', '\tAuto-negotiation: on', `\tSpeed: ${up ? '1000Mb/s' : 'Unknown!'}`, `\tDuplex: ${up ? 'Full' : 'Unknown! (255)'}`, '\tPort: Twisted Pair', `\tLink detected: ${up ? 'yes' : 'no'}`]);
  };
  // ping: 대상이 어느 연결의 망에 있는지 보고, 그 연결의 링크가 죽었으면 닿지 않는다
  const inNet = (ip, cidr) => {
    const [net, bits] = String(cidr || '').split('/'); if (!net || !bits) return false;
    const n = (x) => x.split('.').reduce((s, o) => s * 256 + +o, 0);
    const mask = bits === '0' ? 0 : 2 ** 32 - 2 ** (32 - +bits);
    return Math.floor(n(ip) / 2 ** (32 - +bits)) === Math.floor(n(net) / 2 ** (32 - +bits)) && mask >= 0;
  };
  const pingBase = C.ping;
  C.ping = (a, ...rest) => {
    const host = a.filter((x) => !x.startsWith('-') && !/^\d+$/.test(x)).pop() || '';
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const c = N.cons.find((x) => x.active && !x.controller && x.addr && x.addr.split(',').some((cidr) => inNet(host, cidr.trim())));
      const dead = c && (c.type === 'bond' ? !ctx.bondUp(c.ifname) : !linkUp(c.ifname));
      if (dead) {
        const me = c.addr.split('/')[0];
        return E([`PING ${host} (${host}) 56(84) bytes of data.`, ...[1, 2, 3].map((i) => `From ${me} icmp_seq=${i} Destination Host Unreachable`), '', `--- ${host} ping statistics ---`, '4 packets transmitted, 0 received, +3 errors, 100% packet loss, time 3059ms'], 1);
      }
      // 다른 어떤 연결의 망도 아니고 기본 연결 망도 아니면 그대로 (실제 망처럼 흉내)
    }
    return pingBase(a, ...rest);
  };
  C.ip = (a) => {
    const brief = a.includes('-br') || a.includes('-brief');
    const words = a.filter((x) => !x.startsWith('-'));
    const sub = words[0] || 'a';
    const devArg = words.slice(1).filter((x) => !['show', 's', 'dev', 'list'].includes(x))[0];
    if (/^a(ddr(ess)?)?$/.test(sub) || /^l(ink)?$/.test(sub)) {
      const link = /^l/.test(sub);
      let blocks = ipBlocks();
      if (devArg) { blocks = blocks.filter((b) => b.name === devArg); if (!blocks.length) return E(`Device "${devArg}" does not exist.`, 1); }
      if (brief) return R(blocks.map((b) => `${pad(b.brief[0], 16)} ${pad(b.brief[1], 14)} ${link ? '' : b.brief[2]}`.trimEnd()));
      const out = [];
      blocks.forEach((b) => {
        out.push(...(link ? b.lines.slice(0, 2).map((l) => l.replace('group default', 'mode DEFAULT group default')) : b.lines));
        if (!link && b.inet) out.push([{ t: '    inet ' }, { t: b.inet, c: b.name === 'lo' ? null : 'ok' }, { t: b.name === 'lo' ? ' scope host lo' : ` brd ${b.inet.replace(/\.\d+\/\d+$/, '.255')} scope global noprefixroute ${b.name}` }], '       valid_lft forever preferred_lft forever');
      });
      return R(out);
    }
    if (/^r(oute)?$/.test(sub)) {
      const out = [];
      const active = N.cons.filter((c) => c.active && !c.controller && c.addr);
      const def = active.find((c) => c.gw);
      if (def) out.push(`default via ${def.gw} dev ${def.ifname} proto static metric ${def.type === 'bond' ? 300 : 100}`);
      active.forEach((c) => { const [ip, len] = c.addr.split('/'); const o = ip.split('.').map(Number); const m = len >= 24 ? 3 : len >= 16 ? 2 : 1; const net = o.map((x, k) => (k >= m ? 0 : x)).join('.'); out.push(`${net}/${len} dev ${c.ifname} proto kernel scope link src ${ip} metric ${c.type === 'bond' ? 300 : 100}`); });
      return R(out);
    }
    return E(`Object "${sub}" is unknown, try "ip help".`, 255);
  };

  // ---------- 마운트 ----------
  const isoTree = () => {
    const pkgs = (repo) => Object.fromEntries(Object.entries(PACKAGES).filter(([, p]) => p[4] === repo).map(([n, p]) => [`${n}-${p[0]}.x86_64.rpm`, file('', '444')]));
    const repo = (name) => dir({ Packages: dir(pkgs(name)), repodata: dir({ 'repomd.xml': file('<?xml version="1.0" encoding="UTF-8"?>\n<repomd xmlns="http://linux.duke.edu/metadata/repo">', '444') }) });
    return {
      AppStream: repo('appstream'), BaseOS: repo('baseos'), EFI: dir({ BOOT: dir() }), images: dir({ 'install.img': file('', '444') }), isolinux: dir({ 'vmlinuz': file('', '444') }),
      LICENSE: file('BSD 3-Clause License', '444'), 'media.repo': file('[InstallMedia]\nname=Rocky Linux 9.6\nmediaid=None\nmetadata_expire=-1\ngpgcheck=0\ncost=500', '444'),
    };
  };
  const fstabEntries = () => (getNode(['etc', 'fstab'])?.content || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
  const BASE_MOUNTS = ['/dev/mapper/rl-root on / type xfs (rw,relatime,seclabel,attr2,inode64,logbufs=8,logbsize=32k,noquota)', '/dev/sda1 on /boot type xfs (rw,relatime,seclabel,attr2,inode64,logbufs=8,logbsize=32k,noquota)', 'tmpfs on /run type tmpfs (rw,nosuid,nodev,seclabel,size=768720k,nr_inodes=819200,mode=755,inode64)'];
  const loopName = (m) => `/dev/loop${S.mounts.filter((x) => x.loop).indexOf(m)}`;
  function doMount(src, target, opts, type) {
    const tp = '/' + resolve(target).join('/');
    const tn = getNode(resolve(target));
    if (!tn) return E(`mount: ${tp}: mount point does not exist.`, 32);
    if (tn.type !== 'dir') return E(`mount: ${tp}: mount point is not a directory.`, 32);
    if (/^UUID=/.test(src)) { const bu = blkByUuid(src.slice(5).replace(/"/g, '')); if (!bu) return E(`mount: ${tp}: can't find UUID=${src.slice(5)}.`, 32); src = bu.mapper; }
    const bd = blk(src); if (bd) return mountDev(bd, tp, tn, opts);
    if (/^[\w.-]+:\//.test(src)) return mountNfs(src, tp, tn, opts);
    const already = S.mounts.find((m) => m.target === tp);
    const isCd = /^\/dev\/(sr0|cdrom)$/.test(src);
    const srcPath = isCd ? src : '/' + resolve(src).join('/');
    if (!isCd && !/^[\w.-]+:\//.test(src)) {
      const sn = getNode(resolve(src));
      if (!sn) return E(`mount: ${tp}: special device ${src} does not exist.`, 32);
      if (sn.type === 'dir') return E(`mount: ${tp}: ${src} is a directory. (ISO 파일 경로를 적어야 해요)`, 32);
      if (!/\.iso$/i.test(src)) return E(`mount: ${tp}: wrong fs type, bad option, bad superblock on ${src}, missing codepage or helper program, or other error.`, 32);
    }
    if (already) return E(`mount: ${tp}: ${already.loop ? loopName(already) : src} already mounted on ${tp}.`, 32);
    const m = { src: srcPath, target: tp, type: type || 'iso9660', opts, loop: !isCd, saved: tn.children };
    S.mounts.push(m);
    tn.children = isoTree();
    const ro = /(^|,)ro(,|$)/.test(opts || '');
    return R([], 0, ro ? {} : { err: [`mount: ${tp}: WARNING: source write-protected, mounted read-only.`] });
  }
  C.mount = (a) => {
    const oi = a.indexOf('-o'); const ti = a.indexOf('-t');
    const opts = oi >= 0 ? a[oi + 1] : ''; const type = ti >= 0 ? a[ti + 1] : '';
    const posArgs = a.filter((x, i) => !x.startsWith('-') && !(oi >= 0 && i === oi + 1) && !(ti >= 0 && i === ti + 1));
    if (!posArgs.length && !a.includes('-a')) {
      const extra = S.mounts.map((m) => `${m.loop ? loopName(m) : m.src} on ${m.target} type ${m.type} (${m.type === 'iso9660' ? 'ro,relatime,nojoliet,check=s,map=n,blocksize=2048' : m.opts || 'rw'})`);
      const rows = [...BASE_MOUNTS, ...extra];
      return R(ti >= 0 ? rows.filter((r) => r.includes(`type ${type} `)) : rows);
    }
    if (!isRoot()) return E(`mount: ${posArgs[1] || posArgs[0] || ''}: must be superuser to use mount.`, 32);
    if (a.includes('-a')) {
      const errs = [];
      fstabEntries().forEach(([src, target, fstype, o]) => {
        if (!target || ['/', '/boot', 'none', 'swap'].includes(target) || fstype === 'swap') return;
        if (S.mounts.some((m) => m.target === target)) return;
        const r = doMount(src, target, o, fstype);
        if (r.code) errs.push(...r.err);
      });
      return errs.length ? E(errs, 32) : R([]);
    }
    if (posArgs.length === 1) {
      const ent = fstabEntries().find(([src, target]) => target === posArgs[0] || src === posArgs[0]);
      if (!ent) return E(`mount: ${posArgs[0]}: can't find in /etc/fstab.`, 1);
      return doMount(ent[0], ent[1], ent[3], ent[2]);
    }
    return doMount(posArgs[0], posArgs[1], opts, type);
  };
  // findmnt: 마운트 목록(-s 는 fstab), --verify 는 fstab 을 재부팅 전에 검사 (없는 UUID·장치, 없는 마운트 지점, 틀린 종류, 칸 수)
  const FS_TYPES = ['xfs', 'ext4', 'ext3', 'ext2', 'swap', 'nfs', 'nfs4', 'iso9660', 'vfat', 'tmpfs', 'auto', 'cifs'];
  const BASE_SRC = /^(\/dev\/mapper\/rl-(root|swap)|UUID=3f1c2a7e-9b1d-4c55-8a4e-2d5e7b6a9c01)$/;
  C.findmnt = (a) => {
    if (a.includes('--verify')) {
      const lines = (getNode(['etc', 'fstab'])?.content || '').split('\n');
      const out = []; let parse = 0; let errs = 0; let warns = 0;
      lines.forEach((raw, i) => {
        const l = raw.trim(); if (!l || l.startsWith('#')) return;
        const f = l.split(/\s+/);
        if (f.length < 3) { parse++; out.push(`/etc/fstab: parse error at line ${i + 1} -- ignored`); return; }
        const [src, target, type] = f; const msgs = [];
        if (type !== 'swap' && target !== 'none') {
          const tn = getNode(resolve(target));
          if (!tn) msgs.push(['W', 'target does not exist']);
        }
        if (!FS_TYPES.includes(type)) msgs.push(['E', `unknown filesystem type '${type}'`]);
        if (!BASE_SRC.test(src) && !/^[\w.-]+:\//.test(src) && !/^(tmpfs|none)$/.test(src)) {
          let b = null;
          if (/^UUID=/.test(src)) { b = blkByUuid(src.slice(5).replace(/"/g, '')); if (!b) msgs.push(['E', `unreachable source: ${src}: No such file or directory`]); }
          else if (src.startsWith('/dev/')) { b = blk(src); if (!b && !/^\/dev\/(sr0|cdrom|sda\d)$/.test(src)) msgs.push(['E', `unreachable source: ${src}: No such file or directory`]); }
          else if (!getNode(resolve(src))) msgs.push(['E', `unreachable source: ${src}: No such file or directory`]);
          if (b && b.obj.fs && FS_TYPES.includes(type) && type !== 'auto' && b.obj.fs !== type) msgs.push(['W', `${type} does not match with on-disk ${b.obj.fs}`]);
          if (b && !b.obj.fs && type !== 'swap') msgs.push(['E', `cannot detect on-disk filesystem type`]);
        }
        if (msgs.length) {
          out.push(target);
          msgs.forEach(([k, m]) => { out.push(`   [${k}] ${m}`); if (k === 'E') errs++; else warns++; });
        }
      });
      if (!parse && !errs && !warns) return R(['Success, no errors or warnings detected']);
      out.push('', `${parse} parse errors, ${errs} error${errs === 1 ? '' : 's'}, ${warns} warning${warns === 1 ? '' : 's'}`);
      return parse || errs ? E([], 1, out) : R(out);
    }
    if (a.includes('-s') || a.includes('--fstab')) {
      return R(['TARGET SOURCE FSTYPE OPTIONS', ...fstabEntries().map(([s, t, ty, o]) => `${t} ${s} ${ty} ${o || 'defaults'}`)]);
    }
    const want = a.filter((x) => !x.startsWith('-'))[0];
    const rows = C.mount([]).out.map((l) => { const m = l.match(/^(\S+) on (\S+) type (\S+) \((.*)\)$/); return m ? [m[2], m[1], m[3], m[4]] : null; }).filter(Boolean);
    const sel = want ? rows.filter(([t, s]) => t === want || s === want) : rows;
    if (want && !sel.length) return E([], 1);
    const w = (i) => Math.max(...sel.map((r) => r[i].length), ['TARGET', 'SOURCE', 'FSTYPE'][i]?.length || 0);
    return R([`${pad('TARGET', w(0))} ${pad('SOURCE', w(1))} ${pad('FSTYPE', w(2))} OPTIONS`, ...sel.map((r) => `${pad(r[0], w(0))} ${pad(r[1], w(1))} ${pad(r[2], w(2))} ${r[3]}`)]);
  };

  C.umount = (a) => {
    const t = a.filter((x) => !x.startsWith('-'))[0];
    if (!t) return E('Usage:\n umount [-hV]\n umount -a [options]\n umount [options] <source> | <directory>', 1);
    if (!isRoot()) return E(`umount: ${t}: must be superuser to unmount.`, 32);
    const tp = /^\/dev\/(sr0|cdrom)$/.test(t) ? t : '/' + resolve(t).join('/');
    const m = S.mounts.find((x) => x.target === tp || x.src === tp || x.src === t || (x.loop && loopName(x) === t) || (x.dev && blk(t)?.key === x.dev));
    if (!m) return E(`umount: ${t}: not mounted.`, 32);
    const cwd = S.stack[S.stack.length - 1].cwd;
    if (cwd === m.target || cwd.startsWith(m.target + '/')) return E(`umount: ${m.target}: target is busy. (지금 그 폴더 안에 있어요. cd / 로 나간 뒤 다시 하세요)`, 32);
    const tn = getNode(m.target.split('/').filter(Boolean)); if (tn) tn.children = m.saved || {};
    S.mounts = S.mounts.filter((x) => x !== m);
    return R([]);
  };
  const baseDf = C.df;
  C.df = (a, stdin) => {
    const r = baseDf(a, stdin);
    const h = a.some((x) => /^-\w*h/.test(x));
    S.mounts.forEach((m) => {
      const name = m.loop ? loopName(m) : m.src;
      if (m.type === 'iso9660') { r.out.push(h ? `${pad(name, 20)} 11G   11G     0 100% ${m.target}` : `${pad(name, 19)} 10695680 10695680         0 100% ${m.target}`); return; }
      if (m.nfs) { r.out.push(h ? `${pad(name, 20)} 35G  2.1G   33G   6% ${m.target}` : `${pad(name, 19)} 36636672 2201564  34435108   6% ${m.target}`); return; }
      const o = blk(m.src)?.obj; const size = o ? o.fsSize : 0; const used = o && o.fsUsed != null ? Math.min(o.fsUsed, size) : Math.max(33, Math.round(size * 0.01));
      const pct = String(Math.max(1, Math.round((used / size) * 100))).padStart(3);
      r.out.push(h ? `${pad(name, 20)} ${dfh(size).padStart(4)} ${dfh(used).padStart(5)} ${dfh(size - used).padStart(5)} ${pct}% ${m.target}` : `${pad(name, 19)} ${String(size * 1024).padStart(9)} ${String(used * 1024).padStart(7)} ${String((size - used) * 1024).padStart(9)} ${pct}% ${m.target}`);
    });
    const want = a.filter((x) => !x.startsWith('-'));
    if (want.length) {
      const mounts = r.out.slice(1).map((l) => l.trim().split(/\s+/).pop());
      const pick = want.map((w) => {
        const abs = '/' + resolve(w).join('/'); let best = -1; let len = -1;
        mounts.forEach((mp, i) => { if ((abs === mp || abs.startsWith(mp === '/' ? '/' : mp + '/')) && mp.length > len) { best = i; len = mp.length; } });
        return best;
      }).filter((i) => i >= 0);
      r.out = [r.out[0], ...[...new Set(pick)].map((i) => r.out[i + 1])];
    }
    // 이름이 길면 실제 df 처럼 첫 칸을 넓힌다
    const rows = r.out.map((l) => (l.startsWith('Filesystem') ? null : l.trim().split(/\s+/)));
    const w = Math.max(h ? 20 : 19, ...rows.filter(Boolean).map((c) => c[0].length + 1));
    r.out = r.out.map((l, i) => {
      const c = rows[i];
      if (!c) return h ? `${'Filesystem'.padEnd(w)} ${'Size'.padStart(4)} ${'Used'.padStart(5)} ${'Avail'.padStart(5)} Use% Mounted on` : `${'Filesystem'.padEnd(w)} 1K-blocks    Used Available Use% Mounted on`;
      return h ? `${c[0].padEnd(w)} ${c[1].padStart(4)} ${c[2].padStart(5)} ${c[3].padStart(5)} ${c[4].padStart(4)} ${c.slice(5).join(' ')}` : `${c[0].padEnd(w)} ${c[1].padStart(9)} ${c[2].padStart(7)} ${c[3].padStart(9)} ${c[4].padStart(4)} ${c.slice(5).join(' ')}`;
    });
    return r;
  };
  const baseLsblk = C.lsblk;
  C.lsblk = (a) => {
    const r = baseLsblk(a);
    r.out = r.out.map((l) => {
      if (/^sr0 /.test(l)) { const m = S.mounts.find((x) => x.src === '/dev/sr0' || x.src === '/dev/cdrom'); return m ? l.replace(/1024M {2}0 rom\s*$/, `10.2G  0 rom  ${m.target}`) : l; }
      return l;
    });
    S.mounts.filter((m) => m.loop).forEach((m) => r.out.splice(1, 0, `${pad(loopName(m).slice(5), 11)} 7:${loopName(m).slice(9)}    0 10.2G  1 loop ${m.target}`));
    const at = r.out.findIndex((l) => /^sr0 /.test(l));
    const rows = []; let minor = 2;
    const lvRows = [];
    Object.entries(LV.vgs).forEach(([v, g]) => Object.entries(g.lvs).forEach(([l, o]) => { lvRows.push({ name: `${v}-${l}`, size: o.size, mnt: isMounted(`${v}/${l}`)?.target || '', minor: minor++, vg: v }); }));
    Object.entries(LV.disks).forEach(([d, o], i) => {
      rows.push(`${pad(d, 11)} 8:${16 * (i + 1)}   0 ${dfh(o.size).padStart(5)}  0 disk ${isMounted(d)?.target || ''}`);
      const vg = vgOf(d); const kids = vg ? lvRows.filter((x) => x.vg === vg) : [];
      kids.forEach((k, j) => rows.push(`${j === kids.length - 1 ? '└─' : '├─'}${pad(k.name, 9)} 253:${k.minor}  0 ${dfh(k.size).padStart(5)}  0 lvm  ${k.mnt}`));
    });
    r.out.splice(at < 0 ? r.out.length : at, 0, ...rows);
    // 이름 칸을 가장 긴 이름에 맞춘다 (실제 lsblk 처럼). 각 줄은 "이름 MAJ:MIN ..." 형태
    const parts = r.out.map((l) => { const m = l.match(/^(\s*\S+)\s+(\d+:\d+.*)$/); return m ? [m[1], m[2]] : null; });
    const w = Math.max(12, ...parts.filter(Boolean).map(([n]) => n.length + 1));
    r.out = r.out.map((l, i) => {
      if (l.startsWith('NAME')) return `${'NAME'.padEnd(w)}MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS`;
      const pp = parts[i]; if (!pp) return l;
      const [maj, rest] = pp[1].split(':'); const min = rest.match(/^\d+/)[0]; const tail = rest.slice(min.length).trim().split(/\s+/);
      const [rm, size, ro, type, ...mnt] = tail;
      return `${pp[0].padEnd(w)}${maj.padStart(3)}:${min.padEnd(3)} ${rm.padStart(2)} ${size.padStart(5)} ${ro.padStart(2)} ${type.padEnd(4)} ${mnt.join(' ')}`;
    });
    return r;
  };

  // ---------- 저장소 ----------
  const repoFiles = () => {
    const d = getNode(['etc', 'yum.repos.d']);
    if (!d) return [];
    const repos = [];
    Object.entries(d.children).filter(([n, f]) => n.endsWith('.repo') && f.type === 'file').sort().forEach(([fname, f]) => {
      let cur = null;
      f.content.split('\n').forEach((raw) => {
        const l = raw.trim();
        const sec = l.match(/^\[([^\]]+)\]$/);
        if (sec) { cur = { id: sec[1], name: sec[1], enabled: true, file: fname }; repos.push(cur); return; }
        const kv = l.match(/^([\w.-]+)\s*=\s*(.*)$/);
        if (cur && kv) {
          if (kv[1] === 'name') cur.name = kv[2].replace(/\$releasever/g, '9').replace(/\$basearch/g, 'x86_64');
          if (kv[1] === 'enabled') cur.enabled = kv[2] !== '0';
          if (kv[1] === 'baseurl') cur.baseurl = kv[2];
          if (kv[1] === 'mirrorlist' || kv[1] === 'metalink') cur.mirror = kv[2].replace(/\$releasever/g, '9').replace(/\$basearch/g, 'x86_64').replace(/\$rltype/g, '');
          if (kv[1] === 'gpgcheck') cur.gpgcheck = kv[2];
        }
      });
    });
    if (installed('epel-release') && !repos.some((r) => r.id === 'epel')) repos.push({ id: 'epel', name: 'Extra Packages for Enterprise Linux 9 - x86_64', enabled: true });
    repos.forEach((r) => { if (S.repoOff.includes(r.id)) r.enabled = false; });
    return repos;
  };
  const globRe = (p) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  const repoArgs = (a) => {
    const vals = (key) => a.filter((x) => x.startsWith(`--${key}=`)).flatMap((x) => x.slice(key.length + 3).split(','));
    return { dis: vals('disablerepo'), en: [...vals('enablerepo'), ...vals('repo')], only: vals('repo').length > 0 };
  };
  const enabledRepos = (a) => {
    const { dis, en, only } = repoArgs(a);
    return repoFiles().map((r) => {
      let on = r.enabled;
      if (only) on = false;
      if (dis.some((p) => globRe(p).test(r.id))) on = false;
      if (en.some((p) => globRe(p).test(r.id))) on = true;
      return { ...r, on };
    });
  };
  const metaErrors = (repos) => {
    const out = [];
    // 폐쇄망(S.offline): 인터넷 저장소는 이름 풀이부터 실패한다. 첫 번째 것에서 멈춘다 (실제 dnf 도 그렇다)
    const online = S.offline ? repos.filter((r) => r.on && !(r.baseurl || '').startsWith('file://')) : [];
    const net = online.find((r) => r.id === 'baseos') || online[0];
    if (net) {
      const url = net.mirror || net.baseurl || 'https://mirrors.rockylinux.org/mirrorlist';
      const host = url.replace(/^\w+:\/\//, '').split('/')[0];
      out.push(`${net.name}${' '.repeat(Math.max(1, 46 - net.name.length))}0.0  B/s |   0  B     00:00`, `Errors during downloading metadata for repository '${net.id}':`, `  - Curl error (6): Couldn't resolve host name for ${url} [Could not resolve host: ${host}]`, `Error: Failed to download metadata for repo '${net.id}': Cannot prepare internal mirrorlist: Curl error (6): Couldn't resolve host name for ${url} [Could not resolve host: ${host}]`);
      return out;
    }
    repos.filter((r) => r.on && r.baseurl && r.baseurl.startsWith('file://')).forEach((r) => {
      const p = r.baseurl.replace(/^file:\/\//, '').replace(/\/$/, '');
      if (!getNode([...p.split('/').filter(Boolean), 'repodata', 'repomd.xml'])) {
        out.push(`Errors during downloading metadata for repository '${r.id}':`, `  - Curl error (37): Couldn't read a file:// file for file://${p}/repodata/repomd.xml [Couldn't open file ${p}/repodata/repomd.xml]`, `Error: Failed to download metadata for repo '${r.id}': Cannot download repomd.xml: Curl error (37): Couldn't read a file:// file for file://${p}/repodata/repomd.xml`);
        out.push({ t: p.startsWith('/mnt') ? `(힌트: ISO가 ${p.split('/').slice(0, 3).join('/')} 에 마운트돼 있는지 mount | grep iso 로 확인하세요)` : '(힌트: 그 폴더에 createrepo_c 를 실행해 repodata 를 만들었는지 확인하세요)', c: 'dim' });
      }
    });
    return out;
  };
  const baseDnf = C.dnf;
  C.dnf = C.yum = (a, stdin) => {
    const words = a.filter((x) => !x.startsWith('-'));
    const sub = words[0];
    const repos = enabledRepos(a);
    if (sub === 'repolist') {
      const all = words[1] === 'all' || a.includes('--all');
      const errs = metaErrors(repos);
      if (errs.length) return E(errs, 1);
      const list = repos.filter((r) => all || r.on);
      return R([all ? 'repo id                         repo name                                          status' : 'repo id                         repo name', ...list.map((r) => `${pad(r.id, 31)} ${all ? `${pad(r.name, 50)} ${r.on ? 'enabled' : 'disabled'}` : r.name}`)]);
    }
    if (sub === 'download') {
      const di = a.find((x) => x.startsWith('--destdir=') || x.startsWith('--downloaddir='));
      const dest = di ? di.split('=')[1] : '.';
      const pk = words.slice(1);
      if (!pk.length) return E('Error: Must specify a package to download', 1);
      const errs = metaErrors(repos); if (errs.length) return E(errs, 1);
      const destParts = resolve(dest);
      const parent = getNode(destParts.slice(0, -1));
      if (!getNode(destParts) && !parent) return E(`Error: ${dest}: No such file or directory`, 1);
      if (!isRoot() && !('/' + destParts.join('/')).startsWith(`/home/${S.stack[S.stack.length - 1].user}`) && !('/' + destParts.join('/')).startsWith('/tmp')) return E(`[Errno 13] Permission denied: '${dest}'`, 1);
      const d = mkdirp(destParts);
      const names = [];
      for (const n of pk) {
        if (!PACKAGES[n]) return E([`No package ${n} available.`, `Error: No packages marked for download.`], 1);
        names.push(`${n}-${PACKAGES[n][0]}.x86_64.rpm`);
        if (a.includes('--resolve')) (DEPS[n] || []).forEach((dep) => names.push(`${dep}-${PACKAGES[n][0]}.x86_64.rpm`));
      }
      const uniq = [...new Set(names)];
      uniq.forEach((nm) => { d.children[nm] = { type: 'file', content: '', mode: '644', owner: S.stack[S.stack.length - 1].user, mtime: now(), size: 120_000 }; });
      return R([`Last metadata expiration check: 0:05:12 ago.`, ...uniq.map((nm) => `(${uniq.indexOf(nm) + 1}/${uniq.length}): ${pad(nm, 52)} 2.4 MB/s | 118 kB     00:00`)]);
    }
    if (sub === 'config-manager' && (a.some((x) => x.startsWith('--set-disabled')) || a.some((x) => x.startsWith('--set-enabled')))) {
      if (!isRoot()) return needRoot('dnf');
      const off = a.some((x) => x.startsWith('--set-disabled'));
      const ids = words.slice(1);
      if (!ids.length) return E('Error: No matching repo to modify.', 1);
      const known = repoFiles().map((r) => r.id);
      const miss = ids.filter((id) => !known.some((k) => globRe(id).test(k)));
      if (miss.length) return E(`Error: No matching repo to modify: ${miss.join(', ')}.`, 1);
      known.filter((k) => ids.some((id) => globRe(id).test(k))).forEach((k) => {
        S.repoOff = off ? [...new Set([...S.repoOff, k])] : S.repoOff.filter((x) => x !== k);
      });
      return R([]);
    }
    if (['install', 'makecache', 'update', 'upgrade', 'reinstall'].includes(sub)) {
      const errs = metaErrors(repos); if (errs.length) return E(errs, 1);
      const anyOn = repos.some((r) => r.on);
      if (!anyOn) return E(['Error: There are no enabled repositories in "/etc/yum.repos.d", "/etc/yum/repos.d", "/etc/distro.repos.d".'], 1);
      const onlyLocal = repos.filter((r) => r.on).every((r) => r.baseurl && r.baseurl.startsWith('file://'));
      if (sub === 'install' && onlyLocal) {
        const missing = words.slice(1).filter((n) => PACKAGES[n] && !['baseos', 'appstream'].includes(PACKAGES[n][4]) && !repos.some((r) => r.on && getNode([...r.baseurl.replace(/^file:\/\//, '').split('/').filter(Boolean), `${n}-${PACKAGES[n][0]}.x86_64.rpm`])));
        if (missing.length) return E([`No match for argument: ${missing.join(' ')}`, `Error: Unable to find a match: ${missing.join(' ')}`, { t: '(켜 둔 로컬 저장소에는 BaseOS·AppStream 패키지만 있어요)', c: 'dim' }], 1);
      }
    }
    return baseDnf(a, stdin);
  };

  C.createrepo_c = C.createrepo = (a) => {
    const target = a.filter((x) => !x.startsWith('-'))[0];
    if (!target) return E('Must specify exactly one directory to index.', 1);
    const parts = resolve(target); const d = getNode(parts);
    if (!d || d.type !== 'dir') return E(`Directory ${target} must exist`, 1);
    if (!isRoot() && d.owner !== S.stack[S.stack.length - 1].user) return E(`Cannot create temporary directory ${'/' + parts.join('/')}/.repodata/: Permission denied`, 1);
    let count = 0;
    const walk = (n) => Object.entries(n.children).forEach(([nm, c]) => { if (c.type === 'dir' && nm !== 'repodata') walk(c); else if (nm.endsWith('.rpm')) count += 1; });
    walk(d);
    const upd = a.includes('--update') && d.children.repodata;
    d.children.repodata = dir({ 'repomd.xml': file('<?xml version="1.0" encoding="UTF-8"?>\n<repomd xmlns="http://linux.duke.edu/metadata/repo">'), 'primary.xml.zst': file(''), 'filelists.xml.zst': file(''), 'other.xml.zst': file('') });
    return R([...(upd ? ['Loaded information about 0 packages'] : []), 'Directory walk started', `Directory walk done - ${count} packages`, ...(upd ? [`Loaded information about ${count} packages`] : []), `Temporary output repo path: ${'/' + parts.join('/')}/.repodata/`, 'Preparing sqlite DBs', 'Pool started (with 5 workers)', 'Pool finished']);
  };

// ---------- 디스크: LVM, mkfs, blkid ----------
  // 크기는 MiB 정수. PE(익스텐트)는 4MiB, PV마다 메타데이터로 4MiB를 뺀다.
  const LV = S.lvm;
  const pvSize = (d) => LV.disks[d].size - 4;
  const vgSize = (vg) => LV.vgs[vg].pvs.reduce((t, d) => t + pvSize(d), 0);
  const vgUsed = (vg) => Object.values(LV.vgs[vg].lvs).reduce((t, l) => t + l.size, 0);
  const vgFree = (vg) => vgSize(vg) - vgUsed(vg);
  const gsz = (mib) => { const g = mib / 1024; const s = g.toFixed(2); return `${+s > g + 1e-9 ? '<' : ''}${s}g`; };
  const gib = (mib) => `${(mib / 1024).toFixed(2)} GiB`;
  const dfh = (mib) => (mib >= 10240 ? `${Math.round(mib / 1024)}G` : mib >= 1024 ? `${(mib / 1024).toFixed(1)}G` : `${Math.round(mib)}M`);
  const isMounted = (key) => S.mounts.find((m) => m.dev === key);
  const vgOf = (d) => Object.keys(LV.vgs).find((v) => LV.vgs[v].pvs.includes(d));
  function blk(p) {
    if (!p) return null;
    let m = p.match(/^\/dev\/(sd[b-z])$/);
    if (m && LV.disks[m[1]]) return { key: m[1], obj: LV.disks[m[1]], mapper: p, kind: 'disk' };
    m = p.match(/^\/dev\/mapper\/(\w+)-(\w+)$/) || p.match(/^\/dev\/(\w+)\/(\w+)$/) || p.match(/^(\w+)\/(\w+)$/);
    if (m && LV.vgs[m[1]] && LV.vgs[m[1]].lvs[m[2]]) return { key: `${m[1]}/${m[2]}`, obj: LV.vgs[m[1]].lvs[m[2]], mapper: `/dev/mapper/${m[1]}-${m[2]}`, kind: 'lv', vg: m[1], lv: m[2] };
    return null;
  }
  const blkByUuid = (u) => {
    for (const [d, o] of Object.entries(LV.disks)) if (o.uuid === u) return blk(`/dev/${d}`);
    for (const [v, g] of Object.entries(LV.vgs)) for (const [l, o] of Object.entries(g.lvs)) if (o.uuid === u) return blk(`/dev/${v}/${l}`);
    return null;
  };
  // 크기 문자열 → MiB. 단위 없으면 MiB (lvcreate -L 기본 단위)
  const mib = (s) => { const m = String(s).match(/^(\d+(?:\.\d+)?)([kmgt]?)b?$/i); if (!m) return NaN; return Math.ceil((+m[1] * ({ '': 1, k: 1 / 1024, m: 1, g: 1024, t: 1024 * 1024 })[m[2].toLowerCase()]) / 4) * 4; };
  const extentsArg = (s, vg, cur = 0) => {
    const m = String(s).match(/^(\+)?(\d+)%(FREE|VG)$/i);
    if (m) { const base = m[3].toUpperCase() === 'FREE' ? vgFree(vg) : vgSize(vg); const v = Math.floor((base * +m[2]) / 100 / 4) * 4; return m[1] ? cur + v : v; }
    const n = String(s).match(/^(\+)?(\d+)$/); if (n) return n[1] ? cur + +n[2] * 4 : +n[2] * 4;
    return NaN;
  };
  const optVal = (a, short, long) => { const i = a.findIndex((x) => x === short || x === long); if (i >= 0) return a[i + 1]; const eq = a.find((x) => x.startsWith(`${long}=`)); return eq ? eq.split('=')[1] : (a.find((x) => x.startsWith(short) && x.length > short.length && short.length === 2) || '').slice(2) || undefined; };
  const posOf = (a, withVal) => a.filter((x, i) => !x.startsWith('-') && !(i > 0 && withVal.includes(a[i - 1])));
  const lvmRoot = () => (isRoot() ? null : E(`  WARNING: Running as a non-root user. Functionality may be unavailable.\n  /run/lock/lvm/P_global:aux: open failed: Permission denied`.split('\n'), 5));
  const newUuid = (seed) => uuid(seed + Date.now() + Math.random());

  const takeDisk = (dev, out) => {
    const m = dev.match(/^\/dev\/(sd[a-z])$/);
    if (!m || !LV.disks[m[1]]) return `  No device found for ${dev}.${m && m[1] === 'sda' ? ' (sda는 OS가 쓰는 디스크예요. 새 디스크는 sdb, sdc)' : ''}`;
    const d = LV.disks[m[1]];
    if (d.fs) return `  Cannot use ${dev}: device has a signature (${d.fs}). (wipefs -a ${dev} 로 지운 뒤 쓰세요. 데이터는 사라집니다)`;
    const owner = vgOf(m[1]); if (owner) return `  Physical volume '${dev}' is already in volume group '${owner}'`;
    if (!d.pv) { d.pv = true; if (out) out.push(`  Physical volume "${dev}" successfully created.`); }
    return null;
  };
  C.pvcreate = (a) => {
    const r = lvmRoot(); if (r) return r;
    const devs = posOf(a, []); if (!devs.length) return E('  Please enter a physical volume path.', 3);
    const out = [];
    for (const dev of devs) {
      const m = dev.match(/^\/dev\/(sd[a-z])$/); const d = m && LV.disks[m[1]];
      if (d && d.pv && !vgOf(m[1])) { out.push(`  Physical volume "${dev}" successfully created.`); continue; }
      const e = takeDisk(dev, out); if (e) return E([e], 5, out);
    }
    return R(out);
  };
  C.vgcreate = (a) => {
    const r = lvmRoot(); if (r) return r;
    const [vg, ...devs] = posOf(a, ['-s']);
    if (!vg || !devs.length) return E('  Please provide volume group name and physical volumes', 3);
    if (!/^[\w.+-]+$/.test(vg)) return E(`  New volume group name "${vg}" is invalid.`, 3);
    if (LV.vgs[vg] || vg === 'rl') return E(`  A volume group called ${vg} already exists.`, 5);
    const out = [];
    for (const dev of devs) { const e = takeDisk(dev, out); if (e) return E([e], 5, out); }
    LV.vgs[vg] = { pvs: devs.map((x) => x.slice(5)), lvs: {} };
    out.push(`  Volume group "${vg}" successfully created`);
    return R(out);
  };
  C.vgextend = (a) => {
    const r = lvmRoot(); if (r) return r;
    const [vg, ...devs] = posOf(a, []);
    if (!LV.vgs[vg]) return E(`  Volume group "${vg || ''}" not found`, 5);
    if (!devs.length) return E('  Please enter physical volume(s)', 3);
    const out = [];
    for (const dev of devs) { const e = takeDisk(dev, out); if (e) return E([e], 5, out); }
    LV.vgs[vg].pvs.push(...devs.map((x) => x.slice(5)));
    out.push(`  Volume group "${vg}" successfully extended`);
    return R(out);
  };
  C.lvcreate = (a) => {
    const r = lvmRoot(); if (r) return r;
    const name = optVal(a, '-n', '--name') || `lvol${Object.values(LV.vgs).reduce((t, g) => t + Object.keys(g.lvs).length, 0)}`;
    const vg = posOf(a, ['-n', '--name', '-L', '--size', '-l', '--extents'])[0];
    if (!vg) return E('  Please specify a volume group to use.', 3);
    if (!LV.vgs[vg]) return E(`  Volume group "${vg}" not found`, 5);
    if (LV.vgs[vg].lvs[name]) return E(`  Logical Volume "${name}" already exists in volume group "${vg}"`, 5);
    const L = optVal(a, '-L', '--size'); const l = optVal(a, '-l', '--extents');
    if (!L && !l) return E('  Please specify either size or extents', 3);
    const size = L ? mib(L) : extentsArg(l, vg);
    if (!size || Number.isNaN(size)) return E(`  Invalid argument for --size: ${L || l}`, 3);
    if (size > vgFree(vg)) return E(`  Volume group "${vg}" has insufficient free space (${vgFree(vg) / 4} extents): ${size / 4} required.`, 5);
    LV.vgs[vg].lvs[name] = { size, fs: null, fsSize: 0, files: null, uuid: null };
    return R([`  Logical volume "${name}" created.`]);
  };
  const growFs = (b, out) => {
    const lv = b.obj; if (!lv.fs || lv.fsSize === lv.size) return;
    const mnt = isMounted(b.key);
    out.push(`  File system ${lv.fs} found on ${b.key}${mnt ? ` mounted at ${mnt.target}` : ''}.`, `  Extending file system ${lv.fs} to ${gib(lv.size)} (${lv.size * 1048576} bytes) on ${b.key}...`);
    if (lv.fs === 'xfs') out.push(`xfs_growfs ${b.mapper.replace('/mapper/', '/').replace(/-(\w+)$/, '/$1')}`, `data blocks changed from ${lv.fsSize * 256} to ${lv.size * 256}`);
    else out.push(`resize2fs ${b.mapper}`, `The filesystem on ${b.mapper} is now ${lv.size * 256} (4k) blocks long.`);
    out.push(`  Extended file system ${lv.fs} on ${b.key}.`);
    lv.fsSize = lv.size;
  };
  C.lvextend = C.lvresize = (a) => {
    const r = lvmRoot(); if (r) return r;
    const target = posOf(a, ['-L', '--size', '-l', '--extents'])[0]; const b = blk(target || '');
    if (!b || b.kind !== 'lv') return E(`  Failed to find logical volume "${target || ''}"`, 5);
    const L = optVal(a, '-L', '--size'); const l = optVal(a, '-l', '--extents');
    const cur = b.obj.size;
    let size = L ? (L.startsWith('+') ? cur + mib(L.slice(1)) : mib(L)) : l ? extentsArg(l, b.vg, cur) : NaN;
    if (Number.isNaN(size)) return E('  Please specify either size or extents but not both.', 3);
    if (size <= cur) return E(`  New size given (${size / 4} extents) not larger than existing size (${cur / 4} extents)`, 5);
    if (size - cur > vgFree(b.vg)) return E(`  Insufficient free space: ${(size - cur) / 4} extents needed, but only ${vgFree(b.vg) / 4} available (vgextend ${b.vg} /dev/sdc 처럼 디스크를 먼저 넣으세요)`, 5);
    size = Math.ceil(size / 4) * 4;
    b.obj.size = size;
    const out = [`  Size of logical volume ${b.key} changed from ${gib(cur)} (${cur / 4} extents) to ${gib(size)} (${size / 4} extents).`, `  Logical volume ${b.key} successfully resized.`];
    if (a.includes('-r') || a.includes('--resizefs')) growFs(b, out);
    else if (b.obj.fs) out.push({ t: `(파일시스템은 아직 ${gib(b.obj.fsSize)} 그대로예요. ${b.obj.fs === 'xfs' ? `xfs_growfs ${isMounted(b.key)?.target || '마운트위치'}` : `resize2fs ${b.mapper}`} 로 늘리거나, 다음엔 lvextend -r 을 쓰세요)`, c: 'dim' });
    return R(out);
  };
  C.lvreduce = (a) => {
    const r = lvmRoot(); if (r) return r;
    const b = blk(posOf(a, ['-L', '--size', '-l', '--extents'])[0] || '');
    if (!b || b.kind !== 'lv') return E('  Failed to find logical volume', 5);
    if (b.obj.fs === 'xfs') return E([`  File system xfs found on ${b.key}.`, '  File system reduce is required and not supported (xfs).', { t: '(xfs는 줄일 수 없어요. 백업 → 새로 만들기 → 복원이 유일한 방법입니다)', c: 'dim' }], 5);
    if (b.obj.fs && !a.includes('-r')) return E([`  File system ${b.obj.fs} found on ${b.key}.`, '  File system reduce is required (see resize2fs or --resizefs.)'], 5);
    const L = optVal(a, '-L', '--size'); const size = L && L.startsWith('-') ? b.obj.size - mib(L.slice(1)) : mib(L || '');
    if (!size || Number.isNaN(size) || size >= b.obj.size || size <= 0) return E('  New size is not smaller than existing size.', 5);
    if (b.obj.fs && isMounted(b.key)) return E(`  File system ${b.obj.fs} found on ${b.key} mounted at ${isMounted(b.key).target}. 줄이기 전에 umount 하세요.`, 5);
    const cur = b.obj.size; b.obj.size = size; if (b.obj.fs) b.obj.fsSize = size;
    return R([`  Size of logical volume ${b.key} changed from ${gib(cur)} (${cur / 4} extents) to ${gib(size)} (${size / 4} extents).`, `  Logical volume ${b.key} successfully resized.`]);
  };
  C.lvremove = (a) => {
    const r = lvmRoot(); if (r) return r;
    const b = blk(posOf(a, [])[0] || '');
    if (!b || b.kind !== 'lv') return E('  Failed to find logical volume', 5);
    if (isMounted(b.key)) return E(`  Logical volume ${b.key} contains a filesystem in use.`, 5);
    const go = () => { delete LV.vgs[b.vg].lvs[b.lv]; return R([`  Logical volume "${b.lv}" successfully removed.`]); };
    if (a.includes('-y') || a.includes('-f')) return go();
    return R([], 0, { ask: { prompt: `Do you really want to remove active logical volume ${b.key}? [y/n]: `, handle: (ans) => (/^y/i.test(ans.trim()) ? go() : E(`  Logical volume ${b.lv} not removed.`, 5)) } });
  };
  C.vgremove = (a) => {
    const r = lvmRoot(); if (r) return r;
    const vg = posOf(a, [])[0];
    if (!LV.vgs[vg]) return E(`  Volume group "${vg || ''}" not found`, 5);
    if (Object.keys(LV.vgs[vg].lvs).length) return E(`  Volume group "${vg}" still contains ${Object.keys(LV.vgs[vg].lvs).length} logical volume(s). 먼저 lvremove 하세요.`, 5);
    delete LV.vgs[vg]; return R([`  Volume group "${vg}" successfully removed`]);
  };
  C.pvs = () => {
    const rows = [['/dev/sda2', 'rl', '<39.00g', '0 ']];
    Object.keys(LV.disks).filter((d) => LV.disks[d].pv).forEach((d) => {
      const vg = vgOf(d); let free = pvSize(d);
      if (vg) { let used = vgUsed(vg); for (const p of LV.vgs[vg].pvs) { const take = Math.min(used, pvSize(p)); if (p === d) { free = pvSize(p) - take; break; } used -= take; } }
      rows.push([`/dev/${d}`, vg || '', vg ? gsz(pvSize(d)) : gsz(LV.disks[d].size), vg ? (free ? gsz(free) : '0 ') : gsz(LV.disks[d].size)]);
    });
    return R(['  PV         VG     Fmt  Attr PSize   PFree  ', ...rows.map(([p, v, sz, f]) => `  ${pad(p, 10)} ${pad(v, 6)} lvm2 a--  ${sz.padStart(7)} ${f.padStart(7)}`)]);
  };
  C.vgs = () => R(['  VG     #PV #LV #SN Attr   VSize   VFree  ', ...Object.keys(LV.vgs).map((v) => `  ${pad(v, 6)} ${String(LV.vgs[v].pvs.length).padStart(3)} ${String(Object.keys(LV.vgs[v].lvs).length).padStart(3)}   0 wz--n- ${gsz(vgSize(v)).padStart(7)} ${(vgFree(v) ? gsz(vgFree(v)) : '0 ').padStart(6)}`), '  rl       1   2   0 wz--n- <39.00g     0 ']);
  C.lvs = () => {
    const rows = [];
    Object.entries(LV.vgs).forEach(([v, g]) => Object.entries(g.lvs).forEach(([l, o]) => rows.push([l, v, `-wi-a${isMounted(`${v}/${l}`) ? 'o' : '-'}----`, gsz(o.size)])));
    rows.push(['root', 'rl', '-wi-ao----', '35.00g'], ['swap', 'rl', '-wi-ao----', '4.00g']);
    return R(['  LV     VG     Attr       LSize   Pool Origin Data%  Meta%  Move Log Cpy%Sync Convert', ...rows.map(([l, v, at, s]) => `  ${pad(l, 6)} ${pad(v, 6)} ${at} ${s.padStart(7)}`)]);
  };
  C.vgdisplay = (a) => {
    const vg = posOf(a, [])[0] || Object.keys(LV.vgs)[0];
    if (!LV.vgs[vg]) return E(`  Volume group "${vg || ''}" not found`, 5);
    return R(['  --- Volume group ---', `  VG Name               ${vg}`, '  Format                lvm2', `  Cur LV                ${Object.keys(LV.vgs[vg].lvs).length}`, `  Cur PV                ${LV.vgs[vg].pvs.length}`, `  VG Size               ${gsz(vgSize(vg)).replace('g', ' GiB')}`, '  PE Size               4.00 MiB', `  Total PE              ${vgSize(vg) / 4}`, `  Alloc PE / Size       ${vgUsed(vg) / 4} / ${gib(vgUsed(vg))}`, `  Free  PE / Size       ${vgFree(vg) / 4} / ${gib(vgFree(vg))}`]);
  };
  const mkfs = (fs, a) => {
    if (!isRoot()) return E(`mkfs.${fs}: cannot open ${posOf(a, ['-L'])[0] || ''}: Permission denied`, 1);
    const dev = posOf(a, ['-L', '-t'])[0]; const b = blk(dev || '');
    if (!dev) return E(`usage: mkfs.${fs} [options] device`, 1);
    if (!b) return E(`mkfs.${fs}: cannot open ${dev}: No such file or directory`, 1);
    if (b.kind === 'disk' && b.obj.pv) return E([`mkfs.${fs}: ${dev} appears to contain an existing filesystem (LVM2_member).`, `mkfs.${fs}: Use the -f option to force overwrite.`, { t: '(이 디스크는 LVM에 쓰고 있어요. 파일시스템은 LV(/dev/VG이름/LV이름)에 만드세요)', c: 'dim' }], 1);
    if (isMounted(b.key)) return E(`mkfs.${fs}: ${dev} contains a mounted filesystem`, 1);
    if (b.obj.fs && fs === 'xfs' && !a.includes('-f')) return E([`mkfs.xfs: ${dev} appears to contain an existing filesystem (${b.obj.fs}).`, 'mkfs.xfs: Use the -f option to force overwrite.'], 1);
    const size = b.kind === 'disk' ? b.obj.size : b.obj.size;
    Object.assign(b.obj, { fs, fsSize: size, files: {}, uuid: newUuid(dev) });
    const blocks = size * 256;
    if (fs === 'xfs') return R([`meta-data=${dev.padEnd(22)} isize=512    agcount=4, agsize=${blocks / 4} blks`, '         =                       sectsz=512   attr=2, projid32bit=1', '         =                       crc=1        finobt=1, sparse=1, rmapbt=0', '         =                       reflink=1    bigtime=1 inobtcount=1 nrext64=0', `data     =                       bsize=4096   blocks=${blocks}, imaxpct=25`, '         =                       sunit=0      swidth=0 blks', 'naming   =version 2              bsize=4096   ascii-ci=0, ftype=1', `log      =internal log           bsize=4096   blocks=${Math.min(16384, Math.max(2560, blocks / 160))}, version=2`, '         =                       sectsz=512   sunit=0 blks, lazy-count=1', 'realtime =none                   extsz=4096   blocks=0, rtextents=0']);
    return R(['mke2fs 1.46.5 (30-Dec-2021)', `Creating filesystem with ${blocks} 4k blocks and ${size * 64} inodes`, `Filesystem UUID: ${b.obj.uuid}`, 'Allocating group tables: done', 'Writing inode tables: done', 'Creating journal (16384 blocks): done', 'Writing superblocks and filesystem accounting information: done']);
  };
  C['mkfs.xfs'] = (a) => mkfs('xfs', a);
  C['mkfs.ext4'] = (a) => mkfs('ext4', a);
  C.mkfs = (a) => { const t = optVal(a, '-t', '--type'); if (!['xfs', 'ext4'].includes(t)) return E('mkfs: 체험판은 -t xfs 또는 -t ext4 만 지원해요 (mkfs.xfs, mkfs.ext4 도 됩니다)', 1); return mkfs(t, a.filter((x, i) => x !== '-t' && a[i - 1] !== '-t')); };
  C.wipefs = (a) => {
    if (!isRoot()) return E('wipefs: Permission denied', 1);
    const b = blk(posOf(a, [])[0] || ''); if (!b) return E('wipefs: 장치를 찾을 수 없어요', 1);
    if (isMounted(b.key)) return E(`wipefs: error: ${b.mapper}: probing initialization failed: Device or resource busy`, 1);
    if (b.kind === 'disk' && vgOf(b.key)) return E(`wipefs: ${b.mapper} 는 볼륨 그룹 ${vgOf(b.key)} 에 들어 있어요`, 1);
    const had = b.obj.fs || (b.obj.pv ? 'LVM2_member' : null);
    Object.assign(b.obj, { fs: null, fsSize: 0, files: null, uuid: null, pv: false });
    return R(had && a.includes('-a') ? [`${b.mapper}: 4 bytes were erased at offset 0x00000000 (${had})`] : []);
  };
  C.blkid = (a) => {
    const rows = [['/dev/sda1', 'UUID="3f1c2a7e-9b1d-4c55-8a4e-2d5e7b6a9c01" BLOCK_SIZE="512" TYPE="xfs" PARTUUID="a7c3e0b1-01"'], ['/dev/sda2', 'UUID="Qm3x7R-2bVd-lT9q-8KsW-cE4f-Zp1y-Hn6uJk" TYPE="LVM2_member" PARTUUID="a7c3e0b1-02"'], ['/dev/mapper/rl-root', 'UUID="9d1e4c2a-6b7f-4e3a-8c5d-2f1a0b9e8d7c" BLOCK_SIZE="512" TYPE="xfs"'], ['/dev/mapper/rl-swap', 'UUID="1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e" TYPE="swap"']];
    Object.entries(LV.disks).forEach(([d, o]) => { if (o.pv) rows.push([`/dev/${d}`, `UUID="${uuid(d)}" TYPE="LVM2_member"`]); else if (o.fs) rows.push([`/dev/${d}`, `UUID="${o.uuid}" BLOCK_SIZE="512" TYPE="${o.fs}"`]); });
    Object.entries(LV.vgs).forEach(([v, g]) => Object.entries(g.lvs).forEach(([l, o]) => { if (o.fs) rows.push([`/dev/mapper/${v}-${l}`, `UUID="${o.uuid}" BLOCK_SIZE="512" TYPE="${o.fs}"`]); }));
    const want = posOf(a, ['-s', '-o']);
    if (!want.length) return R(rows.map(([d, v]) => `${d}: ${v}`));
    const out = [];
    want.forEach((w) => { const b = blk(w); const key = b ? b.mapper : w; const row = rows.find(([d]) => d === key); if (row) out.push(`${w}: ${row[1]}`); });
    return out.length ? R(out) : E([], 2);
  };
  C.xfs_growfs = (a) => {
    const t = posOf(a, [])[0] || '';
    const tp = '/' + resolve(t).join('/');
    const m = S.mounts.find((x) => x.dev && (x.target === tp || x.src === t || blk(t)?.key === x.dev));
    if (!m || m.type !== 'xfs') return E(`xfs_growfs: ${t} is not a mounted XFS filesystem`, 1);
    const b = blk(m.src); const o = b.obj;
    const out = [`meta-data=${m.src.padEnd(22)} isize=512    agcount=4, agsize=${(o.fsSize * 256) / 4} blks`, `data     =                       bsize=4096   blocks=${o.fsSize * 256}, imaxpct=25`];
    if (o.size > o.fsSize) { out.push(`data blocks changed from ${o.fsSize * 256} to ${o.size * 256}`); o.fsSize = o.size; }
    return R(out);
  };
  C.resize2fs = (a) => {
    const b = blk(posOf(a, [])[0] || '');
    if (!b || b.obj.fs !== 'ext4') return E(`resize2fs: Bad magic number in super-block while trying to open ${posOf(a, [])[0] || ''}`, 1);
    if (b.obj.size === b.obj.fsSize) return R([`The filesystem is already ${b.obj.size * 256} (4k) blocks long.  Nothing to do!`]);
    b.obj.fsSize = b.obj.size;
    return R(['resize2fs 1.46.5 (30-Dec-2021)', `Filesystem at ${b.mapper} is mounted on ${isMounted(b.key)?.target || '-'}; on-line resizing required`, `The filesystem on ${b.mapper} is now ${b.obj.size * 256} (4k) blocks long.`]);
  };

  // ---------- NFS ----------
  const parseExports = () => (getNode(['etc', 'exports'])?.content || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [path, ...cl] = l.split(/\s+/);
    return { path: path.replace(/\/$/, '') || '/', clients: cl.map((c) => { const m = c.match(/^([^(]*)(?:\((.*)\))?$/); return { host: m[1] || '*', opts: m[2] || 'ro' }; }) };
  });
  const fullOpts = (o) => {
    const set = o.split(',');
    return [set.includes('async') ? 'async' : 'sync', 'wdelay', 'hide', 'no_subtree_check', 'sec=sys', set.includes('rw') ? 'rw' : 'ro', 'secure', set.includes('no_root_squash') ? 'no_root_squash' : 'root_squash', 'no_all_squash'].join(',');
  };
  C.exportfs = (a) => {
    if (!isRoot()) return E('exportfs: could not open /var/lib/nfs/.etab.lock for locking: errno 13 (Permission denied)', 1);
    const fl = new Set(a.filter((x) => /^-[a-z]+$/.test(x)).flatMap((x) => x.slice(1).split('')));
    if (fl.has('u')) { S.exports = []; return R([]); }
    if (fl.has('r') || fl.has('a')) {
      const list = parseExports(); const out = []; const err = [];
      list.forEach((e) => {
        if (!getNode(e.path.split('/').filter(Boolean))) { err.push(`exportfs: Failed to stat ${e.path}: No such file or directory`); return; }
        if (fl.has('v')) e.clients.forEach((c) => out.push(`exporting ${c.host}:${e.path}`));
      });
      S.exports = list.filter((e) => getNode(e.path.split('/').filter(Boolean)));
      if (!list.length) out.push({ t: '(/etc/exports 가 비어 있어요. 예: echo "/srv/share 192.0.2.0/24(rw,sync)" >> /etc/exports)', c: 'dim' });
      return err.length ? E(err, 1, out) : R(out);
    }
    const cur = S.exports || [];
    return R(cur.flatMap((e) => e.clients.map((c) => (fl.has('v') ? `${pad(e.path, 16)}\t${c.host}(${fullOpts(c.opts)})` : `${pad(e.path, 16)}\t${c.host}`))));
  };
  const localHost = (h) => ['localhost', '127.0.0.1', S.hostname, 'rocky', ...N.cons.filter((c) => c.active && c.addr).map((c) => c.addr.split('/')[0])].includes(h);
  C.showmount = (a) => {
    const host = posOf(a, [])[0] || 'localhost';
    if (!localHost(host)) return E(`clnt_create: RPC: Unknown host (체험판은 이 서버(localhost)의 NFS만 볼 수 있어요)`, 1);
    if (!S.services['nfs-server']?.active) return E('clnt_create: RPC: Program not registered', 1);
    const cur = S.exports || [];
    return R([`Export list for ${host}:`, ...cur.map((e) => `${pad(e.path, 16)} ${e.clients.map((c) => c.host).join(',')}`)]);
  };
  const baseSystemctl = C.systemctl;
  C.systemctl = (a, stdin) => {
    const r = baseSystemctl(a, stdin);
    if (a.some((x) => /^nfs-server(\.service)?$/.test(x)) && S.services['nfs-server']?.active && a.some((x) => ['start', 'restart', 'reload', 'enable'].includes(x))) S.exports = parseExports().filter((e) => getNode(e.path.split('/').filter(Boolean)));
    return r;
  };
  function mountNfs(src, tp, tn, opts) {
    const [host, rpath] = src.split(':');
    if (!installed('nfs-utils')) return E(`mount: ${tp}: bad option; for several filesystems (e.g. nfs, cifs) you might need a /sbin/mount.<type> helper program. (dnf install -y nfs-utils)`, 32);
    if (!localHost(host)) return E(`mount.nfs: Failed to resolve server ${host}: Name or service not known (체험판은 localhost 의 NFS만 연결할 수 있어요)`, 32);
    if (!S.services['nfs-server']?.active) return E('mount.nfs: Connection refused', 32);
    const exp = (S.exports || []).find((e) => e.path === (rpath.replace(/\/$/, '') || '/'));
    if (!exp) return E(`mount.nfs: access denied by server while mounting ${src}${parseExports().some((e) => e.path === rpath.replace(/\/$/, '')) ? ' (/etc/exports 를 고친 뒤 exportfs -r 을 했는지 확인하세요)' : ''}`, 32);
    if (S.mounts.find((m) => m.target === tp)) return E(`mount.nfs: ${tp} is busy or already mounted`, 32);
    const dn = getNode(exp.path.split('/').filter(Boolean));
    S.mounts.push({ src, target: tp, type: 'nfs4', nfs: true, opts: `${opts && /ro/.test(opts) ? 'ro' : 'rw'},relatime,vers=4.2,rsize=1048576,wsize=1048576,namlen=255,hard,proto=tcp,timeo=600,retrans=2,sec=sys,local_lock=none`, saved: tn.children });
    tn.children = dn.children;
    return R([]);
  }
  function mountDev(b, tp, tn, opts) {
    const on = isMounted(b.key);
    if (on) return E(`mount: ${tp}: ${b.mapper} already mounted on ${on.target}.`, 32);
    if (S.mounts.find((m) => m.target === tp)) return E(`mount: ${tp}: mount point already in use.`, 32);
    if (b.kind === 'disk' && b.obj.pv) return E(`mount: ${tp}: unknown filesystem type 'LVM2_member'. (LVM 디스크는 LV를 마운트하세요)`, 32);
    if (!b.obj.fs) return E([`mount: ${tp}: wrong fs type, bad option, bad superblock on ${b.mapper}, missing codepage or helper program, or other error.`, { t: `(아직 파일시스템이 없어요. 먼저 mkfs.xfs ${b.mapper.replace('/mapper/', '/').replace(/-(\w+)$/, '/$1')})`, c: 'dim' }], 32);
    b.obj.files ||= {};
    S.mounts.push({ src: b.mapper, dev: b.key, target: tp, type: b.obj.fs, opts: b.obj.fs === 'xfs' ? 'rw,relatime,seclabel,attr2,inode64,logbufs=8,logbsize=32k,noquota' : 'rw,relatime,seclabel', saved: tn.children });
    tn.children = b.obj.files;
    void opts;
    return R([]);
  }

  // ---------- 스왑 ----------
  const sizeOf = (s) => { const m = String(s).match(/^(\d+)([KMGT]?)i?B?$/i); if (!m) return NaN; return +m[1] * ({ '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 })[m[2].toUpperCase()]; };
  const gibB = (b) => (b >= 1024 ** 3 ? `${+(b / 1024 ** 3).toFixed(1)} GiB` : `${Math.round(b / 1024 ** 2)} MiB`);
  const newFile = (path, bytes) => {
    const parts = resolve(path); const d = getNode(parts.slice(0, -1));
    if (!d || d.type !== 'dir') return `${path}: No such file or directory`;
    if (!isRoot()) return `${path}: Permission denied`;
    d.children[parts[parts.length - 1]] = { type: 'file', content: '', mode: '644', owner: 'root', mtime: now(), size: bytes };
    return null;
  };
  C.dd = (a) => {
    const o = Object.fromEntries(a.filter((x) => x.includes('=')).map((x) => x.split('=')));
    if (!o.of) return E('dd: 체험판은 of=파일 형태만 지원해요 (예: dd if=/dev/zero of=/swapfile bs=1M count=2048)', 1);
    const bs = sizeOf(o.bs || '512'); const count = +(o.count || 0);
    if (!count || Number.isNaN(bs)) return E(`dd: invalid number: '${o.count || o.bs}'`, 1);
    if (bs * count > 64 * 1024 ** 3) return E('dd: 체험판에서는 64G 까지만 만들 수 있어요', 1);
    const e = newFile(o.of, bs * count); if (e) return E(`dd: failed to open '${o.of}': ${e.split(': ').pop()}`, 1);
    const b = bs * count;
    return R([`${count}+0 records in`, `${count}+0 records out`, `${b} bytes (${(b / 1e9).toFixed(1)} GB, ${gibB(b)}) copied, ${(b / 7e8).toFixed(2)} s, 700 MB/s`]);
  };
  C.fallocate = (a) => {
    const li = a.indexOf('-l'); const size = sizeOf(a[li + 1] || ''); const path = a.filter((x, i) => !x.startsWith('-') && i !== li + 1)[0];
    if (li < 0 || Number.isNaN(size) || !path) return E('fallocate: no length argument specified', 1);
    const e = newFile(path, size); return e ? E(`fallocate: cannot open ${path}: ${e.split(': ').pop()}`, 1) : R([]);
  };
  const swapFile = (p) => getNode(resolve(p));
  C.mkswap = (a) => {
    const p = a.filter((x) => !x.startsWith('-'))[0];
    if (!p) return E('mkswap: no device specified', 1);
    if (!isRoot()) return E(`mkswap: cannot open ${p}: Permission denied`, 1);
    const n = swapFile(p); if (!n || n.type !== 'file') return E(`mkswap: cannot open ${p}: No such file or directory`, 1);
    n.swap = true;
    const bytes = (n.size || 0) - 4096;
    return R([`Setting up swapspace version 1, size = ${gibB(n.size || 0)} (${bytes} bytes)`, `no label, UUID=${uuid(p)}`], 0, n.mode !== '600' ? { err: [`mkswap: ${p}: insecure permissions 0${n.mode}, fix with: chmod 0600 ${p}`] } : {});
  };
  // 기본 swap 파티션(rl-swap = /dev/dm-1): S.noPartSwap 이 참이면 꺼진 상태
  const PART = ['/dev/dm-1', '/dev/mapper/rl-swap', '/dev/rl/swap'];
  const partOn = () => !S.noPartSwap;
  const swapTable = () => (partOn() || S.swaps.length ? ['NAME      TYPE      SIZE USED PRIO', ...(partOn() ? ['/dev/dm-1 partition   4G   0B   -2'] : []), ...S.swaps.map((s, i) => `${pad(s.path, 9)} file      ${pad(gibB(s.size).replace(' GiB', 'G').replace(' MiB', 'M'), 4).padStart(4)}   0B   -${i + 3}`)] : []);
  C.swapon = (a) => {
    if (!a.length || a.includes('--show') || a.includes('-s')) return R(a.includes('-s') ? ['Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority', ...(partOn() ? ['/dev/dm-1                               partition\t4153340\t\t0\t\t-2'] : []), ...S.swaps.map((s, i) => `${pad(s.path, 40)}file\t\t${Math.round(s.size / 1024)}\t\t0\t\t-${i + 3}`)] : swapTable());
    if (!isRoot()) return E(`swapon: ${a[0]}: swapon failed: Operation not permitted`, 1);
    const all = a.includes('-a');
    const paths = all ? fstabEntries().filter((e) => e[2] === 'swap' && e[0].startsWith('/')).map((e) => e[0]) : a.filter((x) => !x.startsWith('-'));
    const errs = []; const warns = [];
    paths.forEach((p) => {
      if (PART.includes(p)) { if (partOn() && !all) errs.push(`swapon: ${p}: swapon failed: Device or resource busy`); S.noPartSwap = false; return; }
      if (p.startsWith('/dev/')) { if (!all) errs.push(`swapon: cannot open ${p}: No such file or directory`); return; }
      const n = swapFile(p); const abs = '/' + resolve(p).join('/');
      if (!n) { errs.push(`swapon: cannot open ${p}: No such file or directory`); return; }
      if (!n.swap) { errs.push(`swapon: ${p}: read swap header failed. (먼저 mkswap ${p})`); return; }
      if (S.swaps.some((s) => s.path === abs)) { if (!a.includes('-a')) errs.push(`swapon: ${p}: swapon failed: Device or resource busy`); return; }
      if (n.mode !== '600') warns.push(`swapon: ${p}: insecure permissions 0${n.mode}, 0600 suggested.`);
      S.swaps.push({ path: abs, size: n.size || 0 });
    });
    if (errs.length) return E([...warns, ...errs], 255);
    return R([], 0, warns.length ? { err: warns } : {});
  };
  C.swapoff = (a) => {
    if (!isRoot()) return E('swapoff: Not superuser.', 1);
    if (a.includes('-a')) { S.swaps = []; S.noPartSwap = true; return R([]); }
    const p = a.filter((x) => !x.startsWith('-'))[0];
    if (!p) return E('swapoff: bad usage\nTry \'swapoff --help\' for more information.', 1);
    if (PART.includes(p)) { if (!partOn()) return E(`swapoff: ${p}: swapoff failed: Invalid argument`, 4); S.noPartSwap = true; return R([]); }
    const abs = '/' + resolve(p).join('/');
    if (!S.swaps.some((s) => s.path === abs)) return E(`swapoff: ${p}: swapoff failed: Invalid argument`, 4);
    S.swaps = S.swaps.filter((s) => s.path !== abs); return R([]);
  };
  const baseFree = C.free;
  C.free = (a, stdin) => {
    const r = baseFree(a, stdin);
    const extra = S.swaps.reduce((t, x) => t + x.size, 0);
    if (!extra && partOn()) return r;
    const base = partOn() ? 1 : 0;
    const h = a.some((x) => /^-\w*h/.test(x)); const m = a.some((x) => /^-\w*m/.test(x));
    const total = h ? (base || extra ? `${(4.0 * base + extra / 1024 ** 3).toFixed(1)}Gi` : '0B') : String(m ? 4055 * base + Math.round(extra / 1024 ** 2) : 4153340 * base + Math.round(extra / 1024));
    r.out = r.out.map((l) => (l.startsWith('Swap:') ? `Swap:   ${total.padStart(12)} ${(h ? '0B' : '0').padStart(11)} ${total.padStart(11)}` : l));
    return r;
  };
}
