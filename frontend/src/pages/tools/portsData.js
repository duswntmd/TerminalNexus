// 자주 쓰는 포트 번호. IANA 등록 번호와 각 프로그램의 기본값 기준.
// [포트, 프로토콜, 서비스, 한국어 설명, 영어 설명, 위험 표시(외부 노출 주의)]
export const PORTS = [
  [20, 'TCP', 'FTP data', 'FTP 데이터 전송(액티브 모드)', 'FTP data transfer (active mode)'],
  [21, 'TCP', 'FTP', 'FTP 제어 연결. 암호화가 없으니 SFTP를 권장', 'FTP control. Unencrypted, prefer SFTP', true],
  [22, 'TCP', 'SSH', 'SSH 원격 접속, SFTP, SCP', 'SSH remote login, SFTP, SCP'],
  [23, 'TCP', 'Telnet', '암호화 없는 원격 접속. 쓰지 말 것', 'Unencrypted remote login. Do not use', true],
  [25, 'TCP', 'SMTP', '메일 서버끼리 메일 전달', 'Mail transfer between servers'],
  [53, 'TCP/UDP', 'DNS', '도메인 이름 조회. 큰 응답과 영역 전송은 TCP', 'Domain name lookups. TCP for large answers and zone transfers'],
  [67, 'UDP', 'DHCP server', 'DHCP 서버(주소 나눠 주기)', 'DHCP server (hands out addresses)'],
  [68, 'UDP', 'DHCP client', 'DHCP 클라이언트', 'DHCP client'],
  [69, 'UDP', 'TFTP', '인증 없는 간단한 파일 전송. PXE 부팅에 씀', 'Simple unauthenticated file transfer, used for PXE boot', true],
  [80, 'TCP', 'HTTP', '웹. 보통 HTTPS로 리다이렉트', 'Web. Usually redirected to HTTPS'],
  [88, 'TCP/UDP', 'Kerberos', 'Kerberos 인증(Active Directory)', 'Kerberos authentication (Active Directory)'],
  [110, 'TCP', 'POP3', '메일 가져오기(암호화 없음)', 'Fetch mail (unencrypted)'],
  [111, 'TCP/UDP', 'rpcbind', 'RPC 포트 안내. NFSv3가 사용', 'RPC port mapper, used by NFSv3', true],
  [123, 'UDP', 'NTP', '시간 동기화', 'Time synchronization'],
  [137, 'UDP', 'NetBIOS-NS', 'NetBIOS 이름 서비스(옛 Windows 공유)', 'NetBIOS name service (legacy Windows sharing)', true],
  [139, 'TCP', 'NetBIOS-SSN', 'NetBIOS 세션(옛 SMB)', 'NetBIOS session (legacy SMB)', true],
  [143, 'TCP', 'IMAP', '메일함 접속(암호화 없음)', 'Mailbox access (unencrypted)'],
  [161, 'UDP', 'SNMP', '장비 상태 조회. v1/v2c는 커뮤니티 문자열이 평문', 'Device monitoring. v1/v2c send the community string in clear text', true],
  [162, 'UDP', 'SNMP trap', '장비가 보내는 SNMP 알림', 'SNMP notifications sent by devices'],
  [179, 'TCP', 'BGP', '라우터 간 경로 교환', 'Route exchange between routers'],
  [389, 'TCP/UDP', 'LDAP', '디렉터리 조회(암호화 없음)', 'Directory lookups (unencrypted)'],
  [443, 'TCP/UDP', 'HTTPS', '암호화된 웹. UDP 443은 HTTP/3(QUIC)', 'Encrypted web. UDP 443 is HTTP/3 (QUIC)'],
  [445, 'TCP', 'SMB', 'Windows 파일 공유, Samba. 인터넷에 열지 말 것', 'Windows file sharing, Samba. Never expose to the internet', true],
  [464, 'TCP/UDP', 'kpasswd', 'Kerberos 비밀번호 변경', 'Kerberos password change'],
  [465, 'TCP', 'SMTPS', '처음부터 TLS로 메일 보내기', 'Mail submission over implicit TLS'],
  [500, 'UDP', 'IKE', 'IPsec VPN 키 교환', 'IPsec VPN key exchange'],
  [514, 'UDP', 'syslog', '원격 로그 수집', 'Remote log collection'],
  [587, 'TCP', 'Submission', '메일 클라이언트가 메일 보내기(STARTTLS)', 'Mail clients sending mail (STARTTLS)'],
  [636, 'TCP', 'LDAPS', 'TLS로 암호화한 LDAP', 'LDAP over TLS'],
  [853, 'TCP', 'DNS over TLS', '암호화된 DNS 조회', 'Encrypted DNS lookups'],
  [873, 'TCP', 'rsync', 'rsync 데몬. 보통은 SSH(22) 위로 씀', 'rsync daemon. Usually run over SSH (22) instead', true],
  [902, 'TCP/UDP', 'VMware ESXi', 'ESXi 호스트 관리·원격 콘솔', 'ESXi host management and remote console'],
  [993, 'TCP', 'IMAPS', 'TLS로 암호화한 IMAP', 'IMAP over TLS'],
  [995, 'TCP', 'POP3S', 'TLS로 암호화한 POP3', 'POP3 over TLS'],
  [1194, 'UDP', 'OpenVPN', 'OpenVPN 기본 포트', 'OpenVPN default'],
  [1433, 'TCP', 'MS SQL Server', 'SQL Server 기본 인스턴스', 'SQL Server default instance', true],
  [1521, 'TCP', 'Oracle', 'Oracle DB 리스너', 'Oracle Database listener', true],
  [1812, 'UDP', 'RADIUS', 'RADIUS 인증(무선랜, VPN)', 'RADIUS authentication (Wi-Fi, VPN)'],
  [1883, 'TCP', 'MQTT', 'IoT 메시지(암호화 없음)', 'IoT messaging (unencrypted)'],
  [2049, 'TCP/UDP', 'NFS', '리눅스 네트워크 파일 공유', 'Linux network file sharing', true],
  [2181, 'TCP', 'ZooKeeper', 'ZooKeeper 클라이언트', 'ZooKeeper clients', true],
  [2375, 'TCP', 'Docker API', '암호화·인증 없는 Docker 원격 API. 열리면 서버 장악', 'Docker remote API without TLS or auth. Exposure means full takeover', true],
  [2376, 'TCP', 'Docker API TLS', 'TLS 인증서로 보호한 Docker 원격 API', 'Docker remote API protected with TLS certificates'],
  [2379, 'TCP', 'etcd', 'etcd 클라이언트(쿠버네티스 데이터 저장소)', 'etcd clients (Kubernetes data store)', true],
  [2380, 'TCP', 'etcd peer', 'etcd 노드끼리 통신', 'etcd node-to-node traffic'],
  [3000, 'TCP', 'Grafana', 'Grafana 기본값. Node.js 개발 서버도 자주 씀', 'Grafana default, also common for Node.js dev servers'],
  [3128, 'TCP', 'Squid', 'Squid 프록시', 'Squid proxy'],
  [3260, 'TCP', 'iSCSI', '네트워크로 디스크 연결(SAN)', 'Network block storage (SAN)'],
  [3268, 'TCP', 'Global Catalog', 'Active Directory 전역 카탈로그', 'Active Directory global catalog'],
  [3300, 'TCP', 'Ceph mon v2', 'Ceph 모니터(msgr2)', 'Ceph monitor (msgr2)'],
  [3306, 'TCP', 'MySQL', 'MySQL, MariaDB. 외부 대신 터널로 접속', 'MySQL, MariaDB. Connect through a tunnel instead of exposing it', true],
  [3389, 'TCP', 'RDP', 'Windows 원격 데스크톱. 무차별 대입 공격 대상', 'Windows Remote Desktop. A common brute-force target', true],
  [4500, 'UDP', 'IPsec NAT-T', 'NAT 뒤의 IPsec', 'IPsec behind NAT'],
  [5044, 'TCP', 'Logstash Beats', 'Filebeat 등이 Logstash로 보내는 포트', 'Filebeat and others shipping to Logstash'],
  [5353, 'UDP', 'mDNS', '같은 네트워크 기기 찾기(.local)', 'Local device discovery (.local)'],
  [5432, 'TCP', 'PostgreSQL', 'PostgreSQL 기본값', 'PostgreSQL default', true],
  [5601, 'TCP', 'Kibana', 'Kibana 웹 화면', 'Kibana web UI'],
  [5672, 'TCP', 'AMQP', 'RabbitMQ 메시지', 'RabbitMQ messaging'],
  [5900, 'TCP', 'VNC', '화면 원격 제어. 첫 화면 번호가 5900', 'Remote desktop. Display :0 is 5900', true],
  [5985, 'TCP', 'WinRM', 'Windows 원격 관리(HTTP)', 'Windows Remote Management (HTTP)', true],
  [5986, 'TCP', 'WinRM HTTPS', 'Windows 원격 관리(HTTPS)', 'Windows Remote Management (HTTPS)'],
  [6379, 'TCP', 'Redis', 'Redis. 비밀번호 없이 열리면 서버 장악 사례가 많음', 'Redis. Many takeovers when exposed without a password', true],
  [6443, 'TCP', 'Kubernetes API', '쿠버네티스 API 서버', 'Kubernetes API server'],
  [6789, 'TCP', 'Ceph mon v1', 'Ceph 모니터(옛 프로토콜)', 'Ceph monitor (legacy protocol)'],
  [8006, 'TCP', 'Proxmox VE', 'Proxmox 웹 관리 화면', 'Proxmox web UI'],
  [8080, 'TCP', 'HTTP alt', '대체 HTTP. Tomcat, Spring Boot, 프록시 기본값', 'Alternate HTTP. Tomcat, Spring Boot, proxy default'],
  [8443, 'TCP', 'HTTPS alt', '대체 HTTPS. 관리 화면에 자주 씀', 'Alternate HTTPS, common for admin UIs'],
  [8500, 'TCP', 'Consul', 'Consul HTTP API', 'Consul HTTP API'],
  [8883, 'TCP', 'MQTT TLS', 'TLS로 암호화한 MQTT', 'MQTT over TLS'],
  [9090, 'TCP', 'Prometheus', 'Prometheus 웹·API', 'Prometheus web and API'],
  [9092, 'TCP', 'Kafka', 'Kafka 브로커', 'Kafka broker'],
  [9100, 'TCP', 'node_exporter', 'Prometheus node_exporter. 프린터 RAW 인쇄도 9100', 'Prometheus node_exporter, also raw printing (JetDirect)'],
  [9200, 'TCP', 'Elasticsearch', 'Elasticsearch HTTP API. 노출 시 데이터 유출 사고가 잦음', 'Elasticsearch HTTP API. Frequent data leaks when exposed', true],
  [9300, 'TCP', 'Elasticsearch transport', 'Elasticsearch 노드끼리 통신', 'Elasticsearch node-to-node traffic'],
  [9418, 'TCP', 'Git', 'git:// 프로토콜(인증 없음, 읽기 전용)', 'git:// protocol (no auth, read-only)'],
  [10250, 'TCP', 'kubelet', '쿠버네티스 노드의 kubelet API', 'Kubernetes kubelet API on each node', true],
  [11211, 'TCP/UDP', 'Memcached', 'Memcached. UDP를 열면 DDoS 증폭에 악용', 'Memcached. Open UDP is abused for DDoS amplification', true],
  [15672, 'TCP', 'RabbitMQ admin', 'RabbitMQ 관리 웹 화면', 'RabbitMQ management web UI'],
  [27017, 'TCP', 'MongoDB', 'MongoDB. 인증 없이 열린 DB 유출 사고가 많음', 'MongoDB. Many leaks from instances open without auth', true],
  [51820, 'UDP', 'WireGuard', 'WireGuard VPN에서 흔히 쓰는 포트', 'Port commonly used by WireGuard VPN'],
];

/** 숫자는 포트·범위, 글자는 서비스·설명에서 찾기 */
export const searchPorts = (query, lang = 'ko') => {
  const q = query.trim().toLowerCase();
  if (!q) return PORTS;
  const range = q.match(/^(\d+)\s*-\s*(\d+)$/);
  if (range) {
    const [lo, hi] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b);
    return PORTS.filter((p) => p[0] >= lo && p[0] <= hi);
  }
  if (/^\d+$/.test(q)) {
    const exact = PORTS.filter((p) => String(p[0]) === q);
    return exact.length ? exact : PORTS.filter((p) => String(p[0]).startsWith(q));
  }
  return PORTS.filter((p) => [p[2], lang === 'en' ? p[4] : p[3], p[1]].some((s) => s.toLowerCase().includes(q)));
};

export const isWellKnown = (port) => port < 1024;
