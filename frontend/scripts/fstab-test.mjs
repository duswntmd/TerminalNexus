// fstab 검사기 판정과 고친 줄을 확인한다.
// 실행: node scripts/fstab-test.mjs
import { BLKID_SAMPLE, FSTAB_SAMPLE, checkFstab, fstabSummary, parseUuids } from '../src/pages/tools/fstabLogic.js';

let pass = 0; let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };
const lv = (row) => row.issues.map((x) => x.level);
const msg = (row) => row.issues.map((x) => x.msg).join(' / ');

const rows = checkFstab(FSTAB_SAMPLE, BLKID_SAMPLE);
const at = (mnt) => rows.find((r) => r.mount === mnt);
check(rows.length === 7, `예시 7줄 (주석 제외): ${rows.length}`);
check(lv(at('/')).length === 0 && at('/').fixed === null, '루트 줄은 문제 없음');
check(lv(at('/boot')).length === 0, 'blkid 에 있는 UUID 는 통과');
check(lv(at('/data')).includes('warn') && /UUID/.test(msg(at('/data'))), '/dev/sdb1 은 UUID 권고');
check(/_netdev/.test(at('/mnt/share').fixed) && /nofail/.test(at('/mnt/share').fixed), 'NFS 고친 줄에 _netdev·nofail');
const cifs = at('/mnt/backup');
check(lv(cifs).includes('bad') && !/password=/.test(cifs.fixed) && /credentials=/.test(cifs.fixed) && /nofail/.test(cifs.fixed), 'CIFS 평문 비밀번호 → credentials, 네트워크 옵션까지 한 줄에');
check(lv(at('/logs')).includes('bad') && /nofail/.test(at('/logs').fixed), 'blkid 에 없는 UUID 는 위험, 데이터 디스크라 nofail 보강');
check(at('none').fixed === null, 'swap 줄 그대로');

// 형식 오류
const bad = checkFstab('UUID=1234 /data xfs defaults 0 0\n/dev/sdc1 data xfs defaults 0 0\n/dev/sdd1 /x xfs defaults 0 7\n/dev/sde1 /x ext4 defaults\n/dev/sdf1 /y');
check(/UUID 형식/.test(msg(bad[0])), 'UUID 형식 틀림');
check(/절대 경로/.test(msg(bad[1])), '상대 경로 마운트 지점');
check(/pass/.test(msg(bad[2])), 'pass 값 7 은 위험');
check(/같습니다/.test(msg(bad[3])), '같은 마운트 지점 두 번');
check(/칸이 2개/.test(msg(bad[4])), '칸 부족');
check(/공백/.test(msg(checkFstab('/dev/sdb1 /my data xfs defaults 0 0')[0])), '경로 공백으로 칸이 밀림');
check(/처음 보는 형식/.test(msg(checkFstab('UUID=6f1c2b3a-1111-4c2d-9e8f-0123456789ab /d xsf defaults 0 0')[0])), '형식 오타(xsf)');

// 루트에는 nofail 을 넣지 않는다
const root = checkFstab('UUID=9999aaaa-0000-4bbb-8ccc-dddddddddddd / xfs defaults 0 0', BLKID_SAMPLE)[0];
check(lv(root).includes('bad') && root.fixed === null, '루트 UUID 없음은 위험이지만 nofail 자동 추가 안 함');
check(parseUuids(BLKID_SAMPLE).size === 2 && parseUuids('/dev/sdb1: UUID="ABCD-1234" TYPE="vfat"').has('abcd-1234'), 'blkid UUID 읽기 (vfat 짧은 형식 포함)');
const s = fstabSummary(rows);
check(s.bad >= 2 && s.clean >= 3, `요약 ${JSON.stringify(s)}`);

console.log(`fstab 검사: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
