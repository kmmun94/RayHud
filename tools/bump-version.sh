#!/bin/sh
# 새 버전 표시를 version.txt, index.html, conn-test.html, 모든 모듈 import 주소에 함께 넣음.
# 처음 열 때 불러오는 화면 파일은 app.js가 자기 버전을 주소에 붙임.
# 안경이 옛 파일을 캐시에서 쓰지 않도록, 앱 파일을 바꿔 올릴 때마다 실행.
# 사용: tools/bump-version.sh [버전]   (생략하면 한국 시각의 월-일-시분)
# 앱은 번호로 앞뒤를 가리므로 어디서 올려도 같은 시간대여야 함. Git Bash는 Asia/Seoul을 몰라 KST-9(UTC보다 9시간 빠름)로 씀
set -eu
cd "$(dirname "$0")/.."
ver="${1:-$(TZ=KST-9 date +%m-%d-%H%M)}"
case "$ver" in *[!A-Za-z0-9._-]*) echo "버전에는 영문·숫자·. _ - 만 사용" >&2; exit 1 ;; esac
printf '%s\n' "$ver" > version.txt
sed -i.bak -E "s#(src=\"app\.js)(\?v=[^\"]*)?\"#\1?v=$ver\"#; s#(href=\"style\.css)(\?v=[^\"]*)?\"#\1?v=$ver\"#" index.html
sed -i.bak -E "s#((src|href)=\"(conn-test|style)\.(js|css))(\?v=[^\"]*)?\"#\1?v=$ver\"#" conn-test.html
for f in *.js pages/*.js; do
  sed -i.bak -E "s#(from '\.{1,2}/[^'?]+\.js)(\?v=[^']*)?'#\1?v=$ver'#g" "$f"
done
find . -name '*.bak' -not -path './.git/*' -delete
echo "버전 $ver"
