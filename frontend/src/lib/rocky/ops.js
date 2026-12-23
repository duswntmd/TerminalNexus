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

  // ---------- 네트워크 ----------
  const N = S.net;
  const conOf = (name) => N.cons.find((c) => c.name === name || c.uuid === name);
  const activeOn = (ifname) => N.cons.find((c) => c.active && c.ifname === ifname);
  const bondMode = (c) => {
    const m = (c.opts || '').match(/mode=([\w.-]+)/); const v = m ? m[1] : 'balance-rr';
    return /^\d$/.test(v) ? MODE_BY_NUM[+v] : v;
  };
  const ports = (bond) => N.cons.filter((c) => c.active && c.controller === bond.ifname);
  function syncBonds() {
    N.cons.filter((c) => c.type === 'bond').forEach((b) => {
      const path = `/proc/net/bonding/${b.ifname}`;
      if (!b.active) { delFile(path); return; }
      const mode = bondMode(b); const ps = ports(b); const mii = ((b.opts || '').match(/miimon=(\d+)/) || [])[1] || '100';
      const lines = ['Ethernet Channel Bonding Driver: v5.14.0-570.17.1.el9_6.x86_64', '', `Bonding Mode: ${BOND_MODES[mode] || mode}`];
      if (mode === 'active-backup') lines.push('Primary Slave: None', `Currently Active Slave: ${ps[0] ? ps[0].ifname : 'None'}`);
      lines.push(`MII Status: ${ps.length ? 'up' : 'down'}`, `MII Polling Interval (ms): ${mii}`, 'Up Delay (ms): 0', 'Down Delay (ms): 0', 'Peer Notification Delay (ms): 0');
      ps.forEach((p) => lines.push('', `Slave Interface: ${p.ifname}`, 'MII Status: up', 'Speed: 1000 Mbps', 'Duplex: full', 'Link Failure Count: 0', `Permanent HW addr: ${N.devs[p.ifname]}`, 'Slave queue ID: 0'));
      setFile(path, file(lines.join('\n'), '444'));
    });
  }
  const KEYS = ['type', 'con-name', 'ifname', 'port-type', 'slave-type', 'controller', 'master', 'bond.options', 'mode', 'miimon', 'ipv4.addresses', 'ipv4.gateway', 'ipv4.dns', 'ipv4.method', 'autoconnect', 'connection.autoconnect-ports', 'connection.autoconnect-slaves', 'ip4', 'gw4'];
  const parseKV = (args) => {
    const kv = {}; const bad = [];
    for (let i = 0; i < args.length; i++) {
      const k = args[i].replace(/^\+/, '');
      if (!KEYS.includes(k)) { bad.push(args[i]); continue; }
      kv[k] = args[++i] ?? '';
    }
    return [kv, bad];
  };
  const applyIp = (c, kv) => {
    if (kv['ipv4.addresses'] !== undefined || kv.ip4) c.addr = kv['ipv4.addresses'] ?? kv.ip4;
    if (kv['ipv4.gateway'] !== undefined || kv.gw4) c.gw = kv['ipv4.gateway'] ?? kv.gw4;
    if (kv['ipv4.dns'] !== undefined) c.dns = kv['ipv4.dns'].replace(/[ ,]+/g, ',');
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
        if (!c.controller) out.push(`ipv4.method:                            ${c.method}`, `ipv4.dns:                               ${c.dns || '--'}`, `ipv4.addresses:                         ${c.addr || '--'}`, `ipv4.gateway:                           ${c.gw || '--'}`);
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
      const flags = port ? '<BROADCAST,MULTICAST,SLAVE,UP,LOWER_UP>' : '<BROADCAST,MULTICAST,UP,LOWER_UP>';
      blocks.push({ name: d, lines: [`${i}: ${d}: ${flags} mtu 1500 qdisc fq_codel ${port ? `master ${c.controller} ` : ''}state UP group default qlen 1000`, `    link/ether ${mac} brd ff:ff:ff:ff:ff:ff${port ? ` permaddr ${N.devs[d]}` : ''}`, `    altname enp0s${18 + i - 2}`], inet: c && !port ? c.addr : '', brief: [d, 'UP', c && !port ? c.addr || '' : ''] });
      i += 1;
    });
    bonds.forEach((b) => {
      const ps = ports(b);
      blocks.push({ name: b.ifname, lines: [`${i}: ${b.ifname}: <BROADCAST,MULTICAST,MASTER,UP${ps.length ? ',LOWER_UP' : ''}> mtu 1500 qdisc noqueue state ${ps.length ? 'UP' : 'DOWN'} group default qlen 1000`, `    link/ether ${ps[0] ? N.devs[ps[0].ifname] : 'aa:bb:cc:00:00:01'} brd ff:ff:ff:ff:ff:ff`], inet: b.addr, brief: [b.ifname, ps.length ? 'UP' : 'DOWN', b.addr || ''] });
      i += 1;
    });
    return blocks;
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
    const already = S.mounts.find((m) => m.target === tp);
    const isCd = /^\/dev\/(sr0|cdrom)$/.test(src);
    const srcPath = isCd ? src : '/' + resolve(src).join('/');
    if (!isCd && !/^[\w.-]+:\//.test(src)) {
      const sn = getNode(resolve(src));
      if (!sn) return E(`mount: ${tp}: special device ${src} does not exist.`, 32);
      if (sn.type === 'dir') return E(`mount: ${tp}: ${src} is a directory. (ISO 파일 경로를 적어야 해요)`, 32);
      if (!/\.iso$/i.test(src)) return E(`mount: ${tp}: wrong fs type, bad option, bad superblock on ${src}, missing codepage or helper program, or other error.`, 32);
    }
    if (/^[\w.-]+:\//.test(src)) {
      if (!installed('nfs-utils')) return E(`mount: ${tp}: bad option; for several filesystems (e.g. nfs, cifs) you might need a /sbin/mount.<type> helper program.`, 32);
      if (already) return E(`mount: ${tp}: ${src} already mounted on ${tp}.`, 32);
      S.mounts.push({ src, target: tp, type: 'nfs4', opts: opts || 'rw', saved: tn.children }); tn.children = {};
      return R([]);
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
  C.umount = (a) => {
    const t = a.filter((x) => !x.startsWith('-'))[0];
    if (!t) return E('Usage:\n umount [-hV]\n umount -a [options]\n umount [options] <source> | <directory>', 1);
    if (!isRoot()) return E(`umount: ${t}: must be superuser to unmount.`, 32);
    const tp = /^\/dev\/(sr0|cdrom)$/.test(t) ? t : '/' + resolve(t).join('/');
    const m = S.mounts.find((x) => x.target === tp || x.src === tp || (x.loop && loopName(x) === t));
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
    S.mounts.forEach((m) => r.out.push(m.type === 'iso9660'
      ? (h ? `${pad(m.loop ? loopName(m) : m.src, 20)} 11G   11G     0 100% ${m.target}` : `${pad(m.loop ? loopName(m) : m.src, 19)} 10695680 10695680         0 100% ${m.target}`)
      : (h ? `${pad(m.src, 20)} 50G  9.8G   41G  20% ${m.target}` : `${pad(m.src, 19)} 52403200 10276044  42127156  20% ${m.target}`)));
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

  // ---------- 스왑 ----------
  const sizeOf = (s) => { const m = String(s).match(/^(\d+)([KMGT]?)i?B?$/i); if (!m) return NaN; return +m[1] * ({ '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 })[m[2].toUpperCase()]; };
  const gib = (b) => (b >= 1024 ** 3 ? `${+(b / 1024 ** 3).toFixed(1)} GiB` : `${Math.round(b / 1024 ** 2)} MiB`);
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
    return R([`${count}+0 records in`, `${count}+0 records out`, `${b} bytes (${(b / 1e9).toFixed(1)} GB, ${gib(b)}) copied, ${(b / 7e8).toFixed(2)} s, 700 MB/s`]);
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
    return R([`Setting up swapspace version 1, size = ${gib(n.size || 0)} (${bytes} bytes)`, `no label, UUID=${uuid(p)}`], 0, n.mode !== '600' ? { err: [`mkswap: ${p}: insecure permissions 0${n.mode}, fix with: chmod 0600 ${p}`] } : {});
  };
  const swapTable = () => ['NAME      TYPE      SIZE USED PRIO', '/dev/dm-1 partition   4G   0B   -2', ...S.swaps.map((s, i) => `${pad(s.path, 9)} file      ${pad(gib(s.size).replace(' GiB', 'G').replace(' MiB', 'M'), 4).padStart(4)}   0B   -${i + 3}`)];
  C.swapon = (a) => {
    if (!a.length || a.includes('--show') || a.includes('-s')) return R(a.includes('-s') ? ['Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority', '/dev/dm-1                               partition\t4153340\t\t0\t\t-2', ...S.swaps.map((s, i) => `${pad(s.path, 40)}file\t\t${Math.round(s.size / 1024)}\t\t0\t\t-${i + 3}`)] : swapTable());
    if (!isRoot()) return E(`swapon: ${a[0]}: swapon failed: Operation not permitted`, 1);
    const paths = a.includes('-a') ? fstabEntries().filter((e) => e[2] === 'swap' && e[0].startsWith('/') && !e[0].startsWith('/dev/')).map((e) => e[0]) : a.filter((x) => !x.startsWith('-'));
    const errs = []; const warns = [];
    paths.forEach((p) => {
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
    const p = a.filter((x) => !x.startsWith('-'))[0]; const abs = '/' + resolve(p || '').join('/');
    if (!S.swaps.some((s) => s.path === abs)) return E(`swapoff: ${p}: swapoff failed: Invalid argument`, 4);
    S.swaps = S.swaps.filter((s) => s.path !== abs); return R([]);
  };
  const baseFree = C.free;
  C.free = (a, stdin) => {
    const r = baseFree(a, stdin);
    const extra = S.swaps.reduce((t, x) => t + x.size, 0);
    if (!extra) return r;
    const h = a.some((x) => /^-\w*h/.test(x)); const m = a.some((x) => /^-\w*m/.test(x));
    const total = h ? `${(4.0 + extra / 1024 ** 3).toFixed(1)}Gi` : String(m ? 4055 + Math.round(extra / 1024 ** 2) : 4153340 + Math.round(extra / 1024));
    r.out = r.out.map((l) => (l.startsWith('Swap:') ? `Swap:   ${total.padStart(12)} ${(h ? '0B' : '0').padStart(11)} ${total.padStart(11)}` : l));
    return r;
  };
}
