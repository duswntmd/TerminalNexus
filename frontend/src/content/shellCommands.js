// 브라우저 실습 셸(lib/rocky/shell.js)이 아는 명령. 명령어 사전의 "셸에서 해 보기" 를 보여 줄지 정할 때 쓴다.
// 셸 전체(큰 파일)를 사전 화면에 싣지 않으려고 이름만 따로 둔다. scripts/commands-test.mjs 가 셸과 맞는지 확인한다.
export const SHELL_COMMANDS = new Set(`[ adduser alias audit2why ausearch authselect awk basename blkid cal cat cd chage chmod chown chronyc clear cp crontab
curl cut date dd df diff dirname dmesg dmidecode dnf du echo env export faillock fallocate false file find findmnt
firewall-cmd free getenforce getsebool grep groupadd groups grubby head history hostname hostnamectl id iostat
ip journalctl kill killall last lastlog less ln ls lsblk lscpu lsmod lvcreate lvextend lvreduce lvremove
lvresize lvs man mkdir mkfs mkfs.ext4 mkfs.xfs mkswap more mount mpstat mv nano nmcli nproc passwd pidstat
ping pkill printenv printf ps pvcreate pvs pwd resize2fs restorecon rm rmdir rpm sar sed semanage seq service
sestatus setenforce setsebool sleep sort ss sshd stat su sudo swapoff swapon systemctl tail tee test timedatectl
top touch tr true truncate type umount unalias uname uniq uptime useradd userdel usermod vgcreate vgdisplay
vgextend vgremove vgs vi vim vmstat w wc which who whoami wipefs xargs xfs_growfs yes yum`.split(/\s+/));
