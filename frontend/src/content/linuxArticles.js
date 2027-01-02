// 서버 기초 글 (리눅스 명령어). articles.js의 BASICS와 같은 형식이고 분류는 basics.
// 명령과 옵션은 GNU coreutils / procps / iproute2 / Docker / Git 기준.

export const LINUX_ARTICLES = [
  {
    slug: 'linux-first-commands',
    title: '리눅스 명령어 처음 배우기: 설치 없이 브라우저에서 파일·폴더 명령부터',
    desc: '리눅스를 처음 만나는 분을 위한 첫 글입니다. 프롬프트 읽는 법, 지금 있는 곳 알기, 폴더 이동, 파일 만들기·복사·옮기기·지우기, 권한 표시까지 순서대로 쳐 보면서 익힙니다.',
    date: '2026-12-31',
    body: [
      { p: '리눅스 수업이나 서버 실습에서 처음 막히는 이유는 명령이 어려워서가 아니라, 지금 내가 어디에 있고 무엇이 바뀌었는지 화면이 알려 주지 않아서입니다. 이 글은 그 두 가지를 확인하는 습관부터 시작해 파일과 폴더를 다루는 명령을 익힙니다. 설치할 것은 없습니다. 이 사이트의 리눅스 체험 셸(/play/linux)을 열고 그대로 따라 치면 됩니다. 브라우저 안에서만 도는 연습용이라 무엇을 지워도 내 컴퓨터는 안전합니다.' },
      { h: '프롬프트부터 읽기' },
      { code: '[guest@rocky ~]$ _' },
      { list: [
        'guest: 지금 로그인한 사용자 이름',
        'rocky: 접속한 컴퓨터 이름. 서버 여러 대를 열어 두면 여기를 보고 어느 서버인지 확인합니다',
        '~: 지금 있는 폴더. 물결표는 내 홈 폴더(/home/guest)를 줄여 쓴 것입니다',
        '$: 일반 사용자라는 표시. # 로 바뀌면 관리자(root)이고, 이때 친 명령은 시스템 파일도 바꿀 수 있습니다',
      ] },
      { p: '책이나 블로그에 적힌 명령 앞의 $ 와 # 는 이 프롬프트를 나타낸 것이라 따라 치지 않습니다.' },
      { h: '지금 어디인지, 무엇이 있는지' },
      { code: 'pwd          # 지금 있는 폴더의 전체 경로\nls           # 파일과 폴더 이름\nls -l        # 권한·주인·크기·날짜까지\nls -la       # 점(.)으로 시작하는 숨김 파일까지' },
      { p: '-l 처럼 앞에 줄표가 붙은 것을 옵션이라고 부릅니다. ls -l -a 와 ls -la 는 같은 뜻입니다. 대소문자는 구분합니다. 파일 이름도 마찬가지라 Report.txt 와 report.txt 는 서로 다른 파일입니다.' },
      { h: '폴더 이동: 절대 경로와 상대 경로' },
      { code: 'cd /var/log      # 절대 경로: / 부터 시작, 어디서 쳐도 같은 곳\ncd report        # 상대 경로: 지금 폴더 안의 report\ncd ..            # 한 단계 위로\ncd -             # 방금 전에 있던 곳으로\ncd               # 홈 폴더로' },
      { p: 'No such file or directory 가 나오면 이름을 틀렸거나, 상대 경로인데 지금 있는 곳이 생각한 곳이 아닌 경우가 대부분입니다. pwd 와 ls 로 확인하고 다시 칩니다. 이름을 몇 글자만 치고 Tab 키를 누르면 나머지가 채워져서 오타가 줄어듭니다.' },
      { h: '만들고, 쓰고, 읽기' },
      { code: 'mkdir -p report/week1            # 중간 폴더까지 한 번에\ncd report/week1\necho "1주차 정리" > memo.txt      # 새로 쓰기 (있던 내용은 사라짐)\necho "ls, cd, pwd" >> memo.txt   # 뒤에 덧붙이기\ncat memo.txt                     # 내용 보기' },
      { p: '> 와 >> 는 한 글자 차이지만 결과가 크게 다릅니다. > 는 파일을 비우고 새로 쓰고, >> 는 끝에 덧붙입니다. 중요한 설정 파일에 >> 대신 > 를 쳐서 내용을 통째로 날리는 실수가 실제로 잦습니다.' },
      { h: '복사, 옮기기, 지우기' },
      { code: 'cp memo.txt memo.bak         # 복사\nmv memo.bak old.txt          # 이름 바꾸기 (mv 는 옮기기와 이름 바꾸기를 겸함)\nmv old.txt ..                # 한 단계 위로 옮기기\ncp -r week1 week1-copy       # 폴더는 -r 을 붙여야 복사됨\nrm ../old.txt                # 파일 지우기\nrm -r week1-copy             # 폴더째 지우기' },
      { p: 'rm 에는 휴지통이 없습니다. 지우면 되돌리는 명령이 없으니, 지우기 전에 같은 이름을 ls 로 먼저 쳐서 무엇이 지워질지 봅니다. 특히 rm -rf 뒤에 변수나 * 를 쓰는 명령은 인터넷에서 보고 그대로 붙여 넣지 않습니다.' },
      { h: 'ls -l 의 권한 읽기' },
      { code: '-rw-r--r--. 1 guest guest 34 Dec 31 10:12 memo.txt\ndrwxr-xr-x. 2 guest guest 30 Dec 31 10:10 week1' },
      { p: '맨 앞 글자가 - 면 파일, d 면 폴더입니다. 그 뒤 아홉 글자는 세 개씩 끊어 주인, 그룹, 나머지 사람의 권한입니다. r 은 읽기, w 는 쓰기, x 는 실행입니다. memo.txt 는 주인만 고칠 수 있고 다른 사람은 읽기만 됩니다. 직접 만든 스크립트가 Permission denied 로 실행되지 않으면 x 가 없는 것이라 chmod +x 파일이름 으로 붙입니다.' },
      { h: '막혔을 때 스스로 찾는 법' },
      { list: [
        'man ls: 명령 설명서. 실제 서버에서는 q 를 눌러 빠져나옵니다',
        'ls --help: 옵션만 짧게 보기',
        '위쪽 화살표: 방금 친 명령 다시 부르기. history 로 전체 목록을 봅니다',
        'Ctrl + C: 멈추지 않는 명령 끊기',
        '오류 문구를 끝까지 읽기: command not found 는 명령 이름 오타나 미설치, Permission denied 는 권한, No such file or directory 는 경로 문제입니다',
      ] },
      { p: '여기까지 손에 익었다면 명령 연습 "리눅스 첫걸음"에서 안내 없이 끝까지 쳐 보고, 다음 글에서 명령 여러 개를 이어 쓰는 파이프로 넘어갑니다.' },
    ],
  },
  {
    slug: 'linux-pipe-redirection',
    title: '파이프와 리다이렉션 이해하기: |, >, >>, 2>&1 을 성적 파일로 연습',
    desc: '명령 여러 개를 이어 쓰는 파이프와 결과를 파일로 보내는 리다이렉션을 작은 성적 파일 하나로 익힙니다. 표준 출력과 표준 오류의 차이, 2>&1 을 쓰는 순서, sort 와 uniq 를 함께 쓰는 이유까지 다룹니다.',
    date: '2026-12-31',
    body: [
      { p: '리눅스 명령은 하나하나가 작은 일만 합니다. 줄을 고르는 grep, 칸을 자르는 cut, 줄을 세우는 sort 처럼요. 대신 앞 명령의 결과를 뒤 명령에 넘겨 이어 쓸 수 있습니다. 이 방식을 이해하면 처음 보는 긴 명령도 | 를 기준으로 끊어 읽을 수 있습니다. 아래 예시는 모두 체험 셸(/play/linux)에서 그대로 칠 수 있습니다.' },
      { h: '연습용 파일 만들기' },
      { code: "printf 'kim,linux,85\\nlee,linux,92\\npark,network,78\\nkim,network,90\\nlee,db,70\\n' > score.csv\ncat score.csv" },
      { p: '이름, 과목, 점수를 쉼표로 나눈 다섯 줄짜리 파일입니다. printf 의 \\n 은 줄바꿈입니다.' },
      { h: '파이프: 앞의 결과를 뒤로 넘기기' },
      { code: "grep linux score.csv                  # linux 가 들어간 줄만\ngrep linux score.csv | wc -l          # 그 줄이 몇 개인지\ncut -d, -f1 score.csv                 # 쉼표로 나눠 첫 칸(이름)만\nsort -t, -k3 -nr score.csv | head -n 1   # 점수가 가장 높은 줄" },
      { p: '마지막 줄을 끊어 읽으면 이렇습니다. sort 가 쉼표(-t,)로 나눈 셋째 칸(-k3)을 숫자로(-n) 큰 것부터(-r) 세우고, head 가 그중 첫 줄만 남깁니다. -n 을 빼면 글자 순서로 비교해서 100 이 20 보다 앞에 옵니다.' },
      { p: '긴 명령을 만들 때는 처음부터 한 번에 쓰지 않습니다. 첫 명령만 쳐서 결과를 보고, 파이프를 하나 붙이고, 다시 결과를 봅니다. 어디서 틀렸는지 바로 보입니다.' },
      { h: 'uniq 앞에는 sort' },
      { code: 'cut -d, -f1 score.csv | uniq -c           # 잘못된 예\ncut -d, -f1 score.csv | sort | uniq -c    # 맞는 예\ncut -d, -f1 score.csv | sort | uniq -c | sort -rn' },
      { p: 'uniq 는 바로 위아래로 붙어 있는 같은 줄만 합칩니다. 정렬하지 않으면 떨어져 있는 kim 두 줄을 따로 세어 틀린 개수가 나옵니다. sort | uniq -c | sort -rn 은 "무엇이 몇 번 나왔나"를 많은 순서로 보는 묶음이라 통째로 외워 두면 좋습니다. 접속 로그에서 요청이 많은 주소를 뽑을 때도 똑같이 씁니다.' },
      { h: '출력은 두 갈래: 표준 출력과 표준 오류' },
      { p: '명령이 화면에 내보내는 글은 두 종류입니다. 정상 결과는 1번(표준 출력), 오류 문구는 2번(표준 오류)으로 나갑니다. 화면에는 섞여 보이지만 길이 다릅니다. 파이프와 > 는 1번만 옮깁니다.' },
      { code: 'ls score.csv nofile > out.txt      # 오류는 여전히 화면에 나옴\ncat out.txt                        # score.csv 만 들어 있음\nls score.csv nofile 2> err.txt     # 오류만 파일로\ncat err.txt' },
      { h: '2>&1 은 순서가 중요하다' },
      { code: 'ls score.csv nofile > all.txt 2>&1    # 둘 다 파일로\nls score.csv nofile 2>&1 > all.txt    # 오류는 화면에 남음\nls score.csv nofile 2>&1 | wc -l      # 오류까지 파이프로' },
      { p: '2>&1 은 "2번을 지금 1번이 가는 곳으로 보내라"는 뜻입니다. 셸은 왼쪽부터 차례로 처리합니다. 첫 줄은 1번을 먼저 파일로 돌린 뒤 2번이 따라가니 둘 다 파일에 들어갑니다. 둘째 줄은 1번이 아직 화면일 때 2번을 맞춰 놓고 나서 1번만 파일로 돌리니 오류가 화면에 남습니다. cron 에 등록할 때 >> /var/log/작업.log 2>&1 처럼 끝에 붙이는 이유가 이것입니다.' },
      { list: [
        '> 파일: 새로 쓰기. 파일이 있으면 내용이 사라집니다',
        '>> 파일: 끝에 덧붙이기',
        '2>/dev/null: 오류 문구 버리기. 원인을 찾는 중에는 쓰지 않습니다. 단서까지 사라집니다',
        '< 파일: 파일 내용을 명령의 입력으로 넣기. wc -l < score.csv 는 파일 이름 없이 숫자만 나와 스크립트에서 편합니다',
        '| tee 파일: 화면에도 보여 주고 파일에도 저장하기',
      ] },
      { h: '같은 파일로 되돌려 쓰지 않기' },
      { code: 'sort score.csv > score.csv          # 하면 안 됨: 파일이 비워짐\nsort score.csv > sorted.csv         # 다른 이름으로 저장\nmv sorted.csv score.csv             # 확인한 뒤 바꾸기' },
      { p: '셸은 명령을 실행하기 전에 > 뒤의 파일을 먼저 비웁니다. 그래서 첫 줄은 sort 가 읽을 때 이미 빈 파일입니다. 결과를 다른 이름으로 저장하고, 맞는지 본 다음 이름을 바꾸는 순서가 안전합니다.' },
      { h: '평균까지 내 보기' },
      { code: "awk -F, '{sum += $3} END {print sum/NR}' score.csv" },
      { p: 'awk 는 줄마다 { } 안을 실행합니다. 쉼표(-F,)로 나눈 셋째 칸을 sum 에 더하고, 끝(END)에서 줄 수(NR)로 나눕니다. 이 파일의 평균은 83 입니다. 엑셀을 열지 않고도 로그나 CSV 를 바로 집계할 수 있습니다. 명령 연습 "텍스트 다루기 첫걸음"에서 이 흐름을 처음부터 끝까지 쳐 봅니다.' },
    ],
  },
  {
    slug: 'shell-script-basics',
    title: '셸 스크립트 기초: 변수·if·for·while 을 브라우저에서 바로 실행하며 배우기',
    desc: '매번 치던 명령을 파일 하나로 묶는 법입니다. 첫 줄 #!/bin/bash 의 뜻, 변수와 따옴표, 인자 $1, if 와 for, 종료 코드, 초보자가 자주 만나는 오류 문구까지 예시로 정리했습니다.',
    date: '2026-12-31',
    body: [
      { p: '셸 스크립트는 터미널에서 치던 명령을 순서대로 적어 둔 텍스트 파일입니다. 새로운 언어를 배운다기보다, 이미 아는 명령을 파일에 옮기고 조건과 반복을 조금 더하는 것에 가깝습니다. 아래 예시는 모두 이 사이트의 체험 셸(/play/linux)에서 돌아갑니다. if 나 for 를 치고 Enter 를 누르면 > 표시가 나오는데, 문장이 아직 안 끝났으니 이어서 치라는 뜻입니다.' },
      { h: '첫 스크립트 만들고 실행하기' },
      { code: "cat > hello.sh <<'EOF'\n#!/bin/bash\necho \"안녕하세요, $USER\"\ndate +%F\nEOF\n\nbash hello.sh        # bash 에게 읽혀서 실행\nchmod +x hello.sh    # 실행 권한 붙이기\n./hello.sh           # 직접 실행" },
      { list: [
        '#!/bin/bash: 이 파일을 어떤 프로그램으로 실행할지 적는 줄입니다. 반드시 맨 첫 줄이어야 합니다',
        './hello.sh 의 ./ 는 "지금 폴더에 있는"이라는 뜻입니다. 리눅스는 지금 폴더를 자동으로 뒤지지 않아서 hello.sh 만 치면 command not found 가 나옵니다',
        'Permission denied 가 나오면 실행 권한이 없는 것이라 chmod +x 를 합니다. bash hello.sh 로 돌리면 읽기 권한만 있어도 됩니다',
      ] },
      { h: '변수: = 앞뒤에 빈칸을 넣지 않는다' },
      { code: 'name="kim"\ntoday=$(date +%F)          # 명령의 결과를 변수에\ncount=$((3 + 4))            # 정수 계산\necho "$name $today $count"' },
      { p: 'name = "kim" 처럼 빈칸을 넣으면 name 이라는 명령을 실행하려다 command not found 가 납니다. 처음 배울 때 가장 많이 만나는 오류입니다. 쓸 때는 변수 앞에 $ 를 붙이고, 만들 때는 붙이지 않습니다.' },
      { h: '변수는 큰따옴표로 감싼다' },
      { code: "f=\"my report.txt\"\nrm $f        # my 와 report.txt 두 개를 지우려 함\nrm \"$f\"      # my report.txt 하나\necho '$f'    # 작은따옴표 안에서는 글자 그대로 $f" },
      { p: '따옴표가 없으면 셸은 값을 빈칸에서 잘라 여러 낱말로 나눕니다. 값이 비어 있을 때도 문제가 됩니다. [ $x = a ] 에서 x 가 비면 [ = a ] 가 되어 unary operator expected 오류가 나옵니다. "$x" 로 감싸면 둘 다 해결됩니다. 빈칸으로 나누는 것이 목적일 때를 빼면 항상 감싸는 습관이 안전합니다.' },
      { h: '인자: 실행할 때 값을 넘기기' },
      { code: "cat > greet.sh <<'EOF'\n#!/bin/bash\nif [ -z \"$1\" ]; then\n  echo \"사용법: $0 이름\"\n  exit 1\nfi\necho \"$1 님, 인자는 모두 $# 개입니다\"\nEOF\nbash greet.sh\nbash greet.sh lee park" },
      { p: '$1 은 첫째 인자, $# 는 인자 개수, $0 은 스크립트 이름, "$@" 는 인자 전체입니다. 필요한 인자가 없으면 사용법을 보여 주고 끝내는 것이 예의이자 안전장치입니다. 지울 폴더 이름을 인자로 받는 스크립트가 빈 값으로 실행되면 엉뚱한 곳을 지울 수 있습니다.' },
      { h: 'if 와 자주 쓰는 조건' },
      { code: 'if [ "$score" -ge 90 ]; then\n  echo A\nelif [ "$score" -ge 80 ]; then\n  echo B\nelse\n  echo C\nfi' },
      { list: [
        '숫자 비교: -eq 같다, -ne 다르다, -gt 크다, -ge 크거나 같다, -lt 작다, -le 작거나 같다',
        '글자 비교: "$a" = "$b", "$a" != "$b", -z 비어 있다, -n 비어 있지 않다',
        '파일: -f 파일이 있다, -d 폴더가 있다, -e 무엇이든 있다, -x 실행할 수 있다',
        '[ 는 사실 명령 이름입니다. 그래서 [ 뒤와 ] 앞에 빈칸이 꼭 필요합니다',
      ] },
      { h: '반복: for 와 while' },
      { code: 'for f in *.txt; do\n  echo "$f: $(wc -l < "$f")줄"\ndone\n\nfor i in {1..5}; do echo "서버 web0$i"; done\n\nwhile read name score; do\n  echo "$name 은 $score 점"\ndone < score.txt' },
      { p: 'for 는 정해진 목록을 하나씩, while read 는 파일을 한 줄씩 처리합니다. 서버 목록이나 사용자 목록 파일을 읽어 같은 작업을 반복할 때 쓰는 모양입니다. 지우거나 바꾸는 명령을 반복문에 넣을 때는 먼저 그 자리에 echo 를 붙여 무엇이 실행될지 눈으로 확인합니다.' },
      { h: '종료 코드: 성공은 0' },
      { code: 'grep -q root /etc/passwd\necho $?              # 0 이면 성공, 그 밖은 실패\n\ncd /backup || exit 1  # 폴더 이동에 실패하면 여기서 끝내기\nmkdir -p out && cp a.txt out/' },
      { p: '모든 명령은 끝나면서 숫자를 남깁니다. if 는 이 숫자를 보고 판단하므로 if grep -q ...; then 처럼 명령을 바로 조건에 쓸 수 있습니다. cd 가 실패했는데 다음 줄의 rm 이 그대로 실행되면 지금 있는 폴더의 파일이 지워집니다. 그래서 cd 뒤에 || exit 1 을 붙입니다. 스크립트 위쪽에 set -e 를 적으면 실패한 명령에서 멈추게 할 수도 있습니다. 다만 if 조건이나 || 앞에서 난 실패는 멈추지 않으니, 중요한 줄은 직접 확인합니다.' },
      { h: '안 될 때 보는 순서' },
      { list: [
        'bash -n 파일: 실행하지 않고 문법만 검사합니다',
        'bash -x 파일: 실행되는 명령을 한 줄씩 보여 줍니다(체험 셸에는 없고 실제 서버에서 씁니다)',
        'unexpected end of file: fi 나 done 을 빼먹었거나 따옴표를 닫지 않은 경우입니다',
        "윈도우에서 만든 파일이 bad interpreter 나 \\r 오류를 내면 줄바꿈 문자가 다른 것입니다. sed -i 's/\\r$//' 파일 로 고칩니다",
        'cron 에서만 안 되면 경로 문제인 경우가 많습니다. 명령과 파일을 전체 경로로 적습니다',
      ] },
      { p: '이제 명령 연습 "첫 셸 스크립트"에서 성적 파일을 읽어 합격자를 뽑는 스크립트를 직접 만들어 봅니다.' },
    ],
  },
  {
    slug: 'shell-script-case-function',
    title: '셸 스크립트 case 와 함수: 인자로 나누고, 반복은 함수로 묶기',
    desc: 'start·stop·status 처럼 인자에 따라 다르게 움직이는 스크립트를 case 로 쓰고, 여러 번 쓰는 명령은 함수로 묶는 법입니다. local, return 과 종료 코드, 흔한 문법 오류까지 정리했습니다.',
    date: '2027-01-01',
    body: [
      { p: '서버에서 만나는 스크립트는 대개 "인자에 따라 다른 일을 하는" 모양입니다. 솔루션 업체가 주는 start.sh·stop.sh, 예전 /etc/init.d 아래의 서비스 스크립트, 백업 스크립트의 full·incr 같은 것들입니다. 이런 스크립트를 읽고 고치려면 case 와 함수 두 가지를 알아야 합니다. 둘 다 이 사이트의 리눅스 실습 셸에서 그대로 실행됩니다.' },
      { h: 'case: 값 하나를 여러 갈래로 나누기' },
      { code: 'case "$1" in\n  start)\n    echo "시작"\n    ;;\n  stop|halt)\n    echo "멈춤"\n    ;;\n  [0-9]*)\n    echo "숫자로 시작: $1"\n    ;;\n  *)\n    echo "사용법: $0 {start|stop}"\n    exit 1\n    ;;\nesac' },
      { list: [
        '패턴 뒤에 ) 를 붙이고, 그 갈래는 ;; 로 끝냅니다. 맞는 갈래 하나만 실행하고 esac 로 빠져나갑니다',
        'stop|halt 처럼 | 로 여러 값을 한 갈래에 묶습니다',
        '패턴에는 파일 이름처럼 * ? [ ] 를 씁니다. * 는 무엇이든, ? 는 한 글자, [0-9] 는 숫자 한 글자입니다',
        '* 는 모든 값에 맞으므로 맨 마지막에 둡니다. 사용법을 보여 주고 실패 코드로 끝내는 자리입니다',
        '패턴을 따옴표로 감싸면 글자 그대로 비교합니다. "*" 는 별표 한 글자만 맞습니다',
        '짧은 갈래는 start) echo 시작 ;; 처럼 한 줄로 써도 됩니다',
      ] },
      { p: '같은 일을 if 로 쓰면 if [ "$1" = start ]; then ... elif [ "$1" = stop ] || [ "$1" = halt ]; then ... 처럼 길어집니다. 비교할 값이 하나이고 갈래가 셋 이상이면 case 가 읽기 쉽습니다. 범위 비교(점수가 90 이상)처럼 크기를 따지는 일은 case 로 못 하니 if 를 씁니다.' },
      { h: '함수: 여러 번 쓰는 명령에 이름 붙이기' },
      { code: 'log() {\n  echo "$(date \'+%F %T\') $*" >> /var/log/myjob.log\n}\n\ndie() { echo "오류: $1" >&2; exit 1; }\n\nlog "백업 시작"\n[ -d /backup ] || die "/backup 이 없어요"\nlog "백업 끝"' },
      { list: [
        '이름() { 명령들 } 이 기본 모양입니다. function 이름 { } 로도 씁니다',
        '한 줄로 쓸 때는 } 앞에 ; 가 꼭 있어야 합니다. die() { echo x } 는 } 를 echo 의 인자로 읽어 끝나지 않습니다',
        '함수는 부르기 전에 정의해야 합니다. 그래서 보통 스크립트 위쪽에 함수를 모아 둡니다',
        '부를 때는 괄호 없이 명령처럼 씁니다: log "백업 시작"',
        '함수 안에서 $1, $2, $#, $* 는 스크립트의 인자가 아니라 함수에 넘긴 인자입니다. $0 은 그대로 스크립트 이름입니다',
      ] },
      { h: 'local: 함수 안에서만 쓰는 변수' },
      { code: 'count=10\nshow() {\n  local count=1      # 바깥 count 와 다른 변수\n  echo "안: $count"\n}\nshow\necho "밖: $count"   # 10 그대로' },
      { p: 'local 을 빼면 함수 안에서 바꾼 값이 바깥 변수를 덮어씁니다. 반복문의 i 나 임시 파일 이름처럼 흔한 이름이 겹쳐 생기는 버그가 많으니, 함수 안에서 만드는 변수에는 습관처럼 local 을 붙입니다.' },
      { h: 'return 과 종료 코드: 함수는 성공·실패를 돌려준다' },
      { code: 'is_running() {\n  [ -f /var/run/app.pid ]      # 마지막 명령의 결과가 함수의 결과\n}\nhas_space() {\n  local used=$(df --output=pcent / | tail -1 | tr -dc 0-9)\n  [ "$used" -lt 90 ] || return 1\n  return 0\n}\n\nif is_running; then echo "이미 실행 중"; exit 0; fi\nhas_space || die "디스크가 90% 넘었어요"' },
      { p: 'return 은 함수를 끝내고 0~255 숫자를 $? 로 넘깁니다. 결과 "값"을 돌려주는 용도가 아닙니다. 계산한 값이 필요하면 함수 안에서 echo 하고 부르는 쪽에서 result=$(함수 인자) 로 받습니다. 반대로 exit 는 함수 안에서 써도 스크립트 전체를 끝냅니다. die 함수가 그렇게 동작합니다.' },
      { h: '두 번 실행해도 안전하게' },
      { p: 'start 를 실수로 두 번 실행해도 프로세스가 둘 뜨지 않고, stop 을 두 번 해도 오류로 멈추지 않게 만드는 것이 운영 스크립트의 기본입니다. 위의 is_running 같은 함수로 먼저 상태를 보고, 이미 원하는 상태면 그대로 끝냅니다. cron 이나 배포 도구가 스크립트를 다시 돌려도 사고가 나지 않습니다.' },
      { h: '자주 만나는 오류' },
      { list: [
        "syntax error near unexpected token `)': 앞 갈래의 ;; 를 빼먹어 다음 패턴을 명령으로 읽었습니다",
        'syntax error: unexpected end of file: esac 나 함수의 } 를 빠뜨렸습니다. bash -n 파일 로 실행 전에 찾습니다',
        'command not found (함수 이름): 함수를 정의하기 전에 불렀습니다. 정의를 위로 옮깁니다',
        'local: can only be used in a function: local 은 함수 밖에서 쓸 수 없습니다',
        "return: can only `return' from a function or sourced script: 스크립트 본문에서 끝낼 때는 exit 를 씁니다",
      ] },
      { p: '이 사이트의 명령 연습 "셸 스크립트 case 와 함수" 에서 start·stop·status 제어 스크립트를 한 줄씩 쳐서 만들고 실행해 볼 수 있습니다.' },
    ],
  },
  {
    slug: 'load-average-vmstat',
    title: 'load average 와 vmstat 제대로 읽기: 숫자 하나로 CPU·디스크·메모리 병목 가르기',
    desc: 'load average 가 무엇을 세는지, CPU 개수와 어떻게 비교하는지, vmstat 의 r·b·si·so·wa·st 칸이 각각 무엇을 말하는지 예시 출력으로 정리했습니다. load 는 높은데 CPU 는 노는 경우도 다룹니다.',
    date: '2026-12-25',
    body: [
      { p: '"서버가 느리다"는 연락을 받고 들어가면 대부분 uptime 이나 top 첫 줄의 load average 부터 봅니다. 그런데 이 숫자를 CPU 사용률로 오해하면 엉뚱한 곳을 고치게 됩니다. load 가 무엇을 세는지 알고, vmstat 몇 칸만 같이 보면 병목이 CPU 인지 디스크인지 메모리인지 1분 안에 가를 수 있습니다.' },
      { h: 'load average 는 무엇을 세나' },
      { code: '$ uptime\n 14:02:11 up 41 days,  3:12,  2 users,  load average: 7.92, 6.10, 3.05\n$ nproc\n4\n$ cat /proc/loadavg\n7.92 6.10 3.05 9/412 288113' },
      { list: [
        '세 숫자는 1분, 5분, 15분 동안의 평균입니다. 백분율이 아니라 "일하고 있거나 일할 차례를 기다리는 작업 수"입니다',
        '리눅스는 실행 중·실행 대기(R 상태)에 더해 디스크·NFS 응답을 기다리는(D 상태) 작업까지 셉니다. 그래서 디스크가 막혀도 load 가 오릅니다',
        'CPU 개수(nproc)와 비교합니다. 4코어에서 load 4 면 꽉 찬 것이고, 8 이면 작업 절반이 줄 서 있는 것입니다',
        '1분 > 5분 > 15분이면 지금 나빠지는 중, 반대면 가라앉는 중입니다. 위 예시는 4코어에 7.92 이고 오르는 중이라 지금 바로 봐야 하는 상황입니다',
        '/proc/loadavg 의 9/412 는 "지금 실행 가능한 작업 9개 / 전체 412개"입니다',
      ] },
      { h: 'vmstat: 첫 줄은 버린다' },
      { code: '$ vmstat 1 5\nprocs -----------memory---------- ---swap-- -----io---- -system-- ------cpu-----\n r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 1  0      0 812340  10220 2210344    0    0     3    12  110  190  2  1 97  0  0\n 9  0      0 805112  10220 2210400    0    0     0    40 4210 8120 93  6  1  0  0\n 8  1      0 804980  10220 2210412    0    0     0    36 4188 8044 94  5  1  0  0' },
      { p: '맨 첫 줄은 부팅 이후 평균이라 지금 상태가 아닙니다. 1 5 처럼 간격과 횟수를 주고 둘째 줄부터 읽습니다. 칸이 많지만 처음엔 아래 여덟 칸이면 충분합니다.' },
      { list: [
        'r: CPU 를 쓰거나 기다리는 작업 수. CPU 개수보다 계속 크면 CPU 부족',
        'b: 디스크 등 입출력을 기다리며 잠든(D 상태) 작업 수. 0 이 아니고 계속 있으면 입출력을 의심',
        'si / so: 스왑에서 읽고(si) 쓰는(so) 양. 둘 다 0 이어야 정상. 계속 숫자가 나오면 메모리 부족',
        'free / cache: free 가 작은 것은 정상입니다. 리눅스는 남는 메모리를 cache 로 씁니다. 판단은 free -h 의 available 로 합니다',
        'us / sy: 사용자 프로그램 / 커널이 쓴 CPU 비율. sy 가 유난히 높으면 시스템 호출·인터럽트가 많은 것',
        'id: 놀고 있는 CPU 비율',
        'wa: CPU 가 놀면서 입출력 끝나기를 기다린 비율. 높으면 디스크가 병목',
        'st: 가상 머신에서 하이퍼바이저가 다른 VM 에 CPU 를 준 비율(steal). 높으면 OS 안이 아니라 호스트가 바쁜 것',
      ] },
      { h: '세 가지 흔한 모양' },
      { p: '① CPU 가 모자랄 때: 위 예시처럼 r 이 코어 수(4)보다 크고 us 가 90% 넘게, id 는 거의 0 입니다. ps 로 CPU 를 먹는 프로세스를 찾습니다.' },
      { code: "ps -eo pid,user,%cpu,etime,cmd --sort=-%cpu | head\nmpstat -P ALL 1 3     # 코어 하나만 100% 면 한 줄짜리(단일 스레드) 작업" },
      { p: '② 디스크가 막혔을 때: load 는 높은데 us 는 낮고 id 와 wa 가 큽니다. b 칸이 계속 0 이 아닙니다. CPU 를 늘려도 소용없는 경우입니다.' },
      { code: ' r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 0  6      0 790112  10220 2210400    0    0  9120 48210 1210 2120  3  2 41 54  0\n\niostat -xz 1 3        # %util 100% 가까운 장치, r_await·w_await 가 큰 장치\nps -eo state,pid,cmd | awk \'$1=="D"\'   # 무엇이 입출력을 기다리나' },
      { p: '③ 메모리가 모자랄 때: si·so 가 계속 나오고 wa 도 같이 오릅니다. 스왑을 읽고 쓰느라 디스크까지 바빠지는 모양입니다. 커널이 프로세스를 죽였는지도 봅니다.' },
      { code: " r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 2  3 812004  41200   1020  80112 2210 4120  2400  4300 2210 3900 12  8 30 50  0\n\nfree -h\nps -eo pid,rss,cmd --sort=-rss | head\njournalctl -k | grep -iE 'out of memory|killed process'" },
      { h: 'load 는 높은데 CPU 는 노는 경우' },
      { p: 'load 가 수십인데 top 에서 CPU 는 거의 놀고 있다면 D 상태 작업이 쌓인 것입니다. NFS 서버가 응답을 멈췄거나, SAN 경로가 끊겼거나, 디스크가 죽어 가는 경우가 대부분입니다. 이때 kill -9 는 듣지 않습니다. dmesg 에 입출력 오류나 NFS "not responding" 이 있는지 먼저 봅니다.' },
      { code: 'dmesg -T | grep -iE "i/o error|not responding|blocked for more than" | tail\nmount -t nfs,nfs4\nmultipath -ll 2>/dev/null | grep -iE "failed|faulty"' },
      { h: '가상 머신이라면 st 를 꼭 본다' },
      { p: 'VM 안에서 st 가 5~10% 를 넘게 계속 나오면 같은 ESXi 호스트의 다른 VM 들이 CPU 를 나눠 쓰느라 이 VM 이 차례를 못 받는 것입니다. OS 안에서 아무리 찾아도 범인이 없습니다. vCenter 에서 그 VM 의 CPU 준비 시간(CPU Ready)과 호스트 사용률을 같이 봅니다.' },
      { h: '언제부터였는지: sar' },
      { p: 'sysstat 이 켜져 있으면 지난 기록을 볼 수 있습니다. "어제 밤 2시부터 wa 가 올랐다" 같은 시점이 원인을 찾는 가장 큰 단서입니다. 켜져 있지 않다면 지금 켜 두는 것이 다음 장애를 위한 준비입니다.' },
      { code: 'sar -q            # 오늘 load 기록 (runq-sz, ldavg-1)\nsar -u            # CPU (us·sy·wa·st)\nsar -r            # 메모리\nsar -q -f /var/log/sa/sa24   # 24일 기록 (Ubuntu 는 /var/log/sysstat/)\nsystemctl enable --now sysstat' },
      { h: '정리' },
      { list: [
        'load 는 CPU 개수와 비교한다. 백분율이 아니다',
        'vmstat 은 둘째 줄부터. r(CPU), b·wa(디스크), si·so(메모리), st(가상화 호스트)',
        'load 높은데 CPU 가 놀면 D 상태, 즉 디스크·NFS·SAN 을 본다',
        '조치하기 전에 출력을 파일로 남긴다. 재부팅하면 증거가 사라진다',
      ] },
    ],
  },
  {
    slug: 'linux-find-command',
    title: 'find 명령어 사용법: 이름, 크기, 날짜로 찾고 한 번에 처리하기',
    desc: 'find로 파일을 이름·크기·수정 시각으로 찾고, -exec와 xargs로 안전하게 지우거나 옮기는 방법을 예제로 정리했습니다.',
    date: '2026-12-13',
    body: [
      { p: 'find는 폴더를 따라 내려가며 조건에 맞는 파일을 찾는 명령입니다. 기본 형태는 "find 어디서 조건 동작"입니다. 동작을 적지 않으면 찾은 경로를 출력합니다.' },
      { h: '이름으로 찾기' },
      { code: "find /var/log -name '*.log'          # 대소문자 구분\nfind . -iname 'readme*'                # 대소문자 무시\nfind . -type d -name node_modules      # 폴더만\nfind . -type f -not -name '*.js'       # 조건 뒤집기" },
      { p: "패턴은 꼭 작은따옴표로 감쌉니다. 따옴표가 없으면 셸이 *.log를 현재 폴더의 파일 이름으로 먼저 바꿔 버려서, 현재 폴더에 log 파일이 하나 있으면 그 이름 하나만 찾게 됩니다." },
      { h: '크기로 찾기' },
      { code: 'find / -xdev -type f -size +500M 2>/dev/null      # 500MB보다 큰 파일\nfind . -type f -size -1k                          # 1KB보다 작은 파일\nfind . -type f -empty                              # 빈 파일' },
      { p: '-xdev는 다른 파일 시스템(마운트된 디스크, /proc 등)으로 넘어가지 않게 합니다. 디스크가 찼을 때 루트 파일 시스템에서 큰 파일을 찾는 데 유용합니다. 2>/dev/null은 권한이 없어 못 읽는 폴더의 오류 메시지를 숨깁니다.' },
      { h: '날짜로 찾기' },
      { code: 'find /var/backups -type f -mtime +14      # 14일보다 오래전에 수정\nfind . -type f -mmin -30                   # 최근 30분 안에 수정\nfind . -newer config.yml                   # config.yml보다 나중에 수정' },
      { p: '-mtime은 24시간 단위로 셉니다. +14는 "14일을 넘게 지난", -1은 "24시간 안"입니다. 경계가 헷갈리면 -mmin으로 분 단위를 쓰는 편이 정확합니다.' },
      { h: '찾은 파일 처리하기' },
      { code: "# 지우기 전에 반드시 목록부터 확인\nfind /tmp/cache -type f -mtime +7 -print\nfind /tmp/cache -type f -mtime +7 -delete\n\n# 명령 실행: {}가 파일 이름, + 는 여러 개를 모아 한 번에 실행\nfind . -name '*.sh' -exec chmod 755 {} +\n\n# 이름에 공백이 있어도 안전하게 xargs로 넘기기\nfind . -name '*.tmp' -print0 | xargs -0 rm -f" },
      { list: ["-exec ... \\; 는 파일마다 한 번씩, -exec ... + 는 모아서 실행해 훨씬 빠르다", '-delete는 되돌릴 수 없다. 같은 조건으로 -print를 먼저 돌려 본다', "-delete는 조건 뒤에 둔다. find . -delete -name '*.tmp'처럼 앞에 두면 조건과 상관없이 전부 지운다", '-print0와 xargs -0은 파일 이름을 널 문자로 구분해 공백, 줄바꿈이 있어도 깨지지 않는다'] },
      { h: '깊이와 성능' },
      { code: "find . -maxdepth 1 -type f          # 바로 아래만\nfind . -path ./node_modules -prune -o -name '*.js' -print   # 특정 폴더 건너뛰기" },
      { p: '-prune은 큰 폴더를 아예 들어가지 않게 해 검색을 크게 빠르게 합니다. 이름만 빠르게 찾을 거라면 미리 만든 색인을 쓰는 locate(plocate)도 있지만, 색인이 갱신되기 전의 새 파일은 찾지 못합니다.' },
      { h: '자주 쓰는 조합' },
      { list: ['디스크 정리: find / -xdev -type f -size +1G -exec ls -lh {} +', '오래된 로그 압축: find /var/log/app -name "*.log" -mtime +3 -exec gzip {} +', '권한이 이상한 파일 찾기: find /var/www -type f -perm -o+w (누구나 쓸 수 있는 파일)', '주인 없는 파일 찾기: find / -xdev -nouser (지운 사용자의 파일)'] },
    ],
  },
  {
    slug: 'tar-gzip-guide',
    title: 'tar 압축과 해제 옵션 정리: tar.gz, tar.xz, 일부만 풀기, 제외하기',
    desc: 'tar의 c·x·t·z·J·f 옵션 뜻과 압축 형식별 차이, 특정 파일만 풀기, 폴더 제외, 권한 유지까지 예제로 정리했습니다.',
    date: '2026-12-13',
    body: [
      { p: 'tar는 여러 파일을 하나로 묶는 도구이고, 압축은 gzip, xz, zstd 같은 압축기가 합니다. 그래서 파일 이름이 .tar.gz처럼 두 단계로 붙습니다. 옵션 글자 몇 개만 이해하면 외울 필요가 없습니다.' },
      { h: '옵션 글자의 뜻' },
      { list: ['c: 만들기(create)', 'x: 풀기(extract)', 't: 목록 보기(list)', 'f: 파일 이름이 바로 뒤에 온다. 거의 항상 붙인다', 'v: 처리하는 파일 이름을 보여 준다', 'z: gzip(.tar.gz, .tgz), J: xz(.tar.xz), --zstd: zstd(.tar.zst)', 'C: 이 폴더로 이동해서 처리'] },
      { h: '기본 명령' },
      { code: "tar czf site.tar.gz site/            # 묶고 gzip 압축\ntar tzf site.tar.gz | head           # 안에 뭐가 있는지 먼저 확인\ntar xzf site.tar.gz -C /tmp/restore  # 다른 폴더에 풀기\ntar xf site.tar.gz                   # 요즘 tar는 형식을 알아서 판단" },
      { p: '풀기 전에 t로 목록을 보는 습관이 중요합니다. 어떤 압축 파일은 최상위 폴더 없이 파일을 흩어 놓아서, 현재 폴더에 바로 풀면 파일이 뒤섞입니다.' },
      { h: '압축 형식 고르기' },
      { list: ['gzip(z): 빠르고 어디서나 풀린다. 로그, 일상 백업', 'xz(J): 가장 작지만 느리다. 배포용 파일처럼 한 번 만들고 여러 번 받는 경우', 'zstd(--zstd): gzip보다 빠르고 작다. 최신 배포판에서 백업용으로 좋다', '이미 압축된 파일(jpg, mp4, zip)은 다시 압축해도 거의 줄지 않는다'] },
      { code: 'tar cJf logs.tar.xz logs/\ntar --zstd -cf db.tar.zst dump/\nXZ_OPT=-T0 tar cJf big.tar.xz data/     # xz를 모든 CPU 코어로' },
      { h: '일부만 풀기, 제외하기' },
      { code: "tar xzf site.tar.gz site/config/app.yml        # 한 파일만\ntar xzf site.tar.gz --wildcards 'site/*.conf'   # 패턴으로\ntar czf app.tar.gz --exclude='node_modules' --exclude='*.log' app/" },
      { p: '풀 때 쓰는 경로는 목록(t)에 나온 그대로여야 합니다. ./site/로 묶었으면 ./site/config/app.yml로 적어야 찾습니다. --exclude는 묶는 경로보다 앞에 두는 편이 안전합니다.' },
      { h: '권한과 소유자 유지' },
      { code: 'sudo tar cpzf etc-backup.tar.gz /etc\nsudo tar xpzf etc-backup.tar.gz -C /' },
      { p: 'p는 권한을 그대로 유지합니다. root로 풀면 소유자도 원래대로 돌아오고, 일반 사용자로 풀면 소유자는 푸는 사람이 됩니다. tar는 절대 경로의 맨 앞 /를 떼고 저장하므로("Removing leading /" 메시지), 풀 때 -C /를 줘야 원래 자리로 갑니다.' },
      { h: '원격으로 바로 보내기' },
      { code: 'tar czf - /var/www | ssh backup@backup-host "cat > www-$(date +%F).tar.gz"\nssh server "tar czf - /etc/nginx" | tar xzf - -C ./nginx-copy' },
      { p: 'f 뒤에 -를 주면 파일 대신 표준 입출력을 씁니다. 중간 파일 없이 압축하면서 바로 다른 서버로 보낼 수 있어 디스크가 거의 찬 서버에서 유용합니다.' },
      { h: '흔한 오류' },
      { list: ['"gzip: stdin: not in gzip format": 확장자는 .gz인데 실제로는 압축이 안 된 tar이거나, 내려받다 HTML 오류 페이지를 받은 경우. file 명령으로 실제 형식을 확인', '"Cannot open: Permission denied": 풀 위치에 쓰기 권한이 없음', '용량이 이상하게 클 때: 이미 압축된 파일을 넣었거나 node_modules 같은 폴더가 들어감'] },
    ],
  },
  {
    slug: 'linux-process-ps-top-kill',
    title: '리눅스 프로세스 확인과 종료: ps, top, kill 신호, 좀비 프로세스',
    desc: '어떤 프로그램이 CPU와 메모리를 쓰는지 찾고, kill 신호의 차이와 안전하게 끝내는 순서, 좀비 프로세스의 정체를 정리했습니다.',
    date: '2026-12-13',
    tool: 'cron',
    body: [
      { p: '서버가 느려지면 가장 먼저 어떤 프로세스가 자원을 쓰는지 봐야 합니다. 프로세스는 실행 중인 프로그램이고, 각자 번호(PID)와 부모 번호(PPID)를 가집니다.' },
      { h: 'ps로 지금 상태 보기' },
      { code: 'ps aux --sort=-%cpu | head -10     # CPU 많이 쓰는 순\nps aux --sort=-%mem | head -10     # 메모리 많이 쓰는 순\nps -ef --forest | less             # 부모-자식 관계를 나무 모양으로\npgrep -a java                      # 이름으로 PID 찾기' },
      { list: ['%CPU: 최근 CPU 사용률. 코어가 여럿이면 100%를 넘을 수 있다', 'RSS: 실제로 메모리에 올라 있는 크기(KB)', 'VSZ: 예약한 가상 메모리. 크게 나와도 실제 사용과는 다르다', 'STAT: R 실행 중, S 대기, D 디스크 대기(끊을 수 없음), Z 좀비, T 멈춤'] },
      { h: 'top으로 실시간 보기' },
      { code: 'top            # 실행 중 P: CPU순, M: 메모리순, 1: 코어별, k: 종료, q: 나가기\ntop -o %MEM\nhtop           # 설치돼 있다면 더 보기 쉬움' },
      { p: 'top 첫 줄의 load average는 1분, 5분, 15분 평균 대기 작업 수입니다. 코어 수보다 계속 높으면 일이 밀리는 중입니다. %Cpu 줄의 wa(I/O 대기)가 높으면 CPU가 아니라 디스크가 병목입니다.' },
      { h: 'kill 신호의 차이' },
      { list: ['SIGTERM(15, 기본값): "정리하고 끝내라". 프로그램이 파일을 저장하고 연결을 닫을 기회를 준다', 'SIGINT(2): Ctrl+C와 같다', 'SIGHUP(1): 많은 데몬이 "설정 다시 읽기"로 쓴다 (nginx reload도 이 방식)', 'SIGKILL(9): 커널이 바로 끝낸다. 프로그램은 막을 수도, 정리할 수도 없다'] },
      { code: 'kill 12345            # SIGTERM\nsleep 10; kill -0 12345 && echo "아직 살아 있음"\nkill -9 12345         # 그래도 안 끝날 때만\npkill -f "node server.js"   # 명령줄로 찾아 끝내기' },
      { p: '처음부터 kill -9를 쓰면 데이터베이스는 복구 과정을 거쳐야 하고, 쓰던 파일은 반쯤 쓰인 채 남을 수 있습니다. 항상 SIGTERM을 먼저 보내고 몇 초 기다립니다. systemd로 띄운 서비스는 kill 대신 systemctl stop을 써야 다시 살아나지 않습니다.' },
      { h: '좀비 프로세스' },
      { p: '좀비(Z)는 이미 끝났지만 부모가 종료 결과를 거둬 가지 않아 목록에만 남은 프로세스입니다. 메모리나 CPU를 쓰지 않으므로 몇 개는 문제가 아닙니다. kill로는 지워지지 않습니다. 이미 죽어 있기 때문입니다.' },
      { code: "ps -eo pid,ppid,stat,cmd | awk '$3 ~ /Z/'     # 좀비와 그 부모 찾기" },
      { p: '좀비가 계속 늘면 부모 프로그램의 버그입니다. 부모를 재시작하면 좀비는 init(systemd)이 넘겨받아 정리합니다. Docker 컨테이너 안에서 셸 스크립트가 PID 1이면 좀비가 쌓이기 쉬운데, docker run --init을 쓰면 작은 init이 대신 거둬 줍니다.' },
      { h: 'D 상태(끊을 수 없는 대기)' },
      { p: 'D 상태는 디스크나 네트워크 파일 시스템의 응답을 기다리는 중이라 kill -9도 듣지 않습니다. NFS 서버가 끊겼거나 디스크가 고장 나기 시작했을 때 주로 보입니다. dmesg에 I/O 오류가 있는지 먼저 확인합니다.' },
      { h: '점검 순서' },
      { list: ['uptime으로 부하 확인 → top으로 CPU·메모리·wa 확인', 'ps aux --sort로 범인 후보 찾기', '서비스라면 journalctl -u 서비스명으로 최근 로그 확인', '끝낼 때는 systemctl stop 또는 kill(SIGTERM) → 기다림 → 필요할 때만 -9'] },
    ],
  },
  {
    slug: 'linux-port-check-ss',
    title: '포트가 열려 있는지, 누가 쓰는지 확인하기: ss, lsof, curl, nc',
    desc: '"Address already in use" 오류가 날 때 포트를 잡은 프로세스를 찾고, 서버 안과 밖에서 포트가 열렸는지 확인하는 순서를 정리했습니다.',
    date: '2026-12-13',
    tool: 'subnet',
    body: [
      { p: '서비스가 안 열릴 때 원인은 보통 세 가지입니다. 프로그램이 그 포트에서 기다리지 않거나, 기다리지만 127.0.0.1에서만 기다리거나, 방화벽이 막고 있습니다. 안쪽부터 바깥쪽으로 차례대로 확인하면 빠르게 좁힐 수 있습니다.' },
      { h: '1. 듣고 있는 포트 보기: ss' },
      { code: 'sudo ss -tlnp            # TCP, 듣는 중, 숫자로, 프로세스까지\nsudo ss -tlnp | grep :443\nss -tn state established | wc -l   # 지금 연결 수' },
      { list: ['t: TCP (u는 UDP)', 'l: listen 상태만', 'n: 이름 대신 숫자 (DNS 조회가 없어 빠르다)', 'p: 어떤 프로세스인지 (다른 사용자의 프로세스는 sudo가 필요)'] },
      { p: '결과의 Local Address 칸을 봅니다. 0.0.0.0:80 이나 [::]:80 은 모든 주소에서 받고, 127.0.0.1:3306 은 서버 안에서만 받습니다. 데이터베이스는 127.0.0.1에만 두는 것이 안전합니다. 예전 자료의 netstat -tlnp도 같은 정보를 주지만 새 배포판에는 기본으로 없는 경우가 많습니다.' },
      { h: '2. "Address already in use" 해결' },
      { code: 'sudo ss -tlnp | grep :3000\n# LISTEN 0 511 *:3000 *:* users:(("node",pid=48213,fd=22))\nps -fp 48213\nsudo lsof -i :3000' },
      { p: '이전에 띄운 개발 서버가 백그라운드에 남아 있는 경우가 가장 흔합니다. 무엇인지 확인한 뒤 끝내거나, 다른 포트를 씁니다. 프로그램을 막 끝냈는데도 잠시 이 오류가 나면 이전 연결이 TIME_WAIT로 남은 것이라 잠시 뒤 풀립니다. 서버 프로그램은 보통 SO_REUSEADDR 옵션으로 이를 피합니다.' },
      { h: '3. 서버 안에서 접속해 보기' },
      { code: 'curl -sv http://127.0.0.1:8081/health\ncurl -skI https://localhost/\nnc -zv 127.0.0.1 5432' },
      { p: '서버 안에서 되는데 밖에서 안 되면 원인은 듣는 주소(127.0.0.1 전용)나 방화벽, 공유기입니다. 안에서도 안 되면 프로그램 자체 문제이니 로그를 봅니다.' },
      { h: '4. 방화벽 확인' },
      { code: 'sudo ufw status verbose            # Ubuntu\nsudo firewall-cmd --list-all       # Rocky, RHEL\nsudo nft list ruleset | less       # 아래쪽 실제 규칙' },
      { p: 'Docker로 -p 8081:8081처럼 포트를 열면 Docker가 iptables 규칙을 직접 넣어서 ufw 규칙을 건너뛸 수 있습니다. 바깥에 열 필요가 없는 컨테이너는 -p 127.0.0.1:8081:8081처럼 주소를 지정해 서버 안에서만 열고, nginx가 앞에서 받게 하는 편이 안전합니다.' },
      { h: '5. 바깥에서 확인' },
      { code: 'nc -zv example.com 443          # 다른 컴퓨터에서\ncurl -sI https://example.com/' },
      { p: '집에서 운영하는 서버라면 공유기 포트포워딩도 확인 대상입니다. 같은 집 안에서 공인 주소로 접속하면 공유기에 따라 안 될 수 있으므로(헤어핀 NAT), 바깥 확인은 휴대폰 데이터처럼 다른 통신망에서 합니다.' },
      { h: '정리' },
      { list: ['ss -tlnp로 누가 어떤 주소에서 듣는지', 'curl, nc로 서버 안에서 접속', '방화벽과 Docker 포트 공개 범위', '다른 통신망에서 바깥 접속', '열어 둘 필요가 없는 포트(DB, 관리 화면)는 공유기와 방화벽에서 닫는다'] },
    ],
  },
  {
    slug: 'vim-survival-guide',
    title: 'vim 최소 생존법: 서버에서 설정 파일 고치고 저장하고 나가기',
    desc: '서버에 vim만 있을 때 필요한 모드 개념, 저장·종료, 찾기·바꾸기, 줄 단위 편집, 실수 되돌리기를 짧게 정리했습니다.',
    date: '2026-12-13',
    tool: 'regex',
    body: [
      { p: '서버에는 편한 편집기가 없고 vim(또는 vi)만 있는 경우가 많습니다. 처음 열면 글자를 쳐도 입력이 안 되고 나가는 법도 모르기 쉬운데, 모드 개념 하나만 알면 됩니다.' },
      { h: '모드 세 가지' },
      { list: ['일반 모드: 처음 열린 상태. 키가 명령이다 (이동, 삭제, 복사)', '입력 모드: i를 누르면 들어간다. 글자가 그대로 입력된다', '명령 모드: 일반 모드에서 :을 누르면 아래에 명령 줄이 생긴다 (저장, 종료, 바꾸기)', '어느 모드든 Esc를 누르면 일반 모드로 돌아온다. 헷갈리면 Esc'] },
      { h: '저장하고 나가기' },
      { code: ':w          저장\n:q          나가기 (바뀐 게 있으면 거부)\n:wq 또는 ZZ 저장하고 나가기\n:q!         저장하지 않고 나가기\n:w !sudo tee %   권한 없이 열었을 때 sudo로 저장 (vim)' },
      { p: '권한이 없는 파일을 일반 사용자로 열어 고쳤다면 마지막 줄 방법으로 저장할 수 있습니다. 처음부터 sudoedit 파일명이나 sudo vim 파일명으로 여는 편이 낫습니다.' },
      { h: '입력 시작 키' },
      { list: ['i: 커서 앞에서 입력', 'a: 커서 뒤에서 입력', 'o: 아래에 새 줄을 만들고 입력', 'A: 줄 끝에서 입력, I: 줄 처음에서 입력'] },
      { h: '이동' },
      { code: 'gg       파일 처음\nG        파일 끝\n:42      42번째 줄로\n0 / $    줄 처음 / 끝\nw / b    다음 단어 / 이전 단어\nCtrl+f / Ctrl+b   한 화면 아래 / 위' },
      { h: '지우기, 복사, 붙이기' },
      { code: 'x        글자 하나 지우기\ndd       줄 지우기 (잘라내기)\n3dd      세 줄 지우기\nyy       줄 복사\np        커서 아래에 붙이기\nu        되돌리기\nCtrl+r   다시 하기' },
      { p: 'u는 여러 번 누를 수 있어 실수를 차례로 되돌립니다. 많이 망가졌으면 :q!로 저장하지 않고 나간 뒤 다시 여는 것이 가장 확실합니다.' },
      { h: '찾기와 바꾸기' },
      { code: '/listen       아래로 찾기 (n 다음, N 이전)\n?server       위로 찾기\n:%s/8080/8081/g      파일 전체에서 8080을 8081로\n:%s/old/new/gc       하나씩 물어보며 바꾸기\n:set nu              줄 번호 보이기' },
      { p: '바꾸기 명령의 찾을 말은 정규식입니다. 점(.)이나 슬래시(/)가 들어가면 \\. 처럼 앞에 역슬래시를 붙이거나, :%s#/var/www#/srv/www#g 처럼 구분자를 다른 글자로 바꿉니다.' },
      { h: '설정 파일을 고칠 때 습관' },
      { list: ['고치기 전에 cp app.conf app.conf.bak으로 사본을 만든다', '저장한 뒤 nginx -t, sshd -t처럼 그 프로그램의 설정 검사를 먼저 돌린다', 'sshd 설정을 고칠 때는 접속을 하나 더 열어 둔 채로 시험한다. 잘못되면 열어 둔 창으로 되돌린다', '탭과 공백이 섞이면 YAML 같은 파일은 깨진다. :set list로 보이게 할 수 있다'] },
      { h: '여러 줄 한 번에 고치기' },
      { p: 'Ctrl+v로 세로 블록을 고른 뒤 I를 누르고 # 을 입력하고 Esc를 누르면 고른 줄 앞에 한꺼번에 주석이 붙습니다. 설정 파일에서 여러 줄을 잠시 끌 때 편합니다. 줄 범위에 명령을 줄 수도 있습니다.' },
      { code: ':10,20s/^/# /     10~20번째 줄 앞에 주석\n:10,20d           10~20번째 줄 지우기\n.                 방금 한 편집 다시 하기' },
      { p: '서버에 nano가 있다면 아래쪽에 단축키가 표시되어 더 쉽습니다. 다만 최소 설치 서버나 컨테이너에는 vi만 있는 경우가 많아 위 정도는 익혀 두면 좋습니다.' },
    ],
  },
  {
    slug: 'docker-basic-commands',
    title: 'Docker 자주 쓰는 명령 정리: 실행, 로그, 접속, 정리, 재시작 정책',
    desc: '작은 서버에서 Docker로 서비스를 돌릴 때 매일 쓰는 명령과, 디스크를 잡아먹는 이미지·로그를 정리하는 방법입니다.',
    date: '2026-12-13',
    tool: 'compose',
    body: [
      { p: '이 사이트의 백엔드도 Docker 컨테이너로 돌아갑니다. 처음에는 명령이 많아 보이지만 실제로 매일 쓰는 것은 열 개 남짓입니다.' },
      { h: '상태 보기' },
      { code: 'docker ps                       # 실행 중인 컨테이너\ndocker ps -a                    # 멈춘 것까지\ndocker stats --no-stream        # CPU, 메모리 사용량\ndocker inspect app | less       # 설정 전체 (환경 변수, 마운트, 네트워크)' },
      { p: 'STATUS 칸에 Restarting이나 Exited (1)이 보이면 컨테이너가 죽은 것입니다. 바로 로그를 봅니다.' },
      { h: '로그 보기' },
      { code: 'docker logs --tail 100 app\ndocker logs -f --since 10m app      # 최근 10분부터 계속 따라가기\ndocker logs app 2>&1 | grep -i error' },
      { p: '컨테이너 로그는 기본으로 크기 제한 없이 쌓여 디스크를 채울 수 있습니다. /etc/docker/daemon.json에 로그 크기 상한을 두는 것을 권합니다. 이 설정은 새로 만드는 컨테이너부터 적용됩니다.' },
      { code: '{\n  "log-driver": "json-file",\n  "log-opts": { "max-size": "20m", "max-file": "3" }\n}' },
      { h: '실행과 재시작 정책' },
      { code: 'docker run -d --name app \\\n  --restart unless-stopped \\\n  -p 127.0.0.1:8081:8081 \\\n  -e SPRING_PROFILES_ACTIVE=prod \\\n  -v /srv/app/uploads:/app/uploads \\\n  --memory 1g \\\n  app-image:latest' },
      { list: ['--restart unless-stopped: 죽거나 서버가 재부팅돼도 다시 뜬다. 직접 멈춘 경우는 제외', '-p 127.0.0.1:...: 서버 안에서만 열고 nginx가 앞에서 받는다', '-v: 컨테이너를 지워도 남아야 하는 파일(업로드, DB 데이터)은 반드시 바깥 폴더나 볼륨에 둔다', '--memory: 한 컨테이너가 메모리를 다 먹어 다른 서비스까지 죽이는 것을 막는다'] },
      { h: '컨테이너 안에 들어가기' },
      { code: 'docker exec -it app sh          # bash가 없는 이미지도 많아 sh가 안전\ndocker exec app env | sort       # 환경 변수 확인 (비밀값이 화면에 나오니 주의)\ndocker cp app:/app/logs/app.log .' },
      { p: '컨테이너 안에서 고친 내용은 컨테이너를 새로 만들면 사라집니다. 설정을 바꾸려면 이미지나 실행 옵션을 고쳐야 합니다.' },
      { h: '새 버전으로 바꾸기' },
      { code: 'docker build -t app-image:latest .\ndocker stop app && docker rm app\ndocker run -d --name app ... app-image:latest' },
      { p: '멈추고 새로 띄우는 사이 몇 초 동안 서비스가 끊깁니다. 작은 사이트에서는 보통 괜찮고, 끊김 없이 하려면 새 컨테이너를 다른 포트로 먼저 띄우고 nginx가 가리키는 곳을 바꾼 뒤 옛 컨테이너를 내립니다.' },
      { h: '디스크 정리' },
      { code: 'docker system df                 # 무엇이 얼마나 차지하는지\ndocker image prune -f            # 이름 없는(<none>) 이미지\ndocker image prune -a --filter "until=168h"   # 일주일 넘게 안 쓴 이미지\ndocker builder prune -f          # 빌드 캐시' },
      { p: '배포할 때마다 새 이미지를 만들면 이전 이미지가 <none>으로 남습니다. 몇 달이면 수십 GB가 됩니다. docker system prune -a --volumes는 쓰지 않는 볼륨까지 지우므로, 데이터가 볼륨에 있다면 절대 그냥 실행하지 않습니다.' },
      { h: '문제가 생겼을 때 순서' },
      { list: ['docker ps -a로 상태와 종료 코드 확인', 'docker logs --tail 100으로 마지막 오류', 'docker inspect로 환경 변수, 마운트 경로가 맞는지', 'df -h와 docker system df로 디스크', '종료 코드 137은 메모리 부족으로 강제 종료(OOM)된 경우가 많다'] },
    ],
  },
  {
    slug: 'git-undo-guide',
    title: 'Git 되돌리기 총정리: restore, reset, revert, 지운 커밋 살리기',
    desc: '아직 커밋 안 한 변경, 방금 한 커밋, 이미 푸시한 커밋을 상황별로 되돌리는 방법과 reflog로 잃어버린 커밋을 찾는 법입니다.',
    date: '2026-12-13',
    body: [
      { p: 'Git의 되돌리기 명령은 비슷해 보여서 헷갈립니다. 기준은 하나입니다. "아직 나만 가진 변경인가, 이미 다른 사람과 공유(push)한 변경인가." 공유한 것은 기록을 지우지 말고 되돌리는 커밋을 새로 만듭니다.' },
      { h: '1. 커밋 전, 파일 수정을 취소' },
      { code: 'git restore app.js              # 작업 폴더의 수정 버리기\ngit restore --staged app.js     # add만 취소 (수정은 남김)\ngit restore .                   # 전부 버리기 (되돌릴 수 없음)' },
      { p: 'git restore로 버린 수정은 Git에 기록된 적이 없어 다시 찾을 수 없습니다. 아깝다면 git stash로 잠시 치워 두는 편이 안전합니다.' },
      { code: 'git stash push -m "실험"\ngit stash list\ngit stash pop' },
      { h: '2. 방금 한 커밋 고치기 (푸시 전)' },
      { code: 'git commit --amend -m "고친 메시지"     # 메시지 바꾸기\ngit add 빠진파일 && git commit --amend --no-edit   # 파일 추가' },
      { h: '3. 최근 커밋 취소 (푸시 전): reset' },
      { list: ['git reset --soft HEAD~1: 커밋만 취소, 변경은 add된 상태로 남음', 'git reset HEAD~1 (기본 --mixed): 커밋과 add 취소, 변경은 파일에 남음', 'git reset --hard HEAD~1: 커밋과 변경 모두 버림'] },
      { p: '--hard는 작업 중이던 커밋 안 한 수정까지 지웁니다. 쓰기 전에 git status로 남은 수정이 없는지 확인합니다.' },
      { h: '4. 이미 푸시한 커밋 되돌리기: revert' },
      { code: 'git revert a1b2c3d             # 그 커밋을 거꾸로 적용한 새 커밋\ngit revert -m 1 <병합커밋>       # 병합 커밋 되돌리기\ngit push' },
      { p: 'revert는 기록을 지우지 않고 "이 변경을 취소함"이라는 커밋을 덧붙입니다. 다른 사람이 이미 받아 간 기록과 충돌하지 않습니다. 공유된 브랜치에서 reset 후 git push --force를 하면 다른 사람의 기록이 꼬이므로 피합니다. 꼭 강제로 올려야 하면 --force-with-lease를 써서, 그사이 다른 사람이 올린 것이 있으면 실패하게 합니다.' },
      { h: '5. 지운 커밋 살리기: reflog' },
      { code: 'git reflog\n# a1b2c3d HEAD@{0}: reset: moving to HEAD~3\n# 9f8e7d6 HEAD@{1}: commit: 로그인 기능\ngit branch rescue 9f8e7d6       # 그 시점을 새 브랜치로 살리기' },
      { p: 'reflog는 HEAD가 움직인 기록입니다. reset --hard로 날린 커밋도 보통 90일 동안은 여기에 남아 있어서 되살릴 수 있습니다. 단, 커밋한 적 없는 수정은 reflog에도 없습니다. 자주 커밋하는 습관이 가장 좋은 보험입니다.' },
      { h: '6. 특정 파일만 예전 버전으로' },
      { code: 'git log --oneline -- config.yml\ngit restore --source a1b2c3d config.yml' },
      { h: '7. 비밀값을 커밋했을 때' },
      { p: '비밀번호나 API 키를 커밋해 푸시했다면, 기록에서 지우는 것보다 그 키를 바로 폐기하고 새로 발급하는 것이 먼저입니다. 공개 저장소는 푸시 몇 분 안에 자동 수집기가 긁어 갑니다. 기록에서 지우는 작업(git filter-repo)은 그다음이고, 다른 사람이 이미 받은 사본에는 남아 있다는 점을 기억해야 합니다. 비밀값은 처음부터 .gitignore에 넣은 환경 파일이나 CI의 비밀값 저장소에 둡니다.' },
      { h: '상황별 요약' },
      { list: ['저장 안 한 수정 버리기: git restore', '잠깐 치워 두기: git stash', '방금 커밋 고치기: git commit --amend', '푸시 전 커밋 취소: git reset', '푸시 후 취소: git revert', '날린 커밋 찾기: git reflog'] },
    ],
  },
  {
    slug: 'linux-user-group-sudo',
    title: '리눅스 사용자·그룹 관리와 sudo 권한 안전하게 주기',
    desc: 'useradd와 adduser 차이, 그룹에 추가해도 권한이 안 바뀔 때, visudo로 필요한 명령만 허용하는 방법을 정리했습니다.',
    date: '2026-12-13',
    tool: 'chmod',
    body: [
      { p: '서버를 혼자 쓰더라도 서비스마다 전용 사용자를 두면, 한 서비스가 뚫려도 피해가 그 사용자의 권한 안에 머뭅니다. 사람 계정에는 필요한 만큼만 sudo를 줍니다.' },
      { h: '사용자 만들기' },
      { code: 'sudo adduser deploy                 # Debian/Ubuntu: 대화식, 홈 폴더와 비밀번호까지\nsudo useradd -m -s /bin/bash deploy # 모든 배포판: 옵션으로 지정\nsudo passwd deploy\n\n# 로그인하지 않는 서비스 전용 사용자\nsudo useradd --system --no-create-home --shell /usr/sbin/nologin appsvc' },
      { p: 'useradd는 옵션을 주지 않으면 홈 폴더(-m)도 만들지 않고 셸도 /bin/sh가 되는 경우가 있습니다. Ubuntu에서는 adduser가 편하고, 스크립트에는 동작이 일정한 useradd를 씁니다.' },
      { h: '그룹' },
      { code: 'id deploy                         # 사용자가 속한 그룹\nsudo usermod -aG docker deploy    # docker 그룹에 추가\nsudo groupadd webdev\nsudo gpasswd -d deploy webdev     # 그룹에서 빼기' },
      { p: 'usermod -G에 a(append)를 빼먹으면 기존 보조 그룹이 전부 지워지고 지정한 그룹만 남습니다. sudo 그룹에서 빠져 관리자 권한을 잃는 사고가 흔하니 항상 -aG로 씁니다.' },
      { h: '그룹에 넣었는데 권한이 그대로일 때' },
      { p: '그룹은 로그인할 때 정해집니다. 이미 열린 터미널에는 반영되지 않으므로 로그아웃 후 다시 접속하거나, newgrp docker로 새 셸을 엽니다. 서비스라면 재시작해야 합니다.' },
      { h: 'sudo 권한 주기' },
      { code: 'sudo usermod -aG sudo deploy      # Ubuntu (Rocky, RHEL은 wheel)\nsudo -l -U deploy                 # 무엇을 허용받았는지 확인' },
      { p: 'sudo 그룹은 사실상 root와 같습니다. 자동 배포 계정처럼 정해진 일만 하는 계정에는 필요한 명령만 허용합니다. sudoers 파일은 반드시 visudo로 고칩니다. 문법이 틀리면 저장을 막아 주기 때문에, 잘못 고쳐 sudo 자체를 못 쓰게 되는 일을 피할 수 있습니다.' },
      { code: 'sudo visudo -f /etc/sudoers.d/deploy\n\n# 내용: nginx 검사와 reload, 설정 파일 복사만 비밀번호 없이\ndeploy ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/bin/systemctl reload nginx, /usr/bin/cp /home/deploy/site.conf /etc/nginx/sites-available/default' },
      { list: ['명령은 전체 경로로 적는다. 경로 없이 적으면 PATH를 조작해 다른 프로그램을 실행할 수 있다', 'vim, less, find처럼 안에서 셸을 띄울 수 있는 프로그램을 sudo로 허용하면 root 셸을 주는 것과 같다', '인자에 와일드카드(*)를 쓰면 예상하지 못한 인자를 넣을 수 있어 조심한다', '/etc/sudoers.d/ 아래 파일은 권한 440이어야 한다'] },
      { h: '계정 잠그기와 지우기' },
      { code: 'sudo usermod -L olduser            # 비밀번호 로그인 잠금\nsudo usermod -s /usr/sbin/nologin olduser\nsudo userdel -r olduser           # 홈 폴더까지 삭제\nsudo find / -xdev -nouser          # 지운 사용자가 남긴 파일' },
      { p: 'usermod -L은 비밀번호만 잠급니다. SSH 키로는 여전히 들어올 수 있으므로 ~/.ssh/authorized_keys도 비우거나 셸을 nologin으로 바꿉니다.' },
      { h: '점검' },
      { list: ['getent group sudo: 관리자 권한을 가진 사람 목록', "awk -F: '$3 == 0' /etc/passwd: UID 0(root와 같은 권한) 계정이 root 하나뿐인지", 'sudo journalctl _COMM=sudo: 누가 언제 sudo를 썼는지', 'lastlog: 오래 접속하지 않은 계정'] },
    ],
  },
  {
    slug: 'diff-patch-config',
    title: 'diff와 patch 사용법: 설정 파일을 바꾸기 전후로 비교하고 되돌리기',
    desc: 'diff -u 읽는 법, 공백 무시 옵션, 종료 코드, patch로 적용·되돌리기, .rpmnew·.dpkg-dist 파일 정리까지 서버 설정 작업에 필요한 만큼 정리했습니다.',
    date: '2026-12-19',
    tool: 'diff',
    body: [
      { p: '설정 파일을 고칠 때 가장 흔한 사고는 "무엇을 바꿨는지 모르는 상태"입니다. 바꾸기 전에 백업을 남기고, 바꾼 뒤 diff로 비교하면 의도한 줄만 바뀌었는지 확인할 수 있고, 문제가 생겼을 때 어디를 되돌릴지도 바로 보입니다.' },
      { h: '바꾸기 전에 백업, 바꾼 뒤에 비교' },
      { code: 'sudo cp -a /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak.$(date +%F)\nsudo vi /etc/nginx/nginx.conf\ndiff -u /etc/nginx/nginx.conf.bak.$(date +%F) /etc/nginx/nginx.conf' },
      { p: 'cp -a는 권한과 소유자, 수정 시각을 그대로 복사합니다. 백업 파일 이름에 날짜를 붙여 두면 여러 번 고쳐도 덮어쓰지 않습니다. 단, nginx처럼 폴더 안의 *.conf를 모두 읽는 프로그램은 백업 파일 이름이 .conf로 끝나면 같이 읽어 버리므로 .bak을 뒤에 붙입니다.' },
      { h: 'diff -u 결과 읽는 법' },
      { code: '--- nginx.conf.bak.2026-12-19\n+++ nginx.conf\n@@ -3,7 +3,7 @@\n server {\n-    listen 80;\n+    listen 443 ssl;\n     server_name example.com;' },
      { list: ['--- 는 원본(A), +++ 는 바뀐 파일(B)입니다.', '@@ -3,7 +3,7 @@ 는 A의 3번째 줄부터 7줄, B의 3번째 줄부터 7줄을 보여준다는 뜻입니다. 이 묶음을 hunk라고 부릅니다.', '- 로 시작하는 줄은 A에만 있고(지운 줄), + 로 시작하는 줄은 B에만 있습니다(더한 줄). 공백으로 시작하는 줄은 위치를 알려주는 문맥입니다.', '한 줄을 고치면 지운 줄과 더한 줄이 한 쌍으로 나옵니다.'] },
      { p: '옵션 없이 diff를 쓰면 3c3 같은 옛 형식이 나옵니다. 사람이 읽기도, 도구에 넘기기도 -u 형식이 편해서 거의 항상 -u를 붙입니다. git diff도 이 형식입니다.' },
      { h: '자주 쓰는 옵션' },
      { code: 'diff -u a b          # unified 형식 (기본으로 쓰기)\ndiff -w a b          # 공백 차이를 모두 무시\ndiff -b a b          # 공백 개수 차이만 무시\ndiff -B a b          # 빈 줄 추가·삭제 무시\ndiff -i a b          # 대소문자 무시\ndiff -q a b          # 다른지 여부만\ndiff -ruN dir1 dir2  # 폴더 전체, 한쪽에만 있는 파일도 포함\ndiff -y -W 160 a b   # 좌우로 나란히' },
      { p: '들여쓰기를 탭에서 공백으로 바꾼 파일은 -w 없이 비교하면 모든 줄이 바뀐 것으로 나옵니다. 내용이 실제로 바뀐 줄만 보고 싶을 때 -w가 유용합니다. 다만 YAML처럼 들여쓰기가 의미를 갖는 파일은 공백 차이도 중요하니 -w로 숨기면 안 됩니다.' },
      { h: '종료 코드로 스크립트에서 쓰기' },
      { p: 'diff는 같으면 0, 다르면 1, 파일이 없는 등 문제가 생기면 2를 돌려줍니다. 1이 "실패"가 아니라 "다름"이라는 점이 중요합니다. set -e를 건 스크립트에서 diff를 그냥 부르면 파일이 다를 때 스크립트가 멈춥니다.' },
      { code: 'if diff -q /etc/app/config.yml /srv/deploy/config.yml >/dev/null; then\n    echo "변경 없음, 재시작 생략"\nelse\n    sudo cp /srv/deploy/config.yml /etc/app/config.yml\n    sudo systemctl restart app\nfi' },
      { p: '이렇게 하면 설정이 바뀌었을 때만 서비스를 재시작해서 불필요한 순단을 줄일 수 있습니다. 1과 2를 구분해야 하면 $?를 직접 확인합니다.' },
      { h: '명령 결과나 원격 파일과 비교하기' },
      { code: 'diff -u <(sort users-old.txt) <(sort users-new.txt)\ndiff -u <(ssh web1 cat /etc/nginx/nginx.conf) <(ssh web2 cat /etc/nginx/nginx.conf)\ndiff -u <(rpm -qa | sort) <(ssh web2 "rpm -qa | sort")' },
      { p: '<( ) 는 bash의 프로세스 치환입니다. 명령의 출력을 임시 파일처럼 넘겨줘서, 두 서버의 설정이나 설치된 패키지 목록이 왜 다른지 바로 볼 수 있습니다. 같아야 하는 서버 두 대가 다르게 동작할 때 먼저 해 볼 만한 점검입니다.' },
      { h: 'patch로 적용하고 되돌리기' },
      { code: 'diff -u nginx.conf.orig nginx.conf > tls.patch      # 바뀐 내용을 파일로\npatch --dry-run nginx.conf.orig < tls.patch          # 실제로 바꾸지 않고 시험\npatch -b nginx.conf.orig < tls.patch                 # 적용 (원본은 .orig로 백업)\npatch -R nginx.conf.orig < tls.patch                 # 되돌리기' },
      { p: '패치 파일은 바뀐 줄과 주변 문맥만 담기 때문에, 같은 수정을 여러 서버에 적용하거나 리뷰를 받을 때 편합니다. 대상 파일이 조금 달라도 문맥이 맞으면 줄 번호가 어긋난 채로 적용되고(offset), 맞지 않으면 .rej 파일에 실패한 hunk를 남깁니다. .rej가 생기면 그 부분은 손으로 고쳐야 합니다.' },
      { p: 'git에서 만든 패치는 경로 앞에 a/, b/가 붙어 있어서 저장소 맨 위에서 patch -p1 로 적용합니다. -p 숫자는 경로 앞부분을 몇 단계 잘라낼지입니다.' },
      { h: '패키지 업데이트가 남기는 .rpmnew, .dpkg-dist' },
      { p: '직접 고친 설정 파일이 있는 패키지를 업데이트하면, 패키지 관리자는 내 수정을 지키려고 새 설정을 다른 이름으로 남깁니다. RHEL 계열은 보통 새 파일을 .rpmnew로 두고(설정을 덮어쓰는 패키지면 내 파일을 .rpmsave로 옮김), Debian 계열은 물어본 뒤 내 것을 유지하면 새 파일을 .dpkg-dist로, 새 것을 설치하면 옛 파일을 .dpkg-old로 남깁니다.' },
      { code: 'sudo find /etc -name "*.rpmnew" -o -name "*.rpmsave" -o -name "*.dpkg-dist" -o -name "*.dpkg-old"\ndiff -u /etc/ssh/sshd_config /etc/ssh/sshd_config.rpmnew' },
      { p: '이 파일들을 무시하면 새 버전에서 추가된 기본값이나 보안 설정을 놓치게 됩니다. 업데이트 뒤에 찾아서 diff로 비교하고, 필요한 줄만 내 설정에 옮긴 다음 남은 파일은 정리합니다.' },
      { h: '비교한 뒤에는 꼭 문법 검사' },
      { code: 'sudo nginx -t\nsudo sshd -t\nsudo visudo -c\nsudo systemd-analyze verify /etc/systemd/system/app.service' },
      { p: 'diff는 "무엇이 바뀌었는지"만 알려줄 뿐 설정이 맞는지는 알려주지 않습니다. 비교로 의도한 변경인지 확인하고, 문법 검사로 적용해도 되는지 확인한 다음 reload합니다. 특히 sshd 설정은 잘못 적용하면 원격 접속이 끊기니, 기존 세션을 닫지 않은 상태에서 새 세션으로 접속을 확인합니다.' },
      { h: '정리' },
      { list: ['고치기 전에 cp -a로 날짜 붙은 백업을 남깁니다.', '비교는 diff -u, 들여쓰기만 바뀐 파일은 -w를 더합니다.', '종료 코드 1은 "다름"입니다. 스크립트에서 변경 감지에 씁니다.', '같은 수정을 여러 곳에 적용하려면 패치 파일로 만들고 --dry-run으로 먼저 시험합니다.', '패키지 업데이트 뒤에는 .rpmnew, .dpkg-dist를 찾아 비교합니다.'] },
    ],
  },
  {
    slug: 'linux-firewall-basics',
    title: '리눅스 방화벽 기초: firewalld와 ufw로 포트 열고 닫기, 특정 IP만 허용하기',
    desc: 'RHEL 계열 firewalld와 Ubuntu ufw로 포트를 여닫는 방법, 영구 설정과 임시 설정의 차이, 특정 대역만 허용하는 규칙, Docker가 방화벽을 우회하는 문제까지 정리했습니다.',
    date: '2026-12-19',
    tool: 'ports',
    body: [
      { p: '서버에 서비스를 올렸는데 밖에서 접속이 안 되면 대부분 방화벽 문제이고, 반대로 열 필요 없는 포트가 열려 있으면 사고로 이어집니다. RHEL·Rocky·CentOS는 firewalld, Ubuntu는 ufw를 주로 씁니다. 둘 다 내부적으로는 nftables(또는 iptables) 규칙을 만들어 주는 도구입니다.' },
      { h: '시작 전에: 원격 접속이 끊기지 않게' },
      { p: '방화벽 작업은 SSH로 하는 경우가 많아서, 규칙을 잘못 넣으면 지금 접속까지 끊길 수 있습니다. 작업 중인 세션은 닫지 말고, 바꾼 뒤 새 터미널로 접속이 되는지 먼저 확인합니다. 클라우드 서버라면 웹 콘솔 접속 방법도 미리 알아 둡니다.' },
      { h: 'firewalld: 지금 상태 보기' },
      { code: 'sudo firewall-cmd --state\nsudo firewall-cmd --get-active-zones\nsudo firewall-cmd --list-all' },
      { p: 'firewalld는 네트워크 카드를 zone에 묶고, zone마다 허용할 서비스와 포트를 정합니다. 보통 기본 zone은 public이고, --list-all에서 services와 ports 줄이 지금 열린 것입니다.' },
      { h: 'firewalld: 포트 열고 닫기' },
      { code: 'sudo firewall-cmd --permanent --add-service=http\nsudo firewall-cmd --permanent --add-port=8080/tcp\nsudo firewall-cmd --reload\n\nsudo firewall-cmd --permanent --remove-port=8080/tcp\nsudo firewall-cmd --reload' },
      { p: '--permanent 없이 쓰면 지금 실행 중인 규칙만 바뀌고 reload나 재부팅 때 사라집니다. 반대로 --permanent만 쓰면 파일에만 저장되고 지금은 적용되지 않아서 --reload가 필요합니다. 임시로 먼저 시험한 뒤 문제가 없으면 sudo firewall-cmd --runtime-to-permanent 로 지금 상태를 그대로 저장하는 방법도 있습니다.' },
      { h: 'firewalld: 특정 대역만 허용' },
      { code: "sudo firewall-cmd --permanent --add-rich-rule='rule family=\"ipv4\" source address=\"192.168.10.0/24\" port port=\"3306\" protocol=\"tcp\" accept'\nsudo firewall-cmd --reload" },
      { p: 'DB나 관리 화면처럼 아무나 접속하면 안 되는 포트는 --add-port로 전체에 열지 말고, 접속할 대역만 허용합니다. 여기서 3306을 public zone에 따로 열지 않았다면 다른 주소에서는 막힌 그대로입니다.' },
      { h: 'ufw: 켜기 전에 SSH부터' },
      { code: 'sudo ufw default deny incoming\nsudo ufw default allow outgoing\nsudo ufw allow OpenSSH\nsudo ufw enable\nsudo ufw status verbose' },
      { p: 'ufw는 처음에 꺼져 있습니다. SSH 허용 없이 enable하면 들어오는 연결을 모두 막아서 접속이 끊길 수 있으니, 반드시 allow OpenSSH(또는 allow 22/tcp)를 먼저 넣습니다. SSH 포트를 바꿨다면 그 번호를 허용해야 합니다.' },
      { h: 'ufw: 규칙 넣고 지우기' },
      { code: 'sudo ufw allow 443/tcp\nsudo ufw allow from 192.168.10.0/24 to any port 3306 proto tcp\nsudo ufw limit 22/tcp\nsudo ufw status numbered\nsudo ufw delete 3' },
      { p: 'limit는 같은 주소에서 30초 안에 연결을 6번 이상 시도하면 막는 규칙이라 SSH 무차별 대입을 늦추는 데 쓸 만합니다. 지울 때는 status numbered로 번호를 확인한 뒤 delete 번호를 씁니다. 번호는 하나 지울 때마다 다시 매겨지므로 여러 개를 지울 때는 매번 확인합니다.' },
      { h: 'Docker는 방화벽을 우회한다' },
      { p: 'docker run -p 6379:6379 처럼 포트를 게시하면 Docker가 자체 규칙을 앞쪽에 넣어서, ufw에서 막았어도 밖에서 접속이 됩니다. 방화벽만 믿고 Redis나 DB 컨테이너를 띄웠다가 노출되는 사고가 흔합니다.' },
      { code: 'docker run -d -p 127.0.0.1:6379:6379 redis' },
      { p: '외부에서 쓸 일이 없는 컨테이너는 이렇게 127.0.0.1에만 게시하고, 같은 서버의 nginx가 필요한 것만 넘기게 합니다. 꼭 외부 접근을 제한해야 하면 Docker 문서의 DOCKER-USER 체인에 규칙을 넣습니다.' },
      { h: '열렸는지는 밖에서 확인' },
      { code: 'sudo ss -tulnp            # 서버 안: 어떤 프로그램이 어느 주소로 듣는지\nnc -zv 서버주소 443        # 다른 컴퓨터에서: 실제로 닿는지' },
      { p: 'ss에서 127.0.0.1로만 듣고 있다면 방화벽을 열어도 밖에서는 닿지 않습니다. 0.0.0.0으로 듣는데도 안 되면 서버 방화벽, 그다음 클라우드 보안 그룹이나 공유기 포트 포워딩 순서로 확인합니다. 포트 번호가 무슨 서비스인지, 열어도 되는 포트인지는 포트 번호 조회 도구에서 찾아볼 수 있습니다.' },
      { h: '정리' },
      { list: ['작업 세션은 닫지 말고 새 세션으로 접속을 확인합니다.', 'firewalld는 --permanent 뒤에 --reload, 임시 규칙은 재시작 때 사라집니다.', 'ufw는 enable 전에 SSH를 먼저 허용합니다.', 'DB·관리 포트는 전체에 열지 말고 필요한 대역만 허용합니다.', 'Docker로 게시한 포트는 방화벽을 우회하므로 127.0.0.1에 묶습니다.'] },
    ],
  },
  {
    slug: 'nginx-502-503-504',
    title: '502·503·504 오류 원인 찾는 순서: nginx 에러 로그부터 앱 로그, 메모리까지',
    desc: 'nginx 뒤의 웹 서비스가 502 Bad Gateway, 503, 504 Gateway Timeout을 낼 때 에러 로그 문구로 원인을 가르고, 앱 상태·포트·메모리·느린 요청을 차례로 확인하는 방법입니다.',
    date: '2026-12-19',
    tool: 'http',
    body: [
      { p: '5xx 오류는 "서버 쪽 문제"라는 것만 알려줄 뿐 어디가 문제인지는 알려주지 않습니다. nginx 같은 프록시를 앞에 둔 구조에서는 오류를 낸 곳이 nginx인지 뒤의 앱인지부터 가르는 것이 출발점입니다. 아래 순서대로 보면 대부분 10분 안에 원인이 좁혀집니다.' },
      { h: '세 코드의 차이' },
      { list: ['502 Bad Gateway: nginx가 앱에 연결하지 못했거나, 연결했는데 응답이 깨졌습니다. 앱이 꺼졌거나 포트가 틀렸을 때가 가장 흔합니다.', '503 Service Unavailable: 지금은 처리할 수 없다는 뜻입니다. nginx의 limit_req·limit_conn은 기본으로 503을 내고, 점검 중이거나 앱이 스스로 503을 돌려주는 경우도 있습니다.', '504 Gateway Timeout: 앱에 연결은 됐지만 정해진 시간 안에 응답이 오지 않았습니다. nginx proxy_read_timeout 기본값은 60초입니다.'] },
      { h: '1. nginx 에러 로그 문구로 가르기' },
      { code: 'sudo tail -n 50 /var/log/nginx/error.log' },
      { list: ['connect() failed (111: Connection refused) while connecting to upstream: 그 주소·포트에서 듣는 프로그램이 없습니다. 앱이 꺼졌거나 proxy_pass 포트가 틀렸습니다.', 'upstream prematurely closed connection: 앱이 응답 도중 연결을 끊었습니다. 앱이 죽었거나 재시작 중일 수 있습니다.', 'upstream timed out (110: Connection timed out) while reading response header from upstream: 504의 전형입니다. 앱이 60초 넘게 답하지 않았습니다.', 'no live upstreams while connecting to upstream: upstream 묶음의 서버가 모두 실패로 표시되었습니다.', '(13: Permission denied) while connecting to upstream: RHEL 계열에서 SELinux가 nginx의 네트워크 연결을 막는 경우가 많습니다. sudo setsebool -P httpd_can_network_connect 1 로 허용합니다. 유닉스 소켓이면 소켓 파일 권한도 봅니다.'] },
      { p: '에러 로그에 아무것도 없는데 503이라면 nginx의 요청 제한이나 앱이 직접 돌려준 503일 가능성이 큽니다. limit_req에 걸리면 에러 로그에 limiting requests 라는 줄이 남습니다.' },
      { h: '2. 앱이 살아 있고 그 포트로 듣는지' },
      { code: "systemctl status app --no-pager\ndocker ps --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}'\nsudo ss -tlnp 'sport = :8080'" },
      { p: 'ss 결과가 비어 있으면 앱이 그 포트로 듣고 있지 않은 것입니다. 컨테이너가 Restarting을 반복한다면 시작하자마자 죽고 있다는 뜻이니 로그를 봅니다.' },
      { h: '3. nginx를 거치지 않고 직접 요청' },
      { code: 'curl -sv http://127.0.0.1:8080/actuator/health' },
      { p: '서버 안에서 앱 포트로 바로 요청해 봅니다. 여기서도 실패하면 문제는 앱이고, 여기서는 되는데 사이트에서는 502라면 nginx 설정(proxy_pass 주소, upstream 이름, SELinux)을 봅니다.' },
      { h: '4. 앱 로그' },
      { code: 'sudo journalctl -u app -n 100 --no-pager\ndocker logs --tail 100 app' },
      { p: '시작 실패라면 DB 접속 오류나 포트 충돌(Address already in use)이, 요청 중 실패라면 예외 스택이 남습니다. 앱이 다시 뜨는 데 수십 초가 걸리는 구조라면 배포 직후의 502는 시작 시간 때문일 수 있습니다.' },
      { h: '5. 메모리 부족으로 죽지 않았는지' },
      { code: "sudo dmesg -T | grep -i -E 'out of memory|killed process'\nfree -h" },
      { p: '로그에 아무 말 없이 앱 프로세스가 사라졌다면 커널의 OOM killer가 정리했을 수 있습니다. 작은 서버에서 JVM 힙을 너무 크게 잡았거나 빌드와 서비스가 메모리를 나눠 쓸 때 자주 생깁니다. -Xmx를 줄이거나 swap을 두는 것이 우선입니다.' },
      { h: '6. 504라면 느린 요청 찾기' },
      { p: '타임아웃을 늘리는 것은 마지막 수단입니다. 먼저 어떤 요청이 느린지 찾습니다. nginx 로그 형식에 $request_time과 $upstream_response_time을 넣어 두면 오래 걸린 요청을 바로 골라낼 수 있습니다. 원인은 대개 인덱스 없는 쿼리, 외부 API 대기, 큰 파일 처리입니다. 오래 걸릴 수밖에 없는 작업은 요청을 받으면 202를 돌려주고 뒤에서 처리하는 방식으로 바꿉니다.' },
      { code: 'proxy_connect_timeout 5s;\nproxy_read_timeout 60s;\nproxy_send_timeout 60s;' },
      { h: '7. 언제부터 늘었는지 숫자로 보기' },
      { code: "awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn\nawk '$9 == 502 {print substr($4, 2, 17)}' /var/log/nginx/access.log | uniq -c | tail" },
      { p: '기본(combined) 로그 형식에서 9번째 칸이 상태 코드입니다. 두 번째 명령은 502가 분 단위로 몇 번 났는지 보여 줘서, 배포 시각이나 트래픽이 몰린 시각과 겹치는지 비교할 수 있습니다. 로그 형식을 바꿨다면 칸 번호도 달라집니다.' },
      { h: '정리' },
      { list: ['에러 로그 문구로 502(연결 실패)와 504(시간 초과)를 먼저 가릅니다.', '앱 상태, 듣는 포트, 직접 curl로 nginx와 앱 중 어디 문제인지 나눕니다.', '말없이 죽었다면 dmesg로 OOM을 확인합니다.', '504는 타임아웃을 늘리기 전에 느린 요청부터 찾습니다.'] },
    ],
  },
  {
    slug: 'docker-compose-basics',
    title: 'Docker Compose 입문: 앱과 DB를 파일 하나로 올리기, 업데이트와 백업까지',
    desc: 'docker run 명령을 compose.yaml로 옮기는 이유, 앱·MySQL 두 서비스 예시, depends_on과 헬스 체크, .env로 비밀 값 빼기, 이미지 업데이트와 볼륨 백업, down -v 주의점을 정리했습니다.',
    date: '2026-12-19',
    tool: 'compose',
    body: [
      { p: 'docker run 명령이 길어지면 다시 띄울 때마다 옵션 하나를 빠뜨리기 쉽습니다. Docker Compose는 컨테이너 설정을 compose.yaml 파일에 적어 두고 docker compose up 한 번으로 올리는 도구입니다. 설정이 파일로 남으니 git으로 바뀐 내용을 추적할 수 있고, 앱과 DB처럼 함께 움직이는 컨테이너를 한 번에 다룰 수 있습니다.' },
      { h: 'docker compose 와 docker-compose' },
      { p: '예전에는 파이썬으로 만든 docker-compose 명령을 따로 설치했지만, 지금은 Docker에 플러그인으로 들어 있는 docker compose(가운데 띄어쓰기)를 씁니다. docker compose version 으로 설치 여부를 확인합니다. 파일 이름도 docker-compose.yml보다 compose.yaml을 기본으로 찾고, 맨 위의 version: 줄은 더 이상 필요 없습니다.' },
      { h: '앱과 DB 예시' },
      { code: 'services:\n  db:\n    image: mysql:8.4\n    restart: unless-stopped\n    env_file: .env\n    volumes:\n      - db-data:/var/lib/mysql\n    healthcheck:\n      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]\n      interval: 10s\n      retries: 5\n\n  app:\n    image: myorg/app:1.4.0\n    restart: unless-stopped\n    env_file: .env\n    environment:\n      DB_HOST: db\n    ports:\n      - "127.0.0.1:8080:8080"\n    depends_on:\n      db:\n        condition: service_healthy\n\nvolumes:\n  db-data:' },
      { list: ['같은 파일의 서비스끼리는 서비스 이름(db)으로 접속합니다. Compose가 프로젝트용 네트워크를 만들어 주기 때문입니다.', 'DB에는 ports를 적지 않았습니다. 앱만 접속하면 되므로 밖으로 열 필요가 없습니다.', '앱 포트는 127.0.0.1에만 열고 앞의 nginx가 넘겨 주게 했습니다. 0.0.0.0으로 열면 방화벽을 우회해 밖에서 바로 닿을 수 있습니다.', 'depends_on에 condition: service_healthy를 주면 DB의 헬스 체크가 통과한 뒤에 앱을 시작합니다. 조건 없이 쓰면 DB 컨테이너가 "시작"만 하면 앱을 띄워서, DB가 아직 준비되지 않아 앱이 접속에 실패할 수 있습니다.'] },
      { h: '비밀 값은 .env 로' },
      { code: '# .env (git에 올리지 않음)\nMYSQL_ROOT_PASSWORD=change-me\nMYSQL_DATABASE=app\nDB_PASSWORD=change-me' },
      { p: 'compose.yaml은 git에 올리고, 비밀번호가 든 .env는 .gitignore에 넣습니다. 파일 권한은 chmod 600 .env 로 소유자만 읽게 합니다. 같은 폴더의 .env는 compose.yaml 안의 ${변수} 치환에도 쓰입니다.' },
      { h: '자주 쓰는 명령' },
      { code: 'docker compose config          # 파일 문법 확인, 최종 설정 보기\ndocker compose up -d           # 만들고 시작 (바뀐 서비스만 다시 만듦)\ndocker compose ps              # 상태\ndocker compose logs -f app     # 로그 따라 보기\ndocker compose exec db mysql -u root -p\ndocker compose restart app\ndocker compose down            # 멈추고 컨테이너·네트워크 삭제 (볼륨은 남음)' },
      { p: 'compose.yaml을 고친 뒤에는 restart가 아니라 up -d를 다시 실행합니다. restart는 컨테이너를 그대로 다시 켤 뿐이라 바뀐 설정이 반영되지 않습니다.' },
      { h: '이미지 업데이트' },
      { code: 'docker compose pull\ndocker compose up -d\ndocker image prune -f' },
      { p: 'pull로 새 이미지를 받고 up -d를 하면 이미지가 바뀐 서비스만 다시 만듭니다. latest 태그는 언제 무엇이 바뀌었는지 알기 어려우니 1.4.0처럼 버전을 적고, 올릴 때 숫자를 바꾸는 편이 되돌리기 쉽습니다.' },
      { h: '볼륨 백업과 down -v 주의' },
      { p: 'docker compose down -v 는 이름 있는 볼륨까지 지웁니다. 위 예시라면 DB 데이터가 통째로 사라지니, 정리할 때 습관처럼 -v를 붙이지 않습니다. DB는 볼륨 파일을 복사하기보다 덤프로 백업하는 것이 안전합니다.' },
      { code: 'docker compose exec -T db sh -c \'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction app\' > backup-$(date +%F).sql' },
      { p: '-T는 터미널을 붙이지 않는 옵션으로, 출력을 파일로 받을 때 필요합니다. 복원은 반대로 파일을 표준 입력으로 넣습니다. 주기적인 백업은 cron에 걸고, 복원이 실제로 되는지 가끔 시험해 봅니다.' },
      { h: '정리' },
      { list: ['긴 docker run 명령은 compose.yaml로 옮겨 git에 남깁니다. docker run → compose 변환 도구로 초안을 만들 수 있습니다.', 'DB는 밖으로 열지 않고, 앱은 127.0.0.1에 묶은 뒤 nginx로 넘깁니다.', 'depends_on에 헬스 체크 조건을 줍니다.', '설정을 바꾸면 restart가 아니라 up -d를 다시 실행합니다.', 'down -v는 데이터 볼륨을 지우니 조심합니다.'] },
    ],
  },
  {
    slug: 'yaml-pitfalls',
    title: 'YAML 문법 함정 정리: 들여쓰기, yes·no, 0755, 여러 줄 문자열, 앵커',
    desc: 'compose.yaml, 쿠버네티스, GitHub Actions 설정에서 자주 틀리는 YAML 문법을 정리했습니다. 탭과 들여쓰기, 따옴표 없는 yes·no·0755, 콜론 뒤 띄어쓰기, 여러 줄 문자열(| 와 >), 앵커와 병합까지.',
    date: '2026-12-23',
    tool: 'yaml',
    body: [
      { p: 'YAML은 사람이 읽기 쉬운 대신, 띄어쓰기 하나와 따옴표 유무로 뜻이 바뀝니다. 서버 설정에서 만나는 오류 대부분은 아래 몇 가지로 정리됩니다. 고친 파일은 YAML ↔ JSON 변환 도구에 붙여 넣으면 실제로 어떤 값으로 읽히는지 바로 확인할 수 있습니다.' },
      { h: '1. 들여쓰기는 스페이스로, 같은 단계는 같은 칸 수로' },
      { p: 'YAML은 들여쓰기로 구조를 나타내고, 탭은 허용하지 않습니다. 편집기에서 탭을 스페이스로 바꾸는 설정을 켜 둡니다. 같은 부모 아래의 키는 칸 수가 정확히 같아야 하며, 한 칸만 어긋나도 "bad indentation" 오류가 나거나 다른 부모 밑으로 들어가 버립니다.' },
      { code: 'services:\n  web:\n    image: nginx\n   ports:          # 한 칸 모자람 → 오류\n      - "80:80"' },
      { p: '오류 메시지가 가리키는 줄보다 한두 줄 위가 진짜 원인인 경우가 많습니다. 목록(-)은 부모 키보다 들여 써도 되고 같은 칸에 써도 되지만, 한 파일 안에서는 한 가지로 맞추는 편이 읽기 쉽습니다.' },
      { h: '2. 콜론 뒤에는 띄어쓰기' },
      { p: 'key: value 처럼 콜론 뒤에 공백이 있어야 키와 값으로 나뉩니다. key:value 로 붙여 쓰면 "key:value"라는 문자열 하나가 됩니다. 반대로 값 안에 ": " 가 들어가면(예: 설명 문장) 키로 오해받으니 따옴표로 감쌉니다.' },
      { h: '3. 따옴표 없는 yes, no, on, off' },
      { p: 'YAML 1.1 규칙에서는 따옴표 없는 yes·no·on·off·y·n이 참·거짓으로 읽힙니다. 나라 코드 NO(노르웨이)가 false로 바뀌는 사례가 유명합니다. YAML 1.2에서는 true·false만 참·거짓이지만, 아직 1.1 규칙을 쓰는 도구(PyYAML, Go의 yaml.v2 등)가 많습니다. 문자열이라면 따옴표로 감싸는 것이 가장 안전합니다.' },
      { code: 'country: "NO"\nenable_feature: true      # 참·거짓은 true/false로\nanswer: "yes"' },
      { h: '4. 숫자처럼 보이는 문자열: 포트, 권한, 버전' },
      { list: ['포트 22:22 는 YAML 1.1에서 60진수 1342로 읽힐 수 있습니다. compose의 ports는 항상 "22:22" 처럼 따옴표로 씁니다.', '파일 권한 0755 는 8진수 493으로 읽힐 수 있습니다. 문자열로 넘겨야 하는 자리라면 "0755".', '버전 1.10 은 숫자 1.1이 되어 끝의 0이 사라집니다. 이미지 태그나 버전은 "1.10".', '우편번호나 전화번호처럼 0으로 시작하는 값도 따옴표로 감쌉니다.'] },
      { h: '5. 여러 줄 문자열: | 와 >' },
      { code: 'script: |\n  echo start\n  ./run.sh\nmessage: >\n  이 두 줄은\n  한 줄로 이어집니다.' },
      { p: '| 는 줄바꿈을 그대로 살리고, > 는 줄바꿈을 공백으로 바꿔 한 줄로 잇습니다. 셸 스크립트나 인증서처럼 줄이 중요한 값은 | 를 씁니다. 끝에 붙는 줄바꿈을 없애려면 |- , 모두 남기려면 |+ 를 씁니다.' },
      { h: '6. 같은 키를 두 번' },
      { p: '같은 단계에 같은 키가 두 번 나오면 도구에 따라 오류가 나거나, 뒤의 값이 조용히 앞의 값을 덮어씁니다. 긴 compose 파일에서 environment를 두 번 적어 앞의 변수가 사라지는 일이 흔합니다. 변환 도구는 중복 키를 오류로 알려 줍니다.' },
      { h: '7. 앵커와 병합으로 반복 줄이기' },
      { code: 'x-common: &common\n  restart: unless-stopped\n  logging:\n    driver: json-file\n\nservices:\n  api:\n    <<: *common\n    image: myorg/api\n  worker:\n    <<: *common\n    image: myorg/worker' },
      { p: '&이름 으로 블록에 이름을 붙이고 *이름 으로 다시 씁니다. <<: 는 그 블록의 키를 현재 위치에 합칩니다. compose는 x- 로 시작하는 최상위 키를 무시하므로 공통 설정을 두기 좋습니다. 다만 <<: 병합은 YAML 1.1 확장이라 모든 도구가 지원하지는 않습니다.' },
      { h: '8. 여러 문서와 ---' },
      { p: '--- 는 한 파일 안의 문서를 나눕니다. 쿠버네티스에서 Deployment와 Service를 한 파일에 둘 때 씁니다. 문서 사이에 빈 --- 가 있으면 빈 문서(null)가 하나 생겨 도구가 오류를 낼 수 있으니, 맨 위의 --- 하나 외에는 문서 사이에만 둡니다.' },
      { h: '확인하는 습관' },
      { list: ['편집기에서 탭 대신 스페이스, 들여쓰기 2칸으로 맞춥니다.', '문자열인데 숫자·참거짓처럼 보이면 따옴표로 감쌉니다.', 'docker compose config, kubectl apply --dry-run=client -f 파일 처럼 도구가 실제로 읽은 결과를 확인합니다.', '헷갈리면 JSON으로 바꿔 보고 값의 종류(문자열·숫자·참거짓)를 눈으로 봅니다.'] },
    ],
  },
  {
    slug: 'selinux-basics-fix-not-disable',
    title: 'SELinux 기초: 끄지 말고 고치기 (파일 표시, 포트, boolean, 거부 로그 읽기)',
    desc: '웹 서버가 403 을 내거나 서비스가 새 포트에서 안 뜰 때 SELinux 를 끄는 대신 원인을 찾아 고치는 방법입니다. 파일 표시(context), 포트 등록, boolean, audit 로그를 차례로 봅니다.',
    date: '2026-12-24',
    body: [
      { p: 'RHEL·Rocky 계열 서버에서 "권한은 755 로 맞췄는데 403", "포트를 바꿨더니 서비스가 안 뜸" 같은 일이 생기면 대부분 SELinux 입니다. 인터넷 답변 중에는 setenforce 0 이나 SELINUX=disabled 로 끄라는 말이 많지만, 보안 점검에서 바로 지적되는 항목이고 실제로는 한두 줄이면 고칠 수 있습니다.' },
      { h: 'SELinux 는 무엇을 막나' },
      { p: '일반 권한(rwx)은 "누가" 파일을 쓸 수 있는지를 봅니다. SELinux 는 여기에 더해 "어떤 종류의 프로그램이 어떤 종류의 대상에 접근하는지"를 봅니다. 예를 들어 웹 서버(httpd_t)는 웹 콘텐츠로 표시된 파일(httpd_sys_content_t)만 읽을 수 있고, SSH 서버(sshd_t)는 SSH 포트로 표시된 포트(ssh_port_t)에서만 들을 수 있습니다. root 로 실행해도 이 규칙은 그대로 적용됩니다.' },
      { code: 'getenforce                 # Enforcing / Permissive / Disabled\nsestatus                   # 자세한 상태\nls -Z /var/www/html        # 파일의 표시\nps -eZ | grep nginx        # 프로세스의 표시' },
      { h: '1. 파일 표시가 틀린 경우 (가장 흔함)' },
      { p: '웹 문서를 /web 이나 /data/www 처럼 기본 위치가 아닌 곳에 두면 그 폴더에는 default_t 같은 표시가 붙어 있어 웹 서버가 읽지 못합니다. mv 로 옮긴 파일도 원래 위치의 표시를 그대로 가져가서 같은 문제가 납니다. chcon 으로 바꾸면 당장은 되지만 restorecon 이나 전체 라벨 작업 때 되돌아가므로, 규칙을 등록하고 restorecon 으로 적용하는 것이 정석입니다.' },
      { code: 'semanage fcontext -a -t httpd_sys_content_t "/web(/.*)?"\nrestorecon -Rv /web\nls -Zd /web' },
      { p: '"/web(/.*)?" 는 /web 폴더 자신과 그 아래 모든 것을 뜻하는 정규식입니다. 따옴표를 빼면 셸이 괄호를 해석해 오류가 납니다. 업로드 폴더처럼 웹 서버가 써야 하는 곳은 httpd_sys_rw_content_t 를 씁니다.' },
      { h: '2. 포트가 등록되지 않은 경우' },
      { p: '서비스를 기본이 아닌 포트로 띄우면 SELinux 가 bind 를 거부합니다. 로그에는 "Permission denied" 가 남아 방화벽 문제로 착각하기 쉽습니다. 방화벽 문제면 서비스는 떠 있는데 밖에서 접속이 안 되고, SELinux 문제면 서비스 자체가 그 포트에서 뜨지 않는다는 점으로 구분합니다.' },
      { code: 'semanage port -l | grep -E "ssh_port_t|http_port_t"\nsemanage port -a -t ssh_port_t -p tcp 2222\nsemanage port -a -t http_port_t -p tcp 8081\n# 이미 다른 표시로 등록된 포트면 -a 대신 -m' },
      { h: '3. 기능 스위치(boolean)가 꺼진 경우' },
      { p: '정책에는 자주 쓰는 예외를 켜고 끄는 스위치가 있습니다. nginx 가 뒤쪽 Spring Boot 로 프록시할 때 502 가 나는 경우가 대표적인데, 웹 서버가 다른 포트로 나가는 연결이 기본으로 막혀 있기 때문입니다. -P 를 붙여야 재부팅 후에도 유지됩니다.' },
      { code: 'getsebool -a | grep httpd_can_network\nsetsebool -P httpd_can_network_connect on\n# 웹 문서가 NFS 에 있으면\nsetsebool -P httpd_use_nfs on' },
      { h: '원인을 모를 때: 거부 로그 읽기' },
      { p: 'SELinux 가 막으면 audit 로그에 AVC denied 기록이 남습니다. 무엇(scontext)이 무엇(tcontext)에 어떤 동작을 하려다 막혔는지가 나오므로 위 세 가지 중 어디에 해당하는지 판단할 수 있습니다. setroubleshoot-server 패키지가 있으면 sealert 가 고치는 명령까지 제안합니다.' },
      { code: 'ausearch -m avc -ts recent\nausearch -m avc -ts recent | audit2why\n# setroubleshoot-server 설치 시\nsealert -a /var/log/audit/audit.log | less' },
      { list: [
        '원인 확인용으로 잠깐 setenforce 0 (Permissive) 으로 바꿔 증상이 사라지는지 보는 것은 괜찮습니다. 확인 뒤 바로 setenforce 1 로 돌립니다.',
        'SELINUX=disabled 로 끈 서버를 다시 켜려면 전체 라벨 작업(touch /.autorelabel 후 재부팅)이 필요하고 시간이 오래 걸립니다.',
        'audit2allow 로 정책 모듈을 만들어 넣는 것은 마지막 수단입니다. 위 세 가지로 대부분 해결되고, 모듈은 필요 이상으로 넓게 허용하기 쉽습니다.',
      ] },
    ],
  },
  {
    slug: 'multipath-basics',
    title: 'multipath 기초: 같은 디스크가 4개로 보이는 이유와 multipath -ll 읽는 법',
    desc: 'SAN 스토리지를 붙이면 lsblk 에 같은 크기 디스크가 여러 개 보이는 이유, multipath 장치 하나로 묶는 원리, multipath -ll 출력의 각 부분과 경로 장애 때 보이는 모습을 정리했습니다.',
    date: '2026-12-24',
    body: [
      { p: 'FC 나 iSCSI 로 스토리지를 연결하면 서버와 스토리지 사이 길이 보통 2개 이상입니다. 서버의 HBA 포트 2개, 스위치 2대, 스토리지 컨트롤러 2개를 엇갈려 연결하기 때문입니다. 리눅스는 길 하나마다 디스크를 하나씩 만들어서, LUN 하나가 sdb, sdc, sdd, sde 처럼 4개로 보입니다.' },
      { p: '이 상태에서 sdb 에 바로 파일시스템을 만들면 그 길 하나가 끊기는 순간 입출력이 멈춥니다. 또 같은 디스크를 두 장치로 동시에 쓰면 데이터가 망가질 수 있습니다. multipath(device-mapper-multipath)는 같은 디스크를 가리키는 장치들을 WWID(디스크 고유 번호)로 알아보고 /dev/mapper/mpatha 같은 장치 하나로 묶어 줍니다.' },
      { h: 'multipath -ll 읽기' },
      { code: 'mpatha (3600c0ff000aabbccdd0011223344556677) dm-3 HPE,MSA 2060 FC\nsize=500G features=\'1 queue_if_no_path\' hwhandler=\'1 alua\' wp=rw\n|-+- policy=\'service-time 0\' prio=50 status=active\n| |- 1:0:0:1 sdb 8:16 active ready running\n| `- 2:0:0:1 sdd 8:48 active ready running\n`-+- policy=\'service-time 0\' prio=10 status=enabled\n  |- 1:0:1:1 sdc 8:32 active ready running\n  `- 2:0:1:1 sde 8:64 active ready running' },
      { list: [
        '첫 줄: 묶인 이름(mpatha), WWID, device-mapper 번호(dm-3), 스토리지 제조사·모델. WWID 는 스토리지 관리 화면의 볼륨 WWN 과 같아야 합니다.',
        'features 의 queue_if_no_path: 모든 길이 끊겨도 바로 오류를 내지 않고 입출력을 쌓아 두고 기다립니다. 잠깐 끊기는 상황에는 좋지만, 길이 계속 없으면 프로세스가 멈춘 것처럼 보입니다.',
        'hwhandler alua: 컨트롤러마다 "주 경로/보조 경로"를 스토리지가 알려 주는 방식입니다.',
        '경로 그룹 두 개: prio 가 높은 그룹(status=active)이 지금 쓰는 길, enabled 는 대기 길입니다. 볼륨을 소유한 컨트롤러 쪽 길이 우선입니다.',
        '각 줄 1:0:0:1 은 host:channel:target:lun. 1 번과 2 번 host 가 고루 나오면 HBA 두 개에 모두 길이 있다는 뜻입니다.',
        '끝의 active ready running 이 정상입니다. 길이 끊기면 failed faulty running 으로 바뀝니다.',
      ] },
      { h: '경로 장애 때 확인할 것' },
      { code: 'multipath -ll | grep -E "failed|faulty"\nmultipathd show paths\njournalctl -k | grep -iE "rport|link down|path .* down" | tail\ncat /sys/class/fc_host/host*/port_state      # Online 이어야 함' },
      { p: '한 HBA 의 길만 전부 끊겼으면 케이블, SFP, 스위치 포트 쪽을 봅니다. 한 컨트롤러 쪽 길만 끊겼으면 스토리지 컨트롤러 상태를 봅니다. 길이 되살아나면 multipathd 가 자동으로 다시 넣으므로 보통 따로 할 일은 없습니다.' },
      { h: '자주 하는 실수' },
      { list: [
        'pvcreate·mkfs 를 /dev/sdb 에 하는 것. 반드시 /dev/mapper/이름 에 합니다.',
        '로컬 부팅 디스크까지 multipath 로 잡히는 것. /etc/multipath.conf 의 blacklist 에 로컬 디스크 WWID 나 장치를 넣습니다.',
        'LUN 을 뗄 때 스토리지에서 먼저 끊는 것. 서버에서 마운트 해제, multipath -f, 경로 장치 삭제를 먼저 하고 스토리지 매핑을 지웁니다.',
        'user_friendly_names 이름(mpatha)을 fstab 에 쓰는 것. 다른 서버에서는 이름이 바뀔 수 있으니 별칭(alias)을 주거나 LVM·UUID 로 마운트합니다.',
      ] },
    ],
  },
  {
    slug: 'sed-config-edit',
    title: 'sed 로 설정 파일 안전하게 고치기: 치환, 줄 지우기·넣기, -i 백업, 확인 습관',
    desc: '보안 조치나 여러 서버 일괄 작업에서 편집기 없이 설정 파일을 고칠 때 쓰는 sed 명령을 정리했습니다. 고치기 전에 미리 보기, 백업, 고친 뒤 확인까지 한 흐름으로 익힙니다.',
    date: '2026-12-24',
    body: [
      { p: 'vi 로 한 대씩 고쳐도 되지만, 서버가 여러 대이거나 조치 내역을 명령으로 남겨야 할 때는 sed 가 편합니다. 다만 sed -i 는 파일을 바로 덮어쓰므로 "미리 보기 → 백업과 함께 적용 → 확인" 순서를 습관으로 만드는 것이 중요합니다.' },
      { h: '1. 먼저 -i 없이 미리 보기' },
      { p: '-i 를 빼면 결과를 화면에만 보여 주고 파일은 그대로입니다. 바뀌는 줄만 보고 싶으면 -n 과 p 를 함께 씁니다.' },
      { code: "sed 's/^#\\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config | grep -n PermitRoot\nsed -n 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS 90/p' /etc/login.defs" },
      { h: '2. 백업을 남기며 적용' },
      { p: '-i 뒤에 접미사를 붙이면 원본을 그 이름으로 남깁니다. 접미사와 -i 사이에 공백이 없어야 합니다(-i .bak 로 쓰면 .bak 을 명령으로 읽어 오류가 납니다).' },
      { code: "sed -i.bak 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS 90/' /etc/login.defs\ndiff /etc/login.defs.bak /etc/login.defs" },
      { h: '자주 쓰는 형태' },
      { code: "sed -i 's/이전/새것/' 파일          # 줄마다 처음 하나만\nsed -i 's/이전/새것/g' 파일         # 줄 안의 모두\nsed -i '/^#/d' 파일                  # 주석 줄 지우기\nsed -i '/^$/d' 파일                  # 빈 줄 지우기\nsed -i '/^\\[mysqld\\]/a max_connections=500' my.cnf   # 찾은 줄 아래에 넣기\nsed -i '/^Include/i # 보안 조치 2026-12' sshd_config     # 찾은 줄 위에 넣기\nsed -n '10,20p' 파일                 # 10~20번째 줄만 보기" },
      { list: [
        '경로처럼 / 가 들어간 값은 구분자를 바꿉니다: sed \'s|/var/www|/data/www|g\'',
        '. * [ ] ^ $ 는 정규식 기호라 그대로 찾으려면 \\ 를 붙입니다. 예: 192\\.0\\.2\\.10',
        '기본(BRE)에서는 \\( \\) 로 묶고 \\1 로 다시 씁니다. -E 를 주면 ( ) 와 + ? 를 그대로 쓸 수 있습니다.',
        '작은따옴표로 감싸야 셸이 $ 나 ! 를 건드리지 않습니다. 변수를 넣어야 하면 큰따옴표를 쓰고 $ 가 들어간 패턴을 조심합니다.',
      ] },
      { h: '주석 처리된 기본값을 바꾸는 패턴' },
      { p: '설정 파일에는 "#PermitRootLogin yes" 처럼 주석으로 된 기본값이 많습니다. 주석이 있든 없든 한 번에 바꾸려면 ^#\\? 처럼 # 를 있어도 되고 없어도 되게 씁니다. 그 줄이 아예 없을 수도 있으면, 바꾸고 나서 grep 으로 확인해 없을 때만 echo 로 덧붙입니다.' },
      { code: "sed -i 's/^#\\?MaxAuthTries.*/MaxAuthTries 5/' /etc/ssh/sshd_config\ngrep -q '^MaxAuthTries' /etc/ssh/sshd_config || echo 'MaxAuthTries 5' >> /etc/ssh/sshd_config" },
      { h: '고친 뒤 꼭 확인' },
      { p: '파일을 고쳤다고 끝이 아닙니다. 프로그램이 실제로 읽은 값을 확인해야 합니다. sshd 는 sshd_config.d 아래 파일이 먼저 적용되므로 본 파일만 고치면 반영이 안 되는 경우가 흔합니다.' },
      { code: 'sshd -t && sshd -T | grep -iE "permitrootlogin|maxauthtries"\nnginx -t\nfindmnt --verify          # fstab 을 고쳤을 때\nsystemctl restart sshd' },
      { p: '이 사이트의 리눅스 실습 셸과 "계정 잠금·비밀번호 만료 정책" 명령 연습에서 sed -i, sed -n, a 명령을 직접 쳐 볼 수 있습니다.' },
    ],
  },
  {
    slug: 'connection-error-messages',
    title: '접속 오류 문구로 원인 가르기: Connection refused, No route to host, 시간 초과, reset',
    desc: '"접속이 안 돼요" 라는 연락을 받았을 때 오류 문구 하나로 원인 범위를 크게 줄일 수 있습니다. 문구별 뜻, 고객 쪽과 서버 쪽을 번갈아 보는 순서, 127.0.0.1 바인드와 방화벽 runtime·permanent 함정을 정리했습니다.',
    date: '2026-12-27',
    tool: 'ports',
    body: [
      { p: '"사이트가 안 열려요", "DB 에 못 붙어요" 같은 연락은 원인이 서비스, 방화벽, 네트워크 장비, 이름 풀이 어디에나 있을 수 있습니다. 그런데 curl·nc·telnet 이 내는 오류 문구는 생각보다 많은 것을 알려 줍니다. 문구를 정확히 받아 적는 것만으로 절반은 좁혀집니다. 고객에게도 "안 돼요" 대신 화면에 나온 문구를 그대로 보내 달라고 요청합니다.' },
      { h: '문구별 뜻' },
      { list: [
        'Connection refused: 상대 서버까지는 닿았지만 그 포트를 듣는 프로그램이 없습니다. 서비스가 죽었거나, 다른 포트에서 듣거나, 127.0.0.1 에만 붙어 있는 경우입니다. 방화벽 문제가 아닐 가능성이 큽니다.',
        'No route to host: 리눅스 firewalld 는 막은 연결에 "host prohibited" 응답을 보내서 이 문구가 나옵니다. 경로가 정말 없을 때(게이트웨이·라우팅 오류)도 나오지만, 같은 망에서 ping 은 되는데 이 문구면 방화벽을 먼저 봅니다.',
        '시간 초과(Connection timed out, 아무 반응 없이 멈춤): 중간 어딘가에서 패킷을 말없이 버리고 있습니다. 클라우드 보안 그룹, 사내 방화벽 장비, 응답이 돌아오는 경로 문제가 흔합니다. 서버의 firewalld 기본 설정은 버리지 않고 거절하므로, 시간 초과면 서버 밖의 장비를 의심합니다.',
        'Connection reset by peer: 연결은 됐다가 상대가 끊었습니다. 앱이 요청을 처리하다 죽었거나, TLS 설정이 맞지 않거나, 앞단 장비가 세션을 끊는 경우입니다.',
        'Could not resolve host / Name or service not known: 네트워크 이전에 이름 풀이 문제입니다. IP 로 바로 시험해 보면 갈립니다. 폐쇄망에서 외부 이름을 쓰는 설정이 남아 있을 때 자주 봅니다.',
      ] },
      { code: 'curl -m 3 -v http://192.0.2.50:8080      # -m 3: 3초 넘으면 포기, -v: 어디서 멈췄는지\nnc -zv 192.0.2.50 8080                  # 포트만 열려 있는지\ntimeout 3 bash -c "</dev/tcp/192.0.2.50/8080" && echo open   # nc 가 없을 때' },
      { h: '고객 쪽과 서버 쪽을 번갈아 보는 순서' },
      { p: '한쪽만 보면 결론이 틀리기 쉽습니다. 고객 위치에서 증상을 재현하고, 서버 안에서 서비스가 정상인지 확인한 뒤, 그 사이의 길을 하나씩 확인합니다.' },
      { list: [
        '고객 쪽: 오류 문구 확인, ping 으로 네트워크 자체가 닿는지 (ping 을 막는 망도 있으니 실패만으로 단정하지 않음)',
        '서버 안: systemctl status 로 서비스 상태, curl localhost:포트 로 앱 응답',
        '서버 안: ss -tlnp 로 어느 주소·포트에서 듣는지',
        '서버 안: firewall-cmd --list-all 로 그 포트나 서비스가 허용됐는지',
        '서버 밖: 클라우드 보안 그룹, 사내 방화벽 정책, L4 장비 설정',
      ] },
      { h: '127.0.0.1 에만 붙어 있는 경우' },
      { p: 'ss -tlnp 에서 Local Address 가 127.0.0.1:8080 이면 서버 자신만 접속할 수 있습니다. 서버 안에서 curl localhost 는 잘 되니 "서비스는 정상" 이라고 착각하기 쉽습니다. 0.0.0.0:8080 이나 *:8080 은 모든 주소, 192.0.2.50:8080 은 그 주소로 온 연결만 받습니다.' },
      { code: '$ ss -tlnp | grep 8080\nLISTEN 0 128 127.0.0.1:8080  0.0.0.0:*  users:(("java",pid=2310,fd=12))\n\n# 스프링 부트: server.address, 노드: app.listen(8080, "0.0.0.0"), MySQL: bind-address' },
      { p: '일부러 127.0.0.1 로 두는 경우도 있습니다. 관리 화면이나 DB 처럼 바깥에 열면 안 되는 서비스는 127.0.0.1 에 두고 nginx 같은 앞단만 바깥에 엽니다. 바꾸기 전에 원래 그렇게 둔 이유가 있는지 확인합니다.' },
      { h: '방화벽: permanent 와 reload' },
      { p: 'firewall-cmd 는 지금 적용 중인 설정(runtime)과 저장된 설정(permanent)을 따로 가집니다. --permanent 만 붙여 추가하면 저장만 되고 지금은 그대로입니다. 반대로 --permanent 없이 추가하면 지금은 되지만 재부팅하면 사라집니다. 둘 다 맞추려면 --permanent 로 넣고 --reload 합니다.' },
      { code: 'firewall-cmd --permanent --add-port=8080/tcp\nfirewall-cmd --reload\nfirewall-cmd --list-ports                 # 지금 적용된 것\nfirewall-cmd --permanent --list-ports     # 저장된 것' },
      { h: '원인이 둘일 때' },
      { p: '방화벽을 열었는데 문구가 No route to host 에서 Connection refused 로 바뀌었다면, 방화벽은 해결됐고 다른 원인이 하나 더 있다는 뜻입니다. 문구가 바뀌었는지를 매번 확인하면 "열었는데도 안 된다" 에서 헤매지 않습니다. 고친 뒤에는 반드시 고객과 같은 위치에서 다시 확인합니다.' },
      { p: '이 사이트의 명령 연습 "다른 PC 에서 접속이 안 될 때 원인 찾기" 에서 고객 PC 와 서버를 오가며 이 순서를 직접 쳐 볼 수 있습니다.' },
    ],
  },
  {
    slug: "server-interview-questions",
    title: "리눅스·서버 신입 면접 질문 30개: 답을 가리고 먼저 생각해 보기",
    desc: "서버·인프라 직무 신입 면접에 자주 나오는 질문을 리눅스 기본, 디스크, 네트워크, 서비스·로그, 보안, 상황 질문으로 나눠 모았습니다. 질문을 누르면 답과 확인 명령이 열립니다.",
    date: "2027-01-01",
    body: [
      {
        p: "서버·인프라 직무 신입 면접에서 자주 나오는 질문을 분야별로 모았습니다. 질문을 누르면 답이 열립니다. 먼저 소리 내어 답해 보고 열어 보세요. 면접관은 외운 정의보다 \"왜 그런지\"와 \"실제로 어떻게 확인하는지\"를 듣고 싶어 합니다. 그래서 답마다 확인하는 명령을 함께 적었습니다. 명령은 이 사이트의 리눅스 실습 셸에서 바로 쳐 볼 수 있습니다."
      },
      {
        h: "리눅스 기본"
      },
      {
        q: "하드 링크와 심볼릭 링크는 어떻게 다른가요?",
        a: "하드 링크는 같은 inode 를 가리키는 또 하나의 이름이라 원본 이름을 지워도 내용이 남고, 다른 파일 시스템이나 폴더에는 만들 수 없습니다. 심볼릭 링크는 경로를 적어 둔 작은 파일이라 원본이 지워지면 끊어지지만 폴더와 다른 파일 시스템에도 걸 수 있습니다. ls -li 로 inode 번호와 링크 수를 보면 차이가 보입니다."
      },
      {
        q: "chmod 755 는 무슨 뜻인가요?",
        a: "소유자 7(읽기4+쓰기2+실행1), 그룹 5(읽기+실행), 그 밖의 사용자 5 입니다. 폴더에서 실행(x)은 안으로 들어갈 수 있는 권한이라, 폴더에 r 만 있고 x 가 없으면 목록은 보여도 안의 파일을 열 수 없습니다. 웹 문서 폴더는 보통 755, 파일은 644 를 씁니다."
      },
      {
        q: "/etc/passwd 와 /etc/shadow 의 차이는?",
        a: "passwd 는 사용자 이름, UID, 홈, 로그인 셸 같은 공개 정보라 누구나 읽을 수 있습니다. 비밀번호 해시는 root 만 읽을 수 있는 shadow 에 따로 둡니다. shadow 에는 마지막 변경일과 만료 정책도 들어 있어서 보안 점검 때 chage -l 로 함께 봅니다."
      },
      {
        q: "프로세스가 좀비(Z) 상태라는 건 무슨 뜻인가요?",
        a: "이미 끝났지만 부모 프로세스가 종료 코드를 거둬 가지 않아 프로세스 표에 이름만 남은 상태입니다. CPU 나 메모리는 쓰지 않아서 kill 로도 지워지지 않습니다. 부모를 고치거나 재시작해야 없어집니다. 많이 쌓이면 PID 가 바닥날 수 있습니다. ps -eo pid,ppid,stat,cmd 로 STAT 이 Z 인 것과 부모(PPID)를 찾습니다."
      },
      {
        q: "kill 과 kill -9 는 어떻게 다른가요?",
        a: "kill 은 기본으로 SIGTERM(15)을 보내 프로그램이 스스로 정리하고 끝나게 합니다. -9(SIGKILL)는 커널이 바로 없애서 임시 파일 정리, 버퍼 기록, 잠금 해제가 안 될 수 있습니다. DB 처럼 기록 중인 프로그램은 먼저 TERM 을 보내고 기다린 뒤 마지막 수단으로 -9 를 씁니다."
      },
      {
        q: "load average 가 4 면 높은 건가요?",
        a: "코어 수에 따라 다릅니다. 실행 중이거나 실행을 기다리는 프로세스, 그리고 디스크를 기다리는(D 상태) 프로세스 수의 평균이라 4코어에서 4 면 꽉 찬 정도, 16코어면 여유입니다. nproc 으로 코어 수를 보고, vmstat 1 의 r·b·wa 로 CPU 때문인지 디스크 때문인지 가릅니다."
      },
      {
        h: "디스크와 파일 시스템"
      },
      {
        q: "df 는 100% 인데 du 로 합쳐 보면 훨씬 적습니다. 왜 그런가요?",
        a: "지웠지만 아직 어떤 프로세스가 열고 있는 파일이 흔한 원인입니다. 이름은 사라져서 du 에 안 보이지만 공간은 그대로 잡혀 있습니다. lsof +L1 이나 lsof | grep deleted 로 찾고, 그 서비스를 재시작하거나 파일 내용을 비워(truncate) 돌려받습니다. 마운트 지점 아래에 가려진 파일도 가끔 원인입니다. 이 사이트의 \"디스크 100%\" 연습에서 직접 겪어 볼 수 있습니다."
      },
      {
        q: "용량은 남았는데 No space left on device 가 납니다.",
        a: "inode 가 바닥났을 수 있습니다. 작은 파일(세션, 캐시, 메일 큐)이 수백만 개 쌓이면 용량과 관계없이 새 파일을 못 만듭니다. df -i 로 IUse% 를 확인하고, 파일이 많은 폴더를 찾아 정리합니다."
      },
      {
        q: "/etc/fstab 을 잘못 고치면 어떻게 되나요? 어떻게 예방하나요?",
        a: "부팅 때 마운트에 실패하면 응급 모드로 떨어져 원격으로 접속할 수 없게 됩니다. 고친 뒤 재부팅 전에 findmnt --verify 와 mount -a 로 시험하고, 꼭 필요하지 않은 디스크에는 nofail 을 붙입니다. 장치 이름(/dev/sdb)은 바뀔 수 있으니 UUID 로 적습니다."
      },
      {
        q: "LVM 을 쓰면 무엇이 좋은가요?",
        a: "여러 디스크를 하나의 볼륨 그룹으로 묶고, 그 안에서 논리 볼륨 크기를 나중에 늘릴 수 있습니다. 디스크를 추가하고 pvcreate, vgextend, lvextend -r 로 서비스 중에도 파일 시스템까지 늘립니다. 다만 XFS 는 줄이기가 안 되니 처음에는 작게 잡고 늘려 가는 편이 안전합니다."
      },
      {
        q: "RAID 5 와 RAID 10 중 DB 서버에는 무엇을 쓰나요?",
        a: "쓰기가 많은 DB 는 보통 RAID 10 입니다. RAID 5 는 쓸 때마다 패리티를 계산하느라 쓰기가 느리고, 디스크 하나가 고장 난 동안 재구성 부하가 크며 그사이 하나 더 고장 나면 데이터를 잃습니다. RAID 10 은 용량이 절반이지만 쓰기가 빠르고 재구성이 가볍습니다. 어느 쪽이든 RAID 는 백업이 아닙니다."
      },
      {
        h: "네트워크"
      },
      {
        q: "다른 PC 에서 웹 서버에 접속이 안 됩니다. 어떤 순서로 보나요?",
        a: "먼저 오류 문구를 봅니다. Connection refused 는 그 포트를 듣는 프로그램이 없다는 뜻이고, No route to host 는 리눅스 방화벽이 거절한 경우가 흔하며, 시간 초과는 중간 장비가 버린 것입니다. 서버에서는 systemctl status 로 서비스, curl localhost 로 응답, ss -tlnp 로 듣는 주소(127.0.0.1 인지), firewall-cmd --list-all 로 방화벽을 차례로 봅니다. 고친 뒤에는 고객과 같은 위치에서 다시 확인합니다."
      },
      {
        q: "TCP 와 UDP 의 차이는? 각각 어디에 쓰나요?",
        a: "TCP 는 연결을 맺고 순서와 도착을 보장해서 웹, SSH, DB 접속에 씁니다. UDP 는 연결 없이 보내고 확인하지 않아 가볍고 빨라 DNS 조회, NTP, syslog, 영상 스트리밍에 씁니다. 방화벽을 열 때 53/udp 처럼 프로토콜까지 맞춰야 하는 이유입니다."
      },
      {
        q: "192.168.10.0/24 에서 /24 는 무슨 뜻인가요? 쓸 수 있는 주소는 몇 개인가요?",
        a: "앞 24비트가 네트워크 부분이라는 뜻이고 서브넷 마스크 255.255.255.0 과 같습니다. 주소는 256개지만 네트워크 주소(.0)와 브로드캐스트(.255)를 빼면 254개를 장비에 줄 수 있습니다. /25 는 절반인 126개입니다."
      },
      {
        q: "DNS 가 안 될 때 어떻게 확인하나요?",
        a: "ping 8.8.8.8 처럼 IP 로는 되는데 이름으로 안 되면 DNS 문제입니다. cat /etc/resolv.conf 로 어떤 DNS 서버를 쓰는지 보고, dig 이름 이나 nslookup 으로 직접 물어봅니다. /etc/hosts 에 예전 값이 적혀 있어 DNS 보다 먼저 쓰이는 경우도 있습니다."
      },
      {
        q: "본딩(bonding)은 왜 쓰나요?",
        a: "NIC 두 개를 하나처럼 묶어 한쪽 선이나 스위치가 고장 나도 통신이 이어지게 합니다. 서버에서는 active-backup 이 스위치 설정 없이 쓸 수 있어 흔하고, LACP(802.3ad)는 속도도 합치지만 스위치 쪽 설정이 맞아야 합니다. 구성 뒤에는 한쪽을 실제로 끊어서 넘어가는지 꼭 시험합니다."
      },
      {
        h: "서비스와 로그"
      },
      {
        q: "systemctl enable 과 start 는 어떻게 다른가요?",
        a: "start 는 지금 실행, enable 은 부팅할 때 자동으로 실행하도록 등록입니다. 둘은 별개라 start 만 하면 재부팅 뒤 안 뜨고, enable 만 하면 지금은 꺼져 있습니다. enable --now 로 둘을 한 번에 합니다. 작업 뒤 재부팅 시험을 하는 이유이기도 합니다."
      },
      {
        q: "서비스가 시작되지 않을 때 무엇을 먼저 보나요?",
        a: "systemctl status 서비스 로 마지막 로그 몇 줄과 종료 코드를 보고, journalctl -u 서비스 -e 로 자세한 로그를 봅니다. 설정 파일 문법 검사(nginx -t, sshd -t, httpd -t)를 하고, 포트가 이미 쓰이고 있는지(ss -tlnp), SELinux 거부(ausearch -m avc)가 있는지 확인합니다."
      },
      {
        q: "로그가 너무 커져서 디스크를 채웁니다. 어떻게 하나요?",
        a: "logrotate 로 크기나 날짜 기준으로 돌리고 압축하며 개수를 제한합니다. 프로그램이 파일을 계속 열고 있으면 create 방식 뒤에 재시작이나 신호(postrotate)가 필요하고, 그럴 수 없으면 copytruncate 를 씁니다. 급하면 rm 대신 truncate -s 0 으로 비웁니다. rm 하면 프로그램이 열고 있는 동안 공간이 안 돌아옵니다."
      },
      {
        q: "cron 에 등록한 스크립트가 손으로는 되는데 cron 에서는 안 됩니다.",
        a: "cron 은 로그인 셸의 환경 변수(PATH 등)를 읽지 않습니다. 스크립트 안에서 명령을 전체 경로로 쓰거나 PATH 를 정하고, 상대 경로 대신 절대 경로를 씁니다. 출력을 >> /var/log/작업.log 2>&1 로 남겨 두면 원인을 바로 볼 수 있습니다. % 는 crontab 안에서 특별한 글자라 \\% 로 씁니다."
      },
      {
        h: "보안"
      },
      {
        q: "SELinux 때문에 안 되는 것 같으면 꺼도 되나요?",
        a: "끄지 않고 원인을 고칩니다. setenforce 0 으로 잠깐 Permissive 로 바꿔 증상이 사라지는지 확인하는 것까지는 괜찮지만, 그 뒤에는 ausearch -m avc 로 거부 기록을 보고 파일 표시(restorecon, semanage fcontext), 포트 등록(semanage port), boolean(setsebool -P) 중 맞는 것으로 고친 뒤 다시 Enforcing 으로 돌립니다. 보안 점검에서 disabled 는 지적 대상입니다."
      },
      {
        q: "SSH 서버를 안전하게 하려면 무엇을 바꾸나요?",
        a: "root 직접 로그인 금지(PermitRootLogin no), 가능하면 비밀번호 대신 키 인증(PasswordAuthentication no), 로그인 시도 횟수 제한(MaxAuthTries), 접속할 수 있는 사용자나 주소 제한을 합니다. 바꾼 뒤 sshd -t 로 문법을 검사하고, 기존 세션을 닫지 않은 채 새 창에서 접속되는지 확인한 다음 끊습니다."
      },
      {
        q: "보안 패치는 어떻게 적용하나요?",
        a: "변경 작업으로 계획을 세웁니다. 스냅샷이나 백업을 먼저 만들고, dnf updateinfo 로 보안 업데이트를 확인한 뒤 적용하고, 커널이 바뀌었으면 재부팅합니다. 재부팅 뒤에는 서비스, 마운트, 네트워크를 점검하고 문제가 있으면 이전 커널로 부팅해 되돌립니다. 인터넷이 없는 폐쇄망에서는 내부 저장소나 ISO 로 같은 일을 합니다."
      },
      {
        h: "가상화·백업·운영"
      },
      {
        q: "스냅샷이 있으면 백업은 필요 없나요?",
        a: "필요합니다. VM 스냅샷은 같은 스토리지에 변경분만 따로 쌓는 것이라 스토리지가 고장 나면 함께 사라지고, 오래 두면 변경분 파일이 커져 성능이 떨어지고 용량을 채웁니다. 패치 직전처럼 잠깐 쓰고 작업이 끝나면 지웁니다. 백업은 다른 장비나 다른 장소에 따로 둔 복사본이고, 복원 시험까지 해 봐야 백업이라고 할 수 있습니다."
      },
      {
        q: "컨테이너(Docker)와 가상 머신은 어떻게 다른가요?",
        a: "가상 머신은 하이퍼바이저 위에 운영체제 전체를 올려 커널까지 따로 가집니다. 컨테이너는 호스트의 커널을 함께 쓰고 프로세스와 파일 시스템만 나눠서 가볍고 빨리 뜹니다. 대신 격리 수준은 VM 이 더 강하고, 커널이 다른 운영체제(리눅스 위의 윈도)는 컨테이너로 못 돌립니다."
      },
      {
        q: "서버 시간이 틀리면 어떤 문제가 생기나요?",
        a: "로그 시각이 맞지 않아 장애 분석이 어려워지고, 인증서 유효 기간 검사나 Kerberos·OTP 같은 인증이 실패하며, 클러스터나 DB 복제가 어긋날 수 있습니다. chrony 로 NTP 서버와 맞추고 chronyc sources, timedatectl 로 동기화 상태를 확인합니다. 폐쇄망에서는 내부 NTP 서버를 지정합니다."
      },
      {
        q: "백업 3-2-1 규칙이 무엇인가요?",
        a: "복사본을 3개(원본 포함) 두고, 2가지 다른 매체에 저장하고, 그중 1개는 다른 장소에 두라는 규칙입니다. 랜섬웨어 때문에 요즘은 한 벌을 지울 수 없게(오프라인, 변경 불가 저장소) 두는 것도 함께 권합니다. 무엇보다 정기적으로 실제 복원을 시험해 봐야 합니다."
      },
      {
        h: "상황 질문"
      },
      {
        q: "새벽에 \"서버가 느리다\"는 연락을 받았습니다. 무엇부터 하나요?",
        a: "먼저 무엇이 언제부터 느린지(전체인지 특정 화면인지) 묻고, 서버에서 uptime 으로 부하, top 으로 CPU·메모리를 먹는 프로세스, vmstat 1 로 CPU 대기와 디스크 대기(wa), df -h 로 디스크, free -h 로 스왑을 봅니다. 원인을 찾기 전에 재시작부터 하면 증거가 사라지니, 재시작해야 하면 그 전에 상태를 기록해 둡니다. 조치한 내용과 시각은 모두 적습니다."
      },
      {
        q: "운영 서버에서 실수로 중요한 파일을 지웠습니다. 어떻게 하나요?",
        a: "숨기지 말고 바로 보고합니다. 더 쓰기 작업을 하지 않고, 프로세스가 아직 열고 있으면 /proc/PID/fd 에서 복사할 수 있는지 봅니다. 백업이나 스냅샷에서 복원하고, 같은 실수가 없도록 절차(작업 전 백업, rm 대신 mv 로 옮겨 두기)를 바꿉니다. 면접에서는 실수를 어떻게 알리고 막을지를 듣고 싶어 합니다."
      },
      {
        q: "모르는 것을 물으면 어떻게 답하나요?",
        a: "모른다고 말하고, 어떻게 찾아볼지를 말합니다. 예를 들어 \"써 본 적은 없지만 man 페이지와 공식 문서를 먼저 보고, 시험 서버에서 해 본 뒤 운영에 적용하겠습니다\" 처럼요. 아는 척하다 틀리는 것보다 훨씬 좋은 인상을 줍니다. 이 질문집도 답을 외우기보다 실습 셸에서 한 번씩 쳐 보는 것을 권합니다."
      }
    ]
  },
  {
    "slug": "config-syntax-check",
    "title": "재시작 전에 설정 검사부터: httpd -t, nginx -t, sshd -t, visudo -c 등 서비스별 검사 명령",
    "desc": "설정 파일 한 글자 오타로 잘 돌던 서비스가 멈추는 일은 흔합니다. 서비스를 건드리지 않고 설정만 읽어 보는 검사 명령을 서비스별로 모으고, 검사가 잡는 것과 못 잡는 것, 안전하게 바꾸는 순서를 정리합니다.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "설정을 고친 뒤 바로 restart 하면, 새 설정이 틀렸을 때 서비스가 다시 켜지지 못하고 그대로 멈춥니다. 대부분의 서비스에는 서비스를 건드리지 않고 설정 파일만 읽어 보는 검사 명령이 있습니다. 고친 뒤 검사, 통과하면 적용, 적용 뒤 확인을 한 묶음으로 하는 습관 하나로 이런 장애 대부분을 막을 수 있습니다."
      },
      {
        "h": "서비스별 검사 명령"
      },
      {
        "list": [
          "Apache(httpd): httpd -t 또는 apachectl configtest. 통과하면 Syntax OK, 틀리면 파일 이름과 줄 번호가 나옵니다. httpd -S 는 가상 호스트가 어떻게 잡혔는지 보여 줍니다",
          "nginx: nginx -t. 인증서 파일이 없거나 include 한 파일이 없어도 여기서 걸립니다. nginx -T 는 include 까지 합친 전체 설정을 출력해, 실제로 어떤 값이 읽히는지 볼 때 씁니다",
          "sshd: sshd -t. 통과하면 아무것도 출력하지 않습니다. sshd -T 는 적용될 최종 값을 보여 주므로 grep -i permitrootlogin 처럼 확인할 수 있습니다",
          "sudo: visudo -c (전체), visudo -cf /etc/sudoers.d/파일 (파일 하나). sudoers 가 틀리면 sudo 자체가 안 돼서 root 로 고칠 길이 막힐 수 있으니 직접 vi 로 고치지 말고 visudo 로 엽니다",
          "fstab: findmnt --verify, 그다음 mount -a. Rocky·RHEL 9 에서는 fstab 을 고친 뒤 systemctl daemon-reload 도 해야 systemd 가 새 내용을 씁니다",
          "systemd 유닛: systemd-analyze verify /etc/systemd/system/앱.service, 그리고 systemctl daemon-reload",
          "방화벽(firewalld): firewall-cmd --check-config",
          "DNS(BIND): named-checkconf, named-checkzone example.com /var/named/example.com.zone",
          "HAProxy: haproxy -c -f /etc/haproxy/haproxy.cfg",
          "Postfix: postfix check, Samba: testparm",
          "Docker Compose: docker compose config -q (틀리면 오류, 맞으면 조용히 끝남)",
          "JSON 파일: python3 -m json.tool 파일 > /dev/null"
        ]
      },
      {
        "h": "안전하게 바꾸는 순서"
      },
      {
        "code": "cp -p /etc/httpd/conf.d/site.conf /root/site.conf.$(date +%Y%m%d)   # 1. 백업\nvi /etc/httpd/conf.d/site.conf                                      # 2. 수정\nhttpd -t && systemctl reload httpd                                  # 3. 검사가 통과할 때만 적용\ncurl -I localhost                                                   # 4. 실제로 확인"
      },
      {
        "p": "&& 는 앞 명령이 성공했을 때만 뒤 명령을 실행합니다. 검사가 실패하면 적용 단계로 넘어가지 않으므로, 돌던 서비스는 예전 설정으로 계속 돕니다."
      },
      {
        "p": "백업 파일은 conf.d 밖에 둡니다. Apache 와 nginx 는 conf.d 안의 *.conf 를 모두 읽기 때문에, site-old.conf 처럼 .conf 로 끝나는 백업을 그 안에 두면 같은 설정이 두 번 읽혀 충돌합니다."
      },
      {
        "h": "검사가 잡는 것과 못 잡는 것"
      },
      {
        "p": "검사 명령은 철자, 괄호·블록의 짝, 값의 형식, 일부 파일의 존재처럼 \"읽을 수 있는 설정인가\"를 봅니다. 설정이 의도대로 동작하는지는 보지 않습니다."
      },
      {
        "list": [
          "잡는 것: 지시어 오타(Invalid command), 닫히지 않은 <Directory> 블록, 빠진 세미콜론(nginx), 없는 인증서 파일, 잘못된 옵션 이름(sshd)",
          "못 잡는 것: 다른 포트를 이미 쓰는 프로그램(시작할 때 Address already in use), SELinux·파일 권한 문제(열어 볼 때 403), 잘못된 경로로 가는 프록시, 방화벽",
          "그래서 적용 뒤에는 curl, ss -tlnp, journalctl -u 서비스 로 실제 동작을 한 번 더 봅니다"
        ]
      },
      {
        "h": "restart 와 reload"
      },
      {
        "p": "reload 는 프로세스를 살려 둔 채 설정만 다시 읽게 합니다. nginx 는 reload 때 새 설정이 틀리면 기존 프로세스가 예전 설정으로 계속 돌아서 restart 보다 안전합니다. 하지만 서비스마다 동작이 다르고, 포트 변경처럼 reload 로는 적용되지 않는 항목도 있습니다. reload 든 restart 든 검사를 먼저 하는 것은 같습니다."
      },
      {
        "h": "SSH 설정은 한 번 더 조심"
      },
      {
        "p": "sshd 설정이 틀린 채 재시작하면 원격으로 다시 들어갈 수 없습니다. sshd -t 로 검사한 뒤 재시작하고, 지금 붙어 있는 세션은 닫지 말고 새 창으로 접속이 되는지 먼저 확인합니다. 접속이 되는 것을 본 뒤에 기존 세션을 닫습니다."
      },
      {
        "q": "검사는 통과했는데 서비스가 안 뜹니다. 어디를 보나요?",
        "a": "systemctl status 서비스 와 journalctl -xeu 서비스 로 시작할 때 난 오류를 봅니다. 포트를 다른 프로그램이 쓰고 있으면 Address already in use, SELinux 가 막았으면 Permission denied 와 함께 ausearch -m avc 에 기록이 남습니다."
      },
      {
        "q": "검사 명령이 없는 프로그램은 어떻게 하나요?",
        "a": "설정 파일을 복사해 시험용 서버나 컨테이너에서 먼저 띄워 보거나, 바꾸기 전 파일과 diff 로 바뀐 줄만 다시 읽어 봅니다. 그리고 되돌릴 백업 파일과 되돌리는 명령을 미리 적어 둔 뒤 적용합니다."
      }
    ]
  },
  {
    "slug": "linux-dns-resolv-conf",
    "title": "리눅스 DNS 설정과 이름 풀이 점검: resolv.conf 가 되돌아가는 이유와 nmcli 로 남기기",
    "desc": "IP 로는 되는데 이름으로 안 될 때 어디를 볼지 정리합니다. 리눅스가 이름을 푸는 순서, getent 와 dig 의 차이, 오류 문구로 원인 가르기, RHEL·Rocky 9 에서 resolv.conf 를 직접 고치면 되돌아가는 이유와 nmcli 로 고치는 방법, 폐쇄망에서 주의할 점입니다.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "\"사이트가 안 열려요\" 라는 연락을 받고 IP 로 바로 접속해 보니 된다면, 네트워크나 서비스가 아니라 이름 풀이(DNS) 문제입니다. 이름 풀이는 생각보다 여러 단계를 거치고, 어느 명령으로 시험하느냐에 따라 결과가 달라서 헷갈리기 쉽습니다."
      },
      {
        "h": "리눅스가 이름을 푸는 순서"
      },
      {
        "p": "프로그램이 이름을 풀 때는 /etc/nsswitch.conf 의 hosts 줄을 따릅니다. RHEL·Rocky 기본값은 files 다음 dns 입니다. 즉 /etc/hosts 를 먼저 보고, 없으면 /etc/resolv.conf 에 적힌 DNS 서버에 묻습니다."
      },
      {
        "code": "grep ^hosts /etc/nsswitch.conf     # hosts: files dns myhostname\ncat /etc/resolv.conf                # nameserver, search 줄"
      },
      {
        "list": [
          "nameserver: 묻는 DNS 서버. 최대 3개이고 적힌 순서대로 묻습니다. 앞 서버가 답하지 않으면 기본 5초를 기다린 뒤 다음으로 넘어갑니다",
          "search: 점이 없는 짧은 이름 뒤에 붙여 볼 도메인. search corp.example 이면 repo 를 repo.corp.example 로 찾습니다",
          "options timeout:2 attempts:2 처럼 기다리는 시간을 줄일 수도 있습니다"
        ]
      },
      {
        "h": "getent 와 dig 는 다르게 묻는다"
      },
      {
        "list": [
          "getent hosts 이름: 프로그램과 똑같이 /etc/hosts 와 DNS 를 차례로 봅니다. \"이 서버에서 실제로 풀리는가\"를 볼 때 씁니다. 따로 설치할 필요가 없습니다",
          "dig, host, nslookup: /etc/hosts 를 보지 않고 DNS 서버에만 묻습니다. \"DNS 서버가 어떻게 답하는가\"를 볼 때 씁니다. bind-utils 패키지에 들어 있습니다",
          "dig @서버 이름: 묻는 서버를 바꿔 봅니다. 사내 DNS 에 직접 물어서 답이 나오면 DNS 서버는 정상이고 이 서버의 설정만 틀린 것입니다"
        ]
      },
      {
        "p": "그래서 /etc/hosts 에 적어 둔 이름은 getent 로는 풀리는데 dig 로는 안 나오는 일이 생깁니다. 반대로 dig 로는 나오는데 프로그램이 다른 IP 로 붙는다면 /etc/hosts 에 예전 주소가 남아 있는지 봅니다."
      },
      {
        "h": "오류 문구로 원인 가르기"
      },
      {
        "list": [
          "Temporary failure in name resolution (dig 는 timed out, no servers could be reached): DNS 서버에서 답이 없습니다. 서버 주소가 틀렸거나, 방화벽이 53번을 막았거나, 폐쇄망에서 외부 DNS 를 가리키고 있습니다",
          "Name or service not known (dig 는 status: NXDOMAIN): DNS 서버는 답했지만 그런 이름이 없습니다. 이름 오타, 검색 도메인 누락, DNS 에 등록이 안 된 경우입니다",
          "status: SERVFAIL: DNS 서버가 답을 만들지 못했습니다. DNS 서버 쪽 문제라 DNS 담당자에게 넘깁니다"
        ]
      },
      {
        "h": "resolv.conf 를 직접 고치면 되돌아가는 이유"
      },
      {
        "p": "RHEL·Rocky 8, 9 에서 /etc/resolv.conf 첫 줄에 # Generated by NetworkManager 가 있으면 이 파일은 NetworkManager 가 만든 것입니다. 연결을 다시 올리거나(nmcli con up), NetworkManager 를 재시작하거나, 재부팅하면 연결 설정을 보고 파일을 다시 씁니다. 직접 고친 내용은 그때 사라집니다. 설정은 연결 쪽에 넣습니다."
      },
      {
        "code": "nmcli con show                                   # 연결 이름 확인 (예: ens192)\nnmcli con mod ens192 ipv4.dns \"192.0.2.53 192.0.2.54\"\nnmcli con mod ens192 ipv4.dns-search corp.example\nnmcli con mod ens192 ipv4.ignore-auto-dns yes     # DHCP 가 주는 DNS 는 쓰지 않음\nnmcli con up ens192\ncat /etc/resolv.conf"
      },
      {
        "p": "기존 값에 하나를 더할 때는 +ipv4.dns 192.0.2.54 처럼 앞에 + 를 붙입니다. 연결 설정은 RHEL 9 에서 /etc/NetworkManager/system-connections/ 아래 .nmconnection 파일에 저장됩니다."
      },
      {
        "p": "resolv.conf 를 꼭 손으로 관리해야 한다면 /etc/NetworkManager/conf.d/ 에 [main] 아래 dns=none 을 넣은 설정 파일을 두고 NetworkManager 를 다시 읽게 합니다. 그러면 NetworkManager 가 resolv.conf 를 건드리지 않습니다. 다만 서버마다 방식이 달라지므로 가능하면 nmcli 로 통일합니다. 참고로 우분투는 systemd-resolved 를 써서 resolv.conf 에 127.0.0.53 이 보이고, 실제 서버는 resolvectl status 로 봅니다."
      },
      {
        "h": "점검 순서"
      },
      {
        "code": "ping -c 2 192.0.2.20                 # 1. IP 로는 되는가 (되면 이름 문제)\ngetent hosts repo.corp.example       # 2. 이 서버에서 실제로 풀리는가\ncat /etc/resolv.conf                 # 3. 어느 DNS 에 묻는가\ndig repo.corp.example                # 4. 지금 DNS 의 답 (timed out / NXDOMAIN)\ndig @192.0.2.53 repo.corp.example    # 5. 사내 DNS 에 직접 물으면\ngrep repo /etc/hosts                 # 6. 예전 주소가 적혀 있지 않은가"
      },
      {
        "h": "폐쇄망에서 주의할 점"
      },
      {
        "list": [
          "설치할 때 넣은 8.8.8.8 같은 외부 DNS 를 지웁니다. 닿지 않는 서버가 앞에 있으면 이름을 풀 때마다 몇 초씩 기다려 서비스가 느려지고, sshd 의 UseDNS 나 sudo 가 느려지는 원인이 되기도 합니다",
          "사내 DNS 가 없고 서버가 몇 대뿐이면 /etc/hosts 로 운영할 수 있지만, 서버마다 같은 내용을 맞춰야 하고 주소가 바뀌면 전부 고쳐야 합니다. 대수가 늘면 내부 DNS 를 두는 편이 낫습니다",
          "chrony 의 server, dnf 저장소의 baseurl 처럼 설정 파일에 이름을 쓰는 곳은 DNS 가 안 되면 같이 멈춥니다. 중요한 곳은 IP 로 적거나 DNS 를 두 대 둡니다"
        ]
      },
      {
        "q": "nslookup 으로는 되는데 curl 은 Could not resolve host 가 납니다.",
        "a": "nslookup 에 서버를 지정했거나(nslookup 이름 서버), 사내 DNS 를 직접 물었을 가능성이 큽니다. getent hosts 이름 으로 프로그램과 같은 방식으로 다시 확인하고, /etc/resolv.conf 에 그 DNS 가 들어 있는지 봅니다."
      },
      {
        "q": "DNS 를 바꿨는데 예전 주소로 붙습니다.",
        "a": "/etc/hosts 에 예전 주소가 남아 있는지 먼저 봅니다. 그다음은 캐시입니다. RHEL 기본 설치에는 로컬 DNS 캐시가 없지만 nscd 나 sssd 를 쓰면 캐시가 있고, 자바처럼 프로그램이 자체로 이름을 기억하는 경우는 재시작해야 바뀝니다. DNS 서버 쪽 TTL 도 확인합니다."
      }
    ]
  },
  {
    "slug": "incident-response-report",
    "title": "장애 연락 받았을 때: 첫 10분 순서와 처리 보고서 쓰는 법",
    "desc": "\"서버가 안 돼요\" 연락을 받고 접속하기 전 확인할 것, 손대기 전 남길 것, 고친 뒤 검증과 알림, 그리고 증상·원인·조치·재발 방지로 나누는 장애 처리 보고서 양식까지.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "장애 연락은 보통 \"사이트가 안 열려요\", \"배치가 안 돌았어요\" 처럼 증상 하나로 옵니다. 급한 마음에 바로 서버에 들어가 재시작부터 하면 잠깐 살아나도 원인이 지워지고, 같은 장애가 다음 날 또 납니다. 순서를 정해 두면 당황해도 빠뜨리는 게 줄어듭니다."
      },
      {
        "h": "1. 접속하기 전에 묻는 것 (1~2분)"
      },
      {
        "list": [
          "무엇이 안 되나: 전부인지 일부 기능인지, 한 사람인지 모두인지",
          "언제부터: 정확한 시각을 물어 두면 로그에서 그 시각만 보면 됩니다",
          "최근에 바뀐 것: 배포, 설정 변경, 패치, 재부팅, 협력사 작업. 장애 원인의 상당수가 여기 있습니다",
          "지금 영향: 업무가 멈췄는지, 우회가 되는지. 이걸로 \"원인부터\" 와 \"복구부터\" 를 정합니다"
        ]
      },
      {
        "p": "\"최근에 바뀐 것 없어요\" 라는 답도 일단 적어 둡니다. 나중에 로그에서 변경 흔적이 나오면 그때 다시 확인하면 됩니다."
      },
      {
        "h": "2. 들어가서 상태부터 본다 (3~5분)"
      },
      {
        "p": "고치기 전에 지금 상태를 봅니다. 증상에 따라 보는 곳이 다르지만 자주 쓰는 것은 정해져 있습니다."
      },
      {
        "code": "uptime                      # 재부팅됐는지, 부하는 어떤지\ndf -h; df -i                # 공간과 inode\nfree -h                     # 메모리와 swap\nsystemctl --failed          # 죽은 서비스\njournalctl -p err -b        # 이번 부팅 이후 오류\njournalctl -k | tail        # 커널 메시지 (OOM, 디스크 오류)\nss -lntp                    # 듣는 포트\nlast -x | head              # 최근 로그인·재부팅"
      },
      {
        "p": "여기서 본 출력은 그대로 복사해 두거나 파일로 남깁니다. 보고서의 \"확인한 내용\" 이 되고, 고친 뒤 비교할 기준이 됩니다."
      },
      {
        "code": "mkdir -p /root/incident-$(date +%F)\njournalctl -u httpd --since \"1 hour ago\" > /root/incident-$(date +%F)/httpd.log\ncp -p /etc/httpd/conf.d/site.conf /root/incident-$(date +%F)/"
      },
      {
        "h": "3. 손대기 전에 남기는 것"
      },
      {
        "list": [
          "설정 파일을 고치기 전에는 cp -p 로 백업 (날짜를 붙여서)",
          "재시작하면 사라지는 증거가 있으면 먼저 남기기: 메모리 상태, 열린 파일(lsof), 프로세스 목록",
          "바꿀 내용을 한 줄로 적고, 되돌리는 방법도 같이 적기",
          "운영 중인 서비스라면 담당자에게 \"지금 ○○ 재시작합니다\" 한 줄 알리기"
        ]
      },
      {
        "h": "4. 증상만 가리는 조치는 따로 적는다"
      },
      {
        "p": "급할 때는 우회부터 할 수 있습니다. 다만 우회와 해결을 구분해서 적어 두지 않으면 우회가 영구 설정이 됩니다. 흔한 예는 이렇습니다."
      },
      {
        "list": [
          "SELinux 로 403: 우회는 setenforce 0, 해결은 semanage fcontext 와 restorecon 으로 표시 맞추기",
          "DNS 이름이 안 풀림: 우회는 /etc/hosts 에 한 줄, 해결은 nmcli 연결 설정의 DNS·검색 도메인 고치기",
          "디스크 100%: 우회는 큰 파일 지우기, 해결은 누가 왜 채웠는지 찾고 logrotate·정리 작업 설정",
          "방화벽으로 접속 불가: 우회는 firewall-cmd --add-port (런타임만), 해결은 --permanent 로 넣고 --reload, 재부팅 뒤에도 확인",
          "메모리 부족으로 죽음: 우회는 서비스 재시작, 해결은 swap 유지, 힙·메모리 크기 재검토, 경보 설정"
        ]
      },
      {
        "h": "5. 고친 뒤 검증"
      },
      {
        "p": "\"재시작했더니 됩니다\" 로 끝내지 말고, 처음 연락한 사람이 본 증상으로 확인합니다. 웹이면 curl 로 상태 코드를 보고, 배치면 한 번 직접 돌려 결과 파일이 생기는지 봅니다. 재부팅 뒤에도 유지되는 설정인지(영구 설정, fstab, enable)도 확인합니다."
      },
      {
        "code": "curl -I http://localhost/          # 200 인지\nsystemctl is-enabled httpd         # 부팅 때 올라오는지\nfirewall-cmd --permanent --list-all # 영구 설정에 들어갔는지\nfindmnt --verify                   # fstab 을 건드렸다면"
      },
      {
        "h": "6. 처리 보고서 양식"
      },
      {
        "p": "보고서는 길 필요가 없습니다. 다음 사람이 읽고 같은 장애를 빨리 풀 수 있으면 충분합니다. 아래 다섯 칸이면 대부분 됩니다."
      },
      {
        "code": "제목      : 웹 서비스 접속 불가 (설정 오타)\n대상      : web01 (서비스명)\n발생/인지 : 2027-01-02 09:10 / 09:25 (고객 연락)\n조치 완료 : 2027-01-02 09:48\n영향      : 09:10~09:48 전체 사용자 접속 불가\n\n1. 증상\n   사이트 접속 시 연결 거부. httpd 가 failed 상태.\n2. 원인\n   09:05 설정 변경 때 site.conf 의 DocumentRoot 철자 오타로 httpd 시작 실패.\n3. 확인한 내용\n   - systemctl status httpd: failed (Result: exit-code)\n   - httpd -t: AH00526 Syntax error on line 4\n4. 조치 내용\n   - site.conf 백업 후 오타 수정, httpd -t 통과 확인\n   - systemctl restart httpd, curl -I 200 확인\n5. 재발 방지\n   - 설정 변경 절차에 \"httpd -t 통과 후 reload\" 추가\n   - 변경 작업은 사전 공지 후 진행"
      },
      {
        "list": [
          "원인은 \"오류가 났다\" 가 아니라 왜 났는지까지: 누가, 언제, 무엇을 바꿔서",
          "시각은 발생, 인지, 조치 완료를 나눠 적기. 인지가 늦었다면 그것도 재발 방지 항목입니다",
          "재발 방지는 사람 탓보다 절차로: \"주의하겠습니다\" 대신 \"점검표에 추가\", \"경보 설정\"",
          "모르는 것은 모른다고 적고 추가 확인 항목으로 남기기"
        ]
      },
      {
        "h": "직접 연습해 보기"
      },
      {
        "p": "이 사이트의 장애 대응 실전 모드(/incident)에서는 브라우저 속 Rocky Linux 셸에 장애 하나가 준비되고, 단계 안내 없이 직접 원인을 찾아 고칩니다. 해결한 뒤 incident report 를 치면 친 명령을 확인과 조치로 나눈 보고서 초안이 나오니, 위 양식과 비교하며 고쳐 써 보면 좋습니다."
      }
    ]
  },
  {
    "slug": "ssl-certificate-renewal",
    "title": "SSL 인증서 갱신 순서: CSR 만들기부터 Apache·Nginx 적용, 짝 확인, 만료 점검까지",
    "desc": "업체에서 사는 SSL 인증서를 갱신할 때의 전 과정. CSR 과 키 만들기, 받은 파일 구분(서버·중간·루트), modulus 로 키 짝 확인, Apache 와 Nginx 적용 차이, 윈도·톰캣용 PFX 변환, 만료 30일 전 점검 스크립트.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "인증서 갱신은 1년에 한 번이라 매번 순서를 잊습니다. 그리고 꼭 만료 당일에 급하게 하게 됩니다. 한 번 정리해 두면 다음 해에는 30분이면 끝납니다. 아래 예시는 www.example.com 기준이고 파일 이름은 서버에 맞게 바꾸면 됩니다."
      },
      {
        "h": "1. 지금 인증서부터 본다"
      },
      {
        "p": "어느 파일이 걸려 있는지 설정에서 찾고, 그 파일의 기간과 이름을 봅니다. 파일이 아니라 지금 서비스 중인 인증서를 보려면 s_client 를 씁니다. 재시작을 안 해서 파일과 서비스가 다른 경우가 꽤 있습니다."
      },
      {
        "code": "grep -ri \"SSLCertificate\" /etc/httpd/conf.d/     # Apache\ngrep -ri \"ssl_certificate\" /etc/nginx/            # Nginx\nopenssl x509 -in /etc/pki/tls/certs/www.example.com.crt -noout -subject -dates\nopenssl s_client -connect www.example.com:443 -servername www.example.com </dev/null | openssl x509 -noout -dates"
      },
      {
        "p": "이름은 subject 의 CN 만 보지 말고 SAN(subjectAltName)도 봅니다. 요즘 브라우저는 SAN 만 봅니다. example.com 과 www.example.com 을 둘 다 쓰면 둘 다 들어 있어야 합니다."
      },
      {
        "code": "openssl x509 -in www.example.com.crt -noout -ext subjectAltName"
      },
      {
        "h": "2. 새 키와 CSR 만들기"
      },
      {
        "p": "갱신 때 키를 새로 만드는 것이 원칙입니다. 업체 포털에 CSR 을 붙여 넣으면 인증서가 나옵니다. 키는 서버 밖으로 보내지 않습니다."
      },
      {
        "code": "cd /root/ssl-2027\nopenssl req -new -newkey rsa:2048 -nodes \\\n  -keyout www.example.com.key -out www.example.com.csr \\\n  -subj \"/C=KR/O=Example/CN=www.example.com\" \\\n  -addext \"subjectAltName=DNS:www.example.com,DNS:example.com\"\nchmod 600 www.example.com.key\nopenssl req -in www.example.com.csr -noout -text | grep -A1 \"Subject\""
      },
      {
        "list": [
          "-nodes 는 키에 암호를 걸지 않는다는 뜻입니다. 걸면 웹 서버를 재시작할 때마다 암호를 물어 자동 재시작이 안 됩니다",
          "새 키를 만들었으면 새 인증서와 반드시 같이 바꿔야 합니다. 인증서만 바꾸면 웹 서버가 뜨지 않습니다",
          "CSR 을 만든 서버와 적용할 서버가 다르면 키 파일도 안전하게 옮겨야 합니다. 메일이나 메신저로 보내지 마세요"
        ]
      },
      {
        "h": "3. 받은 파일 구분하기"
      },
      {
        "p": "업체에서 받는 압축 파일에는 보통 여러 개가 들어 있습니다. 이름이 업체마다 달라서 헷갈리는데, 내용으로 구분하면 됩니다."
      },
      {
        "code": "for f in *.crt *.pem; do echo \"== $f\"; openssl x509 -in \"$f\" -noout -subject -issuer; done"
      },
      {
        "list": [
          "서버 인증서: subject 가 내 도메인. 이것을 적용합니다",
          "중간(체인) 인증서: subject 가 업체 이름의 중간 기관. 빠뜨리면 PC 브라우저는 되는데 모바일·curl·자바에서 \"unable to get local issuer certificate\" 가 납니다",
          "루트 인증서: subject 와 issuer 가 같습니다. 서버에 넣을 필요가 없습니다"
        ]
      },
      {
        "h": "4. 적용 전에 키 짝 확인"
      },
      {
        "p": "가장 흔한 사고가 인증서와 키가 짝이 아닌 것입니다. 적용 전에 modulus 지문을 비교합니다. 두 값이 같아야 합니다."
      },
      {
        "code": "openssl x509 -noout -modulus -in www.example.com.crt | openssl md5\nopenssl rsa  -noout -modulus -in www.example.com.key | openssl md5"
      },
      {
        "p": "Apache 는 짝이 안 맞으면 \"AH02565: Certificate and private key ... do not match\" 를 남기고 시작하지 않습니다. 문제는 httpd -t 가 이걸 못 잡는다는 것입니다. 문법은 맞으니 Syntax OK 가 나오고, 재시작하는 순간 서비스가 내려갑니다."
      },
      {
        "h": "5. Apache 와 Nginx 적용 차이"
      },
      {
        "p": "Apache(2.4.8 이상)는 서버 인증서 파일에 체인을 이어 붙여도 되고, 따로 둘 수도 있습니다. Nginx 는 ssl_certificate 한 파일에 서버 인증서, 중간 인증서 순서로 이어 붙여야 합니다. 순서가 바뀌면 키 짝 오류가 납니다."
      },
      {
        "code": "# 기존 파일 백업\ncp -p /etc/pki/tls/certs/www.example.com.crt{,.2026}\ncp -p /etc/pki/tls/private/www.example.com.key{,.2026}\n\n# Apache: 파일 교체\ncp www.example.com.crt /etc/pki/tls/certs/\ncp www.example.com.key /etc/pki/tls/private/\nhttpd -t && systemctl reload httpd\n\n# Nginx: 서버 인증서 + 중간 인증서 순서로 합치기\ncat www.example.com.crt chain.crt > /etc/nginx/ssl/www.example.com.fullchain.crt\nnginx -t && systemctl reload nginx"
      },
      {
        "p": "SELinux 가 켜진 서버에서 /root 에서 mv 로 옮기면 파일 표시(라벨)가 따라와 웹 서버가 못 읽습니다. cp 로 복사하거나, 옮긴 뒤 restorecon -Rv /etc/pki/tls 를 합니다."
      },
      {
        "h": "6. 적용 뒤 확인"
      },
      {
        "code": "curl -I https://www.example.com                    # 인증서 오류 없이 응답하는지\nopenssl s_client -connect www.example.com:443 -servername www.example.com </dev/null 2>/dev/null \\\n  | openssl x509 -noout -subject -dates              # 새 만료일이 나오는지\nopenssl s_client -connect www.example.com:443 -servername www.example.com -showcerts </dev/null \\\n  | grep -c \"BEGIN CERTIFICATE\"                      # 2 이상이면 체인까지 나감"
      },
      {
        "p": "서버가 여러 대(L4 뒤, 이중화)라면 모든 서버에 적용했는지 서버마다 직접 붙어서 확인합니다. 한 대만 옛 인증서가 남으면 가끔씩만 경고가 떠서 원인을 찾기 어렵습니다."
      },
      {
        "h": "7. 윈도 IIS·톰캣에 줄 때: PFX"
      },
      {
        "p": "IIS 나 일부 장비, 톰캣은 인증서와 키를 한 파일(PFX, PKCS#12)로 받습니다. 변환할 때 정한 암호는 받는 쪽에 따로 알려 줍니다."
      },
      {
        "code": "openssl pkcs12 -export -out www.example.com.pfx \\\n  -inkey www.example.com.key -in www.example.com.crt -certfile chain.crt\n# 확인\nopenssl pkcs12 -in www.example.com.pfx -noout -info"
      },
      {
        "h": "8. 만료 전에 알기"
      },
      {
        "p": "갱신은 어렵지 않은데 잊는 것이 문제입니다. 남은 기간이 30일보다 짧으면 알리는 점검을 cron 이나 모니터링에 겁니다."
      },
      {
        "code": "#!/bin/bash\n# /usr/local/bin/cert-check.sh  (cron: 0 9 * * * /usr/local/bin/cert-check.sh)\nfor f in /etc/pki/tls/certs/*.crt; do\n  if ! openssl x509 -checkend 2592000 -noout -in \"$f\" >/dev/null; then\n    echo \"$(hostname) $f 30일 안에 만료: $(openssl x509 -in \"$f\" -noout -enddate)\"\n  fi\ndone"
      },
      {
        "p": "이 사이트의 장애 대응 실전 모드(/incident)에는 만료된 인증서를 새 인증서로 바꾸는 상황이 있고, 실무 명령 연습의 \"SSL 인증서 교체\" 에서 CSR 부터 적용까지 브라우저 셸로 따라 해 볼 수 있습니다."
      }
    ]
  },
  {
    "slug": "lvm-extend-guide",
    "title": "리눅스 LVM 용량 늘리기: 새 디스크 추가와 VMware 디스크 키우기 두 가지 경우",
    "desc": "PV·VG·LV 가 무엇인지부터, 파일시스템이 찼을 때 남은 공간 확인, 새 디스크를 VG 에 넣어 늘리기, VMware 에서 기존 디스크를 키운 뒤 growpart·pvresize 로 늘리기, xfs 와 ext4 차이와 주의점까지.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "\"디스크가 찼어요\" 연락을 받았는데 지울 수 있는 것이 없다면 늘려야 합니다. Rocky·RHEL 은 기본 설치가 LVM 이라, 서비스를 멈추지 않고 온라인으로 늘릴 수 있습니다. 순서만 틀리지 않으면 10분이면 끝납니다."
      },
      {
        "h": "PV, VG, LV 한 줄 정리"
      },
      {
        "list": [
          "PV(물리 볼륨): LVM 이 쓰도록 표시한 디스크나 파티션. /dev/sdb, /dev/sda2 같은 것",
          "VG(볼륨 그룹): PV 여러 개를 묶은 큰 통. 여기에 남은 공간(VFree)이 있어야 LV 를 늘릴 수 있습니다",
          "LV(논리 볼륨): VG 에서 잘라 쓰는 조각. 여기에 파일시스템(xfs, ext4)을 만들어 마운트합니다"
        ]
      },
      {
        "p": "그래서 늘리는 순서는 항상 \"디스크 → PV → VG → LV → 파일시스템\" 입니다. 마지막 파일시스템을 빠뜨려 LV 는 늘었는데 df 는 그대로인 경우가 가장 흔합니다."
      },
      {
        "h": "1. 지금 상태 보기"
      },
      {
        "code": "df -hT /data              # 어느 장치, 어떤 파일시스템(xfs/ext4)인지\nlsblk                     # 디스크와 LV 의 관계, 빈 디스크\nvgs                       # VG 마다 남은 공간(VFree)\nlvs                       # LV 크기\npvs                       # 어느 디스크가 어느 VG 에 있는지"
      },
      {
        "p": "df 의 장치 이름이 /dev/mapper/datavg-data 라면 VG 이름은 datavg, LV 이름은 data 입니다. vgs 의 VFree 가 충분하면 바로 4번으로 가면 됩니다."
      },
      {
        "h": "2-A. 새 디스크를 붙인 경우"
      },
      {
        "p": "스토리지나 가상화 담당자가 디스크를 새로 붙여 줬다면 먼저 리눅스가 그 디스크를 보는지 확인합니다. 재부팅 없이 붙였다면 SCSI 버스를 다시 훑어야 보일 때가 있습니다."
      },
      {
        "code": "for h in /sys/class/scsi_host/host*/scan; do echo \"- - -\" > $h; done\nlsblk                     # 새 디스크(예: sdc)가 보이고, 파티션·마운트가 없는지\npvcreate /dev/sdc\nvgextend datavg /dev/sdc\nvgs                       # VFree 가 늘었는지"
      },
      {
        "p": "새 디스크인지 꼭 두 번 확인합니다. 이미 다른 용도로 쓰는 디스크에 pvcreate 를 하면 데이터가 사라집니다. lsblk 에서 파티션이나 마운트가 없고, blkid 로 봐도 아무 표시가 없어야 합니다."
      },
      {
        "h": "2-B. VMware 에서 기존 디스크를 키운 경우"
      },
      {
        "p": "VM 설정에서 디스크 크기만 늘렸다면 디스크가 새로 생기지 않습니다. 리눅스에 크기가 바뀐 것을 알리고, 파티션을 늘리고, PV 를 늘리는 세 단계가 더 있습니다."
      },
      {
        "code": "echo 1 > /sys/class/block/sda/device/rescan   # 커진 크기를 다시 읽기\nlsblk /dev/sda                                 # 디스크는 커졌지만 sda2 는 그대로\ndnf install -y cloud-utils-growpart\ngrowpart /dev/sda 2                            # sda2 파티션을 끝까지 늘리기 (띄어쓰기 주의)\npvresize /dev/sda2                             # PV 가 늘어난 파티션을 인식\nvgs                                            # VFree 확인"
      },
      {
        "list": [
          "스냅샷이 있는 VM 은 디스크 크기를 못 늘립니다. 스냅샷을 먼저 정리하거나, 작업 전 스냅샷을 찍을지 정하세요",
          "growpart 는 마지막 파티션만 늘릴 수 있습니다. LVM 파티션 뒤에 다른 파티션이 있으면 새 디스크를 붙이는 쪽이 낫습니다",
          "MBR(msdos) 디스크는 2TB 를 넘길 수 없습니다. 크게 늘릴 계획이면 새 디스크를 GPT 로 붙이세요"
        ]
      },
      {
        "h": "3. LV 와 파일시스템 늘리기"
      },
      {
        "p": "lvextend 에 -r 을 붙이면 파일시스템까지 한 번에 늘립니다. xfs 든 ext4 든 알아서 맞는 명령(xfs_growfs, resize2fs)을 불러 줍니다."
      },
      {
        "code": "lvextend -r -L +10G /dev/datavg/data        # 10G 늘리기\nlvextend -r -l +100%FREE /dev/datavg/data   # 남은 공간 전부\ndf -h /data                                  # 늘었는지 확인"
      },
      {
        "p": "-r 을 빠뜨렸다면 파일시스템만 따로 늘립니다. xfs 는 마운트 위치를, ext4 는 장치를 줍니다."
      },
      {
        "code": "xfs_growfs /data                   # xfs\nresize2fs /dev/datavg/data         # ext4"
      },
      {
        "h": "4. 주의할 점"
      },
      {
        "list": [
          "xfs 는 늘릴 수만 있고 줄일 수 없습니다. \"일단 전부\" 보다 필요한 만큼 늘리고 VG 에 여유를 남겨 두면 다음에 다른 LV 에 줄 수 있습니다",
          "루트(/) 도 같은 방법으로 온라인 확장이 됩니다. 다만 작업 전 백업이나 VM 스냅샷을 확인하세요",
          "늘리기 전에 du -sh /data/* 로 무엇이 차는지 봅니다. 로그나 임시 파일이 원인이면 늘려도 곧 다시 찹니다",
          "작업 기록에 늘리기 전후의 df, vgs, lvs 출력을 남겨 두면 보고서와 다음 증설 계획에 그대로 씁니다"
        ]
      },
      {
        "h": "직접 해 보기"
      },
      {
        "p": "이 사이트의 브라우저 리눅스 셸에는 빈 디스크 sdb·sdc 가 붙어 있어, 실무 명령 연습 \"LVM 디스크 추가와 확장\" 에서 위 순서를 그대로 칠 수 있습니다. 장애 대응 실전 모드(/incident)의 \"/data 가 꽉 차서 파일이 안 올라감\" 은 안내 없이 직접 늘려 보는 상황입니다."
      }
    ]
  },
  {
    "slug": "too-many-open-files-limit",
    "title": "Too many open files 해결: limits.conf 를 고쳐도 서비스에 안 먹는 이유",
    "desc": "열린 파일 한도(nofile)가 무엇인지, 로그인 셸과 systemd 서비스의 한도가 왜 다른지, 서비스가 실제로 받은 한도 확인법, drop-in 으로 LimitNOFILE 올리기, 그리고 한도만 올리면 안 되는 경우까지.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "접속이 몰릴 때 Java·Node·nginx 로그에 \"Too many open files\" 가 찍히고 서비스가 죽거나 새 연결을 못 받는다면 열린 파일 한도(nofile)에 걸린 것입니다. 리눅스는 파일뿐 아니라 네트워크 연결(소켓)도 파일 하나로 세기 때문에, 동시 접속이 많은 서비스는 기본값 1024 를 금방 넘깁니다."
      },
      {
        "h": "먼저 알아야 할 것: 한도는 두 군데서 정해진다"
      },
      {
        "list": [
          "로그인 세션(ssh, 콘솔): /etc/security/limits.conf 와 limits.d/*.conf 가 PAM 을 통해 적용됩니다. ulimit -n 으로 보는 값이 이것입니다",
          "systemd 서비스: limits.conf 를 읽지 않습니다. unit 의 LimitNOFILE 값(정하지 않으면 soft 1024)으로 시작합니다",
          "soft 는 지금 적용되는 값, hard 는 soft 를 올릴 수 있는 천장입니다. 앱이 부딪히는 건 soft 입니다"
        ]
      },
      {
        "p": "그래서 \"limits.conf 에 nofile 65535 를 넣었는데 그대로 죽어요\" 가 흔합니다. ssh 로 들어가 ulimit -n 을 보면 65535 라 고쳐진 것처럼 보이지만, systemctl 로 띄운 서비스는 여전히 1024 입니다."
      },
      {
        "h": "1. 서비스가 실제로 받은 한도 보기"
      },
      {
        "code": "systemctl show app -p LimitNOFILE,LimitNOFILESoft   # unit 기준 hard·soft\npidof java                                        # 실행 중인 PID\ncat /proc/<PID>/limits | grep \"open files\"         # 그 프로세스가 지금 가진 값\nls /proc/<PID>/fd | wc -l                          # 지금 연 개수"
      },
      {
        "p": "/proc/PID/limits 가 가장 정확합니다. 한도는 프로세스가 시작할 때 정해지므로 설정을 바꿔도 재시작 전에는 그대로입니다."
      },
      {
        "h": "2. drop-in 으로 LimitNOFILE 올리기"
      },
      {
        "p": "패키지가 설치한 /usr/lib/systemd/system/*.service 를 직접 고치면 업데이트 때 덮어써집니다. 바꿀 줄만 drop-in 파일로 덧붙이는 것이 정석입니다."
      },
      {
        "code": "systemctl edit app\n# 편집기가 열리면 아래만 적고 저장\n[Service]\nLimitNOFILE=65535\n\n# 편집기 없이 하려면\nmkdir -p /etc/systemd/system/app.service.d\nprintf '[Service]\\nLimitNOFILE=65535\\n' > /etc/systemd/system/app.service.d/override.conf\nsystemctl daemon-reload\nsystemctl restart app\nsystemctl show app -p LimitNOFILE\nsystemctl status app        # Drop-In: 줄에 override.conf 가 보임"
      },
      {
        "list": [
          "[Service] 섹션 이름을 빼면 systemd 가 그 줄을 무시합니다",
          "daemon-reload 를 빼면 restart 해도 옛 설정으로 뜹니다",
          "LimitNOFILE=65535 처럼 숫자 하나면 soft·hard 둘 다, 65535:131072 처럼 쓰면 soft:hard 로 나눠 정합니다"
        ]
      },
      {
        "h": "3. 로그인 세션 한도 (필요할 때만)"
      },
      {
        "p": "cron 이나 ssh 로 직접 돌리는 배치, 로그인해서 띄우는 프로그램이라면 limits.d 에 적습니다. 다시 로그인해야 적용됩니다."
      },
      {
        "code": "cat > /etc/security/limits.d/90-app.conf <<EOF\nappuser  soft  nofile  65535\nappuser  hard  nofile  65535\nEOF\n# 새로 로그인한 뒤\nulimit -n"
      },
      {
        "h": "4. 한도만 올리면 안 되는 경우"
      },
      {
        "p": "65535 로 올려도 곧 다시 차면 한도가 아니라 앱이 파일이나 연결을 닫지 않는 누수일 수 있습니다. 시간을 두고 연 개수를 몇 번 재서 계속 늘기만 하는지 봅니다."
      },
      {
        "code": "ls /proc/<PID>/fd | wc -l                 # 몇 분 간격으로 몇 번\nlsof -p <PID> | awk '{print $5}' | sort | uniq -c | sort -rn | head   # 종류별 (REG 파일, IPv4 소켓 등)\nss -tan state close-wait | wc -l           # 닫히지 않고 남은 연결"
      },
      {
        "p": "CLOSE-WAIT 연결이 계속 쌓이면 앱이 상대가 끊은 연결을 닫지 않는 것입니다. 이때는 개발팀에 그 수치를 함께 넘기는 것이 맞는 조치입니다. 서버 전체 한도(fs.file-max)는 요즘 기본값이 충분히 커서 건드릴 일이 드뭅니다."
      },
      {
        "h": "직접 해 보기"
      },
      {
        "p": "브라우저 리눅스 셸의 실무 명령 연습 \"서비스 열린 파일 한도 올리기\" 에서 show 로 확인하고 drop-in 을 붙이는 순서를 그대로 칠 수 있습니다. 장애 대응 실전 모드(/incident)의 \"접속이 몰리면 게이트웨이가 죽음\" 은 limits.conf 만 고쳐 둔 상태에서 직접 원인을 찾는 상황입니다."
      }
    ]
  },
  {
    "slug": "closed-network-local-repo",
    "title": "폐쇄망 리눅스 dnf 로컬 저장소 만들기: 설치 DVD, 영구 마운트, 사내 미러까지",
    "desc": "인터넷이 없는 Rocky·RHEL 서버에서 dnf 가 Curl error (6) 로 멈출 때, 설치 ISO 로 BaseOS·AppStream 저장소를 만들고 인터넷 저장소를 끄는 순서, 재부팅 뒤에도 유지하는 법, 여러 대를 위한 사내 미러 구성.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "운영망이나 폐쇄망 서버에서 dnf install 을 치면 \"Curl error (6): Couldn't resolve host name\" 이나 \"Cannot download repomd.xml\" 로 끝나는 경우가 많습니다. 기본 저장소 파일이 인터넷 미러(mirrorlist)를 가리키기 때문입니다. 설치 DVD(ISO)에는 BaseOS 와 AppStream 전체가 들어 있으니, 그것을 저장소로 쓰면 대부분의 패키지는 바로 설치됩니다."
      },
      {
        "h": "1. 에러부터 읽기"
      },
      {
        "list": [
          "Curl error (6) Could not resolve host: 인터넷 저장소에 가려다 이름 풀이부터 실패. 폐쇄망이면 정상적인 반응입니다",
          "Curl error (7)·(28): 이름은 풀렸지만 접속 안 됨(방화벽·프록시)",
          "Curl error (37) Couldn't read a file:// file: 로컬 저장소 경로가 틀렸거나 ISO 가 안 붙어 있음",
          "No match for argument: 켜 둔 저장소에 그 패키지가 없음. DVD 에 없는 패키지(EPEL 등)는 따로 받아 와야 합니다"
        ]
      },
      {
        "code": "dnf repolist all          # 어떤 저장소가 켜져 있는지\ngrep -H \"^\\(mirrorlist\\|baseurl\\|enabled\\)\" /etc/yum.repos.d/*.repo"
      },
      {
        "h": "2. ISO 붙이기"
      },
      {
        "p": "VMware 라면 VM 의 CD/DVD 드라이브에 ISO 를 연결(Connected 체크)하면 /dev/sr0 으로 보입니다. ISO 파일을 서버에 올렸다면 loop 로 붙입니다."
      },
      {
        "code": "mkdir -p /mnt/iso\nmount /dev/sr0 /mnt/iso                              # 가상 DVD 드라이브\nmount -o loop,ro /root/Rocky-9.6-x86_64-dvd.iso /mnt/iso   # ISO 파일\nls /mnt/iso                                          # BaseOS  AppStream 이 보여야 함"
      },
      {
        "p": "ISO 는 서버와 같은 메이저 버전(9.x)이어야 합니다. 마이너 버전이 달라도 대체로 설치는 되지만, 이미 깔린 패키지보다 낮은 버전이 의존성으로 걸리면 충돌이 납니다. 가능하면 서버의 /etc/rocky-release 와 같은 ISO 를 씁니다."
      },
      {
        "h": "3. local.repo 만들기"
      },
      {
        "code": "cat > /etc/yum.repos.d/local.repo <<EOF\n[local-baseos]\nname=Local BaseOS\nbaseurl=file:///mnt/iso/BaseOS\nenabled=1\ngpgcheck=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-9\n\n[local-appstream]\nname=Local AppStream\nbaseurl=file:///mnt/iso/AppStream\nenabled=1\ngpgcheck=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-9\nEOF"
      },
      {
        "list": [
          "file:// 뒤에 절대 경로의 / 가 하나 더 붙어 file:/// 가 됩니다",
          "RHEL 9 DVD 는 경로가 같고 키 파일이 RPM-GPG-KEY-redhat-release 입니다",
          "gpgcheck=0 으로 끄면 편하지만, 보안 점검에서 지적받는 항목이라 켜 두는 것이 좋습니다"
        ]
      },
      {
        "h": "4. 인터넷 저장소 끄기"
      },
      {
        "p": "켜 둔 채로 두면 dnf 가 매번 인터넷 미러를 찾다 에러를 내고 멈춥니다. 한 번만 빼고 쓰려면 옵션으로, 계속 쓰려면 꺼 둡니다."
      },
      {
        "code": "dnf --disablerepo=\"*\" --enablerepo=\"local-*\" install -y tcpdump   # 이번만\ndnf config-manager --set-disabled baseos appstream extras          # 계속 (dnf-plugins-core 필요)\n# config-manager 가 없으면 각 .repo 파일의 enabled=1 을 enabled=0 으로\ndnf clean all && dnf repolist"
      },
      {
        "h": "5. 재부팅 뒤에도 유지하기"
      },
      {
        "p": "mount 는 재부팅하면 풀리고, 그 뒤 dnf 는 Curl error (37) 을 냅니다. 계속 쓸 서버라면 fstab 에 남깁니다. ISO 를 빼 둘 수도 있으니 nofail 을 붙여 부팅이 멈추지 않게 합니다."
      },
      {
        "code": "echo \"/dev/sr0  /mnt/iso  iso9660  ro,nofail  0 0\" >> /etc/fstab\n# ISO 파일이면\necho \"/root/Rocky-9.6-x86_64-dvd.iso  /mnt/iso  iso9660  loop,ro,nofail  0 0\" >> /etc/fstab\nfindmnt --verify"
      },
      {
        "h": "6. 여러 대라면 사내 미러 한 대"
      },
      {
        "p": "서버마다 ISO 를 붙이는 대신, 한 대에 ISO 내용을 복사해 httpd 로 내보내면 나머지는 http 로 씁니다. 추가로 받아 온 패키지도 같은 곳에 모아 createrepo_c 로 저장소를 만들면 관리가 한곳으로 모입니다."
      },
      {
        "code": "# 미러 서버 (192.0.2.10)\ndnf install -y httpd\nmkdir -p /var/www/html/repo/9 && cp -a /mnt/iso/{BaseOS,AppStream} /var/www/html/repo/9/\nrestorecon -Rv /var/www/html/repo\nsystemctl enable --now httpd\nfirewall-cmd --permanent --add-service=http && firewall-cmd --reload\n\n# 다른 서버들의 local.repo\nbaseurl=http://192.0.2.10/repo/9/BaseOS\nbaseurl=http://192.0.2.10/repo/9/AppStream"
      },
      {
        "p": "DVD 에 없는 패키지는 같은 버전의 인터넷 되는 VM 에서 dnf download --resolve 로 받아 와 미러의 별도 폴더에 넣고 createrepo_c 를 돌립니다. 이 순서는 실무 절차서 \"폐쇄망에 패키지 넣기\" 에 정리되어 있습니다."
      },
      {
        "h": "직접 해 보기"
      },
      {
        "p": "브라우저 리눅스 셸의 실무 명령 연습 \"ISO 로 로컬 저장소 만들기\" 에서 위 3번까지를 그대로 칠 수 있고, 장애 대응 실전 모드(/incident)의 \"폐쇄망 서버에 패키지 설치가 안 됨\" 은 인터넷이 막힌 상태에서 에러만 보고 직접 저장소를 구성하는 상황입니다."
      }
    ]
  },
  {
    "slug": "hardening-side-effects",
    "title": "보안 점검 조치 뒤에 장애가 나는 곳: 비밀번호 만료, TMOUT, umask, 계정 잠금, su 제한",
    "desc": "취약점 점검 결과대로 설정을 바꾼 뒤 며칠~몇 달 지나 배치가 멈추고 앱이 파일을 못 읽는 일이 생깁니다. 항목별로 무엇이 깨지는지, 적용 전에 확인할 것과 서비스 계정 예외를 남기는 법을 정리했습니다.",
    "date": "2027-01-02",
    "body": [
      {
        "p": "주요정보통신기반시설 기술적 취약점 점검 같은 기준으로 서버를 점검하면 \"비밀번호 최대 사용 기간 90일\", \"세션 타임아웃 600초\", \"umask 022 → 027\", \"로그인 5회 실패 시 잠금\", \"su 는 wheel 그룹만\" 같은 조치 목록이 나옵니다. 하나하나는 맞는 조치인데, 사람 계정을 기준으로 만든 항목을 서버 전체에 그대로 걸면 사람이 아닌 것(배치, 서비스 계정, 자동화 스크립트)이 먼저 깨집니다. 게다가 바로 깨지지 않고 90일 뒤, 다음 재시작 때처럼 늦게 터져서 조치와 장애를 잇기 어렵습니다."
      },
      {
        "p": "아래는 조치 항목별로 실제로 자주 깨지는 곳입니다. 조치 전에 \"이 서버에서 사람이 아닌 계정이 무엇을 하는가\" 를 먼저 적어 두면 대부분 피할 수 있습니다."
      },
      {
        "h": "1. 비밀번호 최대 사용 기간 (PASS_MAX_DAYS 90)"
      },
      {
        "p": "/etc/login.defs 의 PASS_MAX_DAYS 는 새로 만드는 계정에만 적용됩니다. 그래서 조치할 때 기존 계정에도 chage -M 90 을 일괄로 거는데, 이때 cron 을 돌리는 배치 계정이나 앱 실행 계정이 같이 묶입니다. 90일째 되는 날 crond 가 PAM 의 account 단계에서 그 계정을 거부하고, 스크립트는 실행조차 되지 않습니다. 스크립트 로그에는 아무것도 남지 않아 한참 헤맵니다."
      },
      {
        "code": "sudo tail /var/log/cron\n# crond[20402]: (batch) PAM ERROR (Authentication token is no longer valid; new one required)\nsudo grep \"password aged\" /var/log/secure\nsudo chage -l batch              # Password expires 날짜 확인"
      },
      {
        "p": "사람이 로그인하지 않는 서비스 계정은 만료에서 빼고(chage -M 99999), 대신 로그인 자체를 막습니다(셸 /sbin/nologin, passwd -l). 전체 정책(login.defs)은 그대로 둡니다. 일괄 적용 스크립트는 UID 1000 이상이면서 로그인 셸이 있는 사람 계정만 고르게 합니다."
      },
      {
        "code": "# 사람 계정만 90일 적용 (셸이 nologin·false 인 계정과 예외 목록은 제외)\nawk -F: '$3>=1000 && $7!~/(nologin|false)$/ {print $1}' /etc/passwd | grep -vxF -f /root/aging-exempt.txt | xargs -r -n1 sudo chage -M 90\n# 서비스 계정\nsudo chage -M 99999 batch\nsudo usermod -s /sbin/nologin batch   # cron 은 셸과 상관없이 돕니다"
      },
      {
        "h": "2. 세션 타임아웃 (TMOUT)"
      },
      {
        "p": "/etc/profile 에 TMOUT=600 과 readonly TMOUT 을 넣으면 10분 동안 입력이 없는 셸이 끊깁니다. 문제는 사람이 띄워 둔 작업입니다. 대용량 복사·DB 덤프·패치를 터미널에서 직접 돌리다 입력 없이 기다리면 셸이 끊기면서 작업도 같이 죽습니다(HUP). readonly 라서 그 세션에서 풀 수도 없습니다."
      },
      {
        "p": "오래 걸리는 작업은 처음부터 tmux 나 screen 안에서, 또는 nohup·systemd-run 으로 돌립니다. TMOUT 은 대화형 셸만 끊으므로 cron·서비스에는 영향이 없습니다."
      },
      {
        "code": "tmux new -s patch        # 끊겨도 tmux attach -t patch 로 다시 붙음\nsudo systemd-run --unit=bigcopy rsync -a /data/ /backup/data/   # 셸과 무관하게 실행\njournalctl -u bigcopy -f"
      },
      {
        "h": "3. umask 027"
      },
      {
        "p": "umask 를 027 로 바꾸면 새로 만드는 파일이 644 대신 640, 폴더가 755 대신 750 이 됩니다. 같은 그룹이 아닌 계정은 못 읽습니다. 배포 계정이 만든 파일을 nginx(또는 apache)가 읽어야 하거나, 배치가 만든 리포트를 다른 계정이 가져가는 구조라면 다음 배포 때 403 이나 Permission denied 가 납니다. 조치 당일에는 기존 파일이 그대로라 멀쩡해 보입니다."
      },
      {
        "p": "공유가 필요한 폴더는 umask 에 기대지 말고 그룹을 맞춥니다. 폴더에 setgid(chmod g+s)를 걸면 그 안에 만든 파일이 폴더 그룹을 따라가고, 서비스 계정을 그 그룹에 넣습니다. 서비스가 만드는 파일은 unit 파일의 UMask= 로 따로 정할 수 있습니다."
      },
      {
        "code": "sudo chgrp -R web /srv/www && sudo chmod -R g+rX /srv/www\nsudo chmod g+s /srv/www            # 새 파일이 web 그룹을 따라감\nsudo usermod -aG web nginx\n# systemd 서비스만 다르게: [Service] UMask=0022"
      },
      {
        "h": "4. 로그인 실패 잠금 (faillock deny=5)"
      },
      {
        "p": "pam_faillock 으로 5회 실패 시 잠금을 걸면, 비밀번호를 바꾼 뒤 옛 비밀번호를 가진 모니터링 도구나 스크립트가 계속 시도하면서 계정을 잠급니다. 특히 같은 계정을 여러 곳에서 쓰면 사람이 로그인하려는 순간 이미 잠겨 있습니다. root 에는 기본으로 적용되지 않지만 even_deny_root 를 넣었다면 콘솔 로그인까지 막힐 수 있습니다."
      },
      {
        "code": "sudo faillock --user app             # 누가 몇 번 실패했나 (어디서 들어왔는지도 보임)\nsudo faillock --user app --reset\nsudo grep \"authentication failure\" /var/log/secure | tail"
      },
      {
        "p": "잠금이 반복되면 풀기 전에 어디서 실패가 들어오는지부터 찾습니다. 자동화는 비밀번호 대신 SSH 키로 바꾸는 것이 근본 해결입니다."
      },
      {
        "h": "5. su 는 wheel 그룹만 (pam_wheel)"
      },
      {
        "p": "/etc/pam.d/su 의 pam_wheel.so use_uid 주석을 풀면 wheel 그룹이 아닌 계정은 su 를 못 씁니다. 배포 스크립트가 \"su - app -c ...\" 로 앱 계정을 오가던 구조라면 바로 깨집니다. root 에서 su 하는 것은 막히지 않으므로 root 로 도는 cron 은 괜찮고, 일반 계정에서 부르는 것만 실패해서 원인 찾기가 헷갈립니다."
      },
      {
        "p": "계정 전환이 필요한 스크립트는 su 대신 sudoers 에 필요한 명령만 허용하고 sudo -u app 으로 바꿉니다. 누가 무엇을 했는지 로그도 sudo 쪽이 더 잘 남습니다."
      },
      {
        "h": "6. root 원격 접속 금지 (PermitRootLogin no)"
      },
      {
        "p": "원격 root 접속을 막으면 root 로 바로 붙던 백업 솔루션 에이전트, 모니터링, 파일 전송(scp root@...) 작업이 멈춥니다. 조치 전에 sudo grep \"Accepted\" /var/log/secure 로 최근 root 로 들어온 곳이 어디인지 확인하고, 각각 전용 계정과 sudo 규칙으로 옮긴 뒤에 막습니다. 바꾼 뒤에는 지금 접속을 끊지 말고 새 창으로 접속되는지 먼저 봅니다."
      },
      {
        "h": "적용 전 확인 목록"
      },
      {
        "list": [
          "사람이 아닌 계정 목록: cron(crontab -l -u 계정, /etc/cron.d), systemd 서비스의 User=, 원격에서 들어오는 자동화(secure 로그의 Accepted).",
          "각 계정이 비밀번호로 인증하는지, 키인지, 로그인 없이 도는지.",
          "공유 폴더와 그 폴더를 읽는 다른 계정(웹 서버, 수집 배치).",
          "오래 걸리는 수작업(패치, 이관)이 터미널에 직접 걸려 있는지.",
          "예외 계정과 사유를 점검 보고서에 적어 둡니다. 다음 점검자가 같은 항목을 \"미조치\" 로 다시 잡아 일괄 적용하는 일이 흔합니다."
        ]
      },
      {
        "h": "직접 해 보기"
      },
      {
        "p": "브라우저 리눅스 셸의 장애 대응 실전 모드(/incident)에 \"보안 점검 뒤 야간 배치가 안 돎\"(비밀번호 만료), \"잠긴 계정\"(faillock), \"필요한 명령만 sudo 허용\" 상황이 있습니다. 로그에서 원인을 찾고, 전체 정책은 지키면서 서비스 계정만 예외로 두는 순서를 그대로 연습할 수 있습니다."
      }
    ]
  },
];
