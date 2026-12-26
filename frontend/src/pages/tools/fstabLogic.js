// /etc/fstab 검사. 재부팅 전에 "이 줄 때문에 응급 모드로 뜰까" 를 미리 본다.
// blkid 또는 lsblk -f 출력을 함께 붙여 넣으면 UUID 가 실제로 있는지도 맞춰 본다.

export const FSTAB_SAMPLE = `# 점검할 /etc/fstab (아래는 예시)
/dev/mapper/rl-root     /          xfs     defaults        0 0
UUID=6f1c2b3a-1111-4c2d-9e8f-0123456789ab /boot xfs defaults 0 0
/dev/mapper/rl-swap     none       swap    defaults        0 0
/dev/sdb1               /data      xfs     defaults        0 2
192.0.2.30:/export/share /mnt/share nfs    defaults        0 0
//192.0.2.40/backup     /mnt/backup cifs   username=svc,password=P@ssw0rd 0 0
UUID=9999aaaa-0000-4bbb-8ccc-dddddddddddd /logs xfs defaults 0 0`;

export const BLKID_SAMPLE = `/dev/sda1: UUID="6f1c2b3a-1111-4c2d-9e8f-0123456789ab" TYPE="xfs" PARTUUID="a1b2c3d4-01"
/dev/sdb1: UUID="3c5e7a90-2222-4abc-8def-112233445566" TYPE="xfs"`;

const KNOWN_FS = new Set(['xfs', 'ext4', 'ext3', 'ext2', 'btrfs', 'vfat', 'swap', 'nfs', 'nfs4', 'cifs', 'smb3', 'tmpfs', 'iso9660', 'udf', 'auto', 'none', 'proc', 'sysfs', 'devpts', 'fuse.sshfs', 'glusterfs', 'ceph']);
const NET_FS = new Set(['nfs', 'nfs4', 'cifs', 'smb3', 'glusterfs', 'ceph', 'fuse.sshfs']);
const CORE_MOUNTS = new Set(['/', '/boot', '/boot/efi', '/usr', '/var']);

/** blkid·lsblk -f 출력에서 UUID 목록 */
export const parseUuids = (text) => {
  const set = new Set();
  for (const m of String(text || '').matchAll(/\b([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[0-9A-F]{4}-[0-9A-F]{4})\b/g)) set.add(m[1].toLowerCase());
  return set;
};

/**
 * 줄마다 [{ line, text, spec, mount, type, opts, issues:[{ level:'bad'|'warn'|'info', msg, fix? }] }]
 */
export const checkFstab = (text, blkidText = '') => {
  const uuids = parseUuids(blkidText);
  const haveIds = uuids.size > 0;
  const rows = [];
  const mounts = new Map();
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const s = raw.trim();
    if (!s || s.startsWith('#')) return;
    const f = s.split(/\s+/);
    const row = { line: i + 1, text: s, spec: f[0], mount: f[1] || '', type: f[2] || '', opts: f[3] || '', dump: f[4], pass: f[5], issues: [] };
    const bad = (msg, fix) => row.issues.push({ level: 'bad', msg, fix });
    const warn = (msg, fix) => row.issues.push({ level: 'warn', msg, fix });
    const info = (msg) => row.issues.push({ level: 'info', msg });
    rows.push(row);

    if (f.length < 4) { bad(`칸이 ${f.length}개뿐입니다. 장치 마운트지점 형식 옵션 (dump pass) 순서로 최소 4칸이 필요합니다. 경로에 공백이 있으면 \\040 으로 씁니다.`); return; }
    if (f.length > 6) bad(`칸이 ${f.length}개입니다. 경로·옵션 안에 공백이 있으면 칸이 밀립니다. 공백은 \\040 으로, 옵션은 쉼표로만 이어 씁니다.`);
    const opts = row.opts.split(',');
    const has = (o) => opts.some((x) => x === o || x.startsWith(`${o}=`));
    const type = row.type.toLowerCase();
    const isSwap = type === 'swap';
    const isNet = NET_FS.has(type) || /^[\w.-]+:\//.test(row.spec) || row.spec.startsWith('//');

    // 장치
    const um = row.spec.match(/^UUID=(.+)$/i);
    if (um) {
      const u = um[1].replace(/"/g, '').toLowerCase();
      if (!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{4}-[0-9a-f]{4})$/.test(u)) bad(`UUID 형식이 아닙니다(${um[1]}). 한 글자만 틀려도 부팅이 멈춥니다. blkid 출력에서 복사해 붙여 넣으세요.`);
      else if (haveIds && !uuids.has(u)) bad(`붙여 넣은 blkid 출력에 이 UUID 가 없습니다. 이대로 재부팅하면 장치를 기다리다 응급 모드로 뜹니다.`, CORE_MOUNTS.has(row.mount) ? null : `${row.spec} ${row.mount} ${row.type} ${row.opts.includes('nofail') ? row.opts : `${row.opts},nofail`} ${row.dump ?? 0} ${row.pass ?? 0}`);
    } else if (/^\/dev\/(sd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+)(p?\d+)?$/.test(row.spec)) {
      warn('/dev/sdX 같은 이름은 디스크를 추가·교체하면 순서가 바뀔 수 있습니다. 다른 디스크가 그 자리에 마운트되거나 부팅이 멈춥니다. UUID= 로 바꾸세요 (blkid 장치).');
    } else if (row.spec.startsWith('//') && !['cifs', 'smb3'].includes(type)) {
      warn('//서버/공유 형식은 cifs 입니다.');
    }

    // 마운트 지점
    if (!isSwap && !row.mount.startsWith('/')) bad(`마운트 지점은 / 로 시작하는 절대 경로여야 합니다 (지금: ${row.mount}).`);
    if (isSwap && !['none', 'swap'].includes(row.mount)) warn('swap 줄의 마운트 지점은 none 으로 씁니다.');
    if (!isSwap && row.mount.startsWith('/')) {
      if (mounts.has(row.mount)) bad(`${mounts.get(row.mount)}행과 마운트 지점이 같습니다(${row.mount}). 나중 줄이 앞 줄을 덮어 가립니다.`);
      else mounts.set(row.mount, row.line);
      if (row.mount.length > 1 && row.mount.endsWith('/')) info('마운트 지점 끝의 / 는 빼는 것이 보통입니다.');
    }

    // 형식
    if (!KNOWN_FS.has(type)) warn(`처음 보는 형식(${row.type})입니다. 오타면 mount 가 실패합니다. xfs·ext4·nfs·cifs·swap 중 하나인지 보세요.`);

    // 옵션
    if (isNet) {
      const need = ['_netdev', 'nofail'].filter((o) => !has(o));
      const keep = opts.filter((o) => o !== 'defaults' || opts.length === 1);
      const fix = need.length ? `${row.spec} ${row.mount} ${row.type} ${[...keep, ...need].join(',')} 0 0` : null;
      if (!has('_netdev')) warn('네트워크 파일시스템인데 _netdev 가 없습니다. 네트워크보다 먼저 마운트하려다 실패해 부팅이 늦어질 수 있습니다.', fix);
      if (!has('nofail')) warn('nofail 이 없으면 NFS·CIFS 서버가 꺼져 있을 때 이 서버도 부팅이 멈춥니다. 꼭 있어야 하는 저장소가 아니면 nofail 을 넣습니다.', has('_netdev') ? fix : null);
      if (type.startsWith('nfs') && !has('hard') && !has('soft')) info('NFS 는 기본이 hard 입니다(서버가 멈추면 접근하던 프로세스가 D 상태로 기다림). 데이터 안정성에는 hard 가 맞습니다.');
    }
    if (has('password')) bad('비밀번호가 fstab 에 그대로 있습니다. fstab 은 누구나 읽을 수 있는 파일(644)입니다. credentials=/root/.smbcred (권한 600) 로 옮기세요.', `${row.spec} ${row.mount} ${row.type} ${opts.filter((o) => !o.startsWith('password=') && !o.startsWith('username=')).concat('credentials=/root/.smbcred').join(',')} ${row.dump ?? 0} ${row.pass ?? 0}`);
    if (type === 'iso9660' && !has('ro') && !has('loop')) info('ISO 는 읽기 전용입니다. loop,ro 를 넣어 두면 경고가 줄어듭니다.');
    if (!isSwap && !isNet && !CORE_MOUNTS.has(row.mount) && !has('nofail') && /^\/(data|backup|mnt|media|srv|logs?|app)/.test(row.mount)) info('데이터용 디스크에 nofail 을 넣어 두면, 그 디스크가 고장 나도 OS 는 부팅되어 원격으로 손볼 수 있습니다.');

    // dump·pass
    if (row.pass !== undefined && !/^[0-2]$/.test(row.pass)) bad(`마지막 칸(pass)은 0·1·2 중 하나입니다 (지금: ${row.pass}).`);
    if (row.dump !== undefined && !/^[01]$/.test(row.dump)) warn(`다섯째 칸(dump)은 0 또는 1 입니다 (지금: ${row.dump}).`);
    if (isSwap && row.pass && row.pass !== '0') warn('swap 의 pass 는 0 이어야 합니다.');
    if (isNet && row.pass && row.pass !== '0') warn('네트워크 파일시스템은 부팅 때 fsck 할 수 없으니 pass 를 0 으로 둡니다.');
    if (type === 'xfs' && row.pass && row.pass !== '0') info('XFS 는 부팅 때 fsck 를 하지 않습니다(fsck.xfs 는 아무 일도 안 함). RHEL 기본처럼 0 으로 둬도 됩니다.');
    if (['ext4', 'ext3'].includes(type) && row.mount === '/' && row.pass && row.pass !== '1') warn('ext4 루트(/)는 pass 1 이 보통입니다.');

    // 고친 줄: 옵션 보강(_netdev·nofail·credentials), swap·네트워크 pass 0. 장치 이름(UUID)은 사람이 확인해야 해서 바꾸지 않는다
    let o = [...opts];
    if (isNet) for (const x of ['_netdev', 'nofail']) if (!has(x)) o.push(x);
    if (has('password')) o = o.filter((x) => !x.startsWith('password=') && !x.startsWith('username=')).concat('credentials=/root/.smbcred');
    if (um && haveIds && !uuids.has(um[1].replace(/"/g, '').toLowerCase()) && !CORE_MOUNTS.has(row.mount) && !o.includes('nofail')) o.push('nofail');
    if (o.length > 1) o = o.filter((x) => x !== 'defaults');
    const pass = isSwap || isNet ? '0' : (row.pass ?? '0');
    const fixed = [row.spec, isSwap ? 'none' : row.mount, row.type, o.join(','), row.dump && /^[01]$/.test(row.dump) ? row.dump : '0', /^[0-2]$/.test(pass) ? pass : '0'].join(' ');
    const norm = (x) => x.trim().split(/\s+/).join(' ');
    row.fixed = norm(fixed) !== norm([row.spec, row.mount, row.type, row.opts, row.dump ?? '0', row.pass ?? '0'].join(' ')) ? fixed : null;
  });
  return rows;
};

export const fstabSummary = (rows) => {
  const all = rows.flatMap((r) => r.issues);
  return { lines: rows.length, bad: all.filter((x) => x.level === 'bad').length, warn: all.filter((x) => x.level === 'warn').length, clean: rows.filter((r) => !r.issues.some((x) => x.level !== 'info')).length };
};

export const FSTAB_VERIFY = `sudo cp -p /etc/fstab /etc/fstab.$(date +%F)   # 고치기 전 백업
sudo findmnt --verify --verbose                # fstab 문법·장치·형식 검사
sudo systemctl daemon-reload                   # RHEL 8 이상: fstab 을 바꾸면 마운트 유닛을 다시 만듦
sudo mount -a                                  # 실제로 마운트해 보기 (오류가 없어야 재부팅해도 안전)
df -hT                                         # 붙었는지 확인`;
