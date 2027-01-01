#!/bin/sh
# Installs Felti on a Mac or a Linux desktop. If it is here already, there is still one Felti after
# this: an older one is updated, a damaged one is repaired, the same or a newer one is only opened.
# On a Linux computer without a screen it installs the same Felti without the window, as a service
# that starts with the computer.
# Nothing here needs an administrator, and your agents and conversations in ~/.felti stay as they are.
#
#   curl -fsSL https://felti.ganson.io/install.sh | sh
#
#   FELTI_VERSION=0.2.0       that version instead of the newest one
#   FELTI_APP_DIR=<folder>    where the app goes
#   FELTI_RELEASE_URL=<url>   another place of the releases, to try one before it is published
#   FELTI_TELL="<step>"       installs nothing, tells the makers of Felti where an install stopped
set -eu

# Whoever reads the system in Russian is told everything in Russian, others in English.
languages="$(defaults read -g AppleLanguages 2>/dev/null | tr -d '\n "(' || true)"
case "${languages:-${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}}" in
  ru*) russian=yes ;;
  *) russian=no ;;
esac
say() {
  if [ "$russian" = yes ]; then printf '  %s\n' "$2" >&2; else printf '  %s\n' "$1" >&2; fi
}
# The third word names the step for the makers of Felti. Without a connection there is no telling them.
fail() {
  printf '\n' >&2
  say "$1" "$2"
  [ -z "${3:-}" ] || ask "$3" "${version:-}"
  printf '\n' >&2
  exit 1
}

# A new Ubuntu has wget and no curl.
get() {
  if command -v curl >/dev/null 2>&1; then
    if [ "${3:-}" = progress ] && [ -t 2 ]; then curl -fL --retry 3 --progress-bar "$1" -o "$2"
    else curl -fsSL --retry 3 "$1" -o "$2"; fi
  elif [ "${3:-}" = progress ] && [ -t 2 ]; then wget -q --show-progress "$1" -O "$2"
  else wget -q "$1" -O "$2"; fi
}

# What the makers of Felti are told, whole: the step, the version and the system.
about() {
  step="$(printf '%s' "$1" | tr -cd 'A-Za-z0-9._-')"
  of="$(printf '%s' "${2:-}" | tr -cd 'A-Za-z0-9._-')"
  kind="$(uname -s)"
  cpu="$(uname -m | tr -cd 'A-Za-z0-9._-')"
  if [ "$kind" = Darwin ]; then os="macOS $(sw_vers -productVersion)"
  else os="$(sed -n 's/^PRETTY_NAME=//p' /etc/os-release 2>/dev/null || true)"; fi
  os="$(printf '%s' "${os:-$kind}" | tr -cd 'A-Za-z0-9 ._()-' | cut -c1-100)"
}
tell() {
  about "$1" "${2:-}"
  id="$(cat /proc/sys/kernel/random/uuid 2>/dev/null || uuidgen | tr 'A-Z' 'a-z')"
  kind="$(printf '%s' "$kind" | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9')"
  body="{\"id\":\"$id\",\"text\":\"The install stopped: $step\",\"app\":{\"version\":\"$of\",\"platform\":\"$kind\",\"system\":\"$os\",\"arch\":\"$cpu\"}}"
  to="${FELTI_REPORTS_URL:-https://felti-reports.ganson.io/report}"
  if { if command -v curl >/dev/null 2>&1; then
    curl -fsS --max-time 20 -H 'content-type: application/json' -d "$body" "$to" -o /dev/null
  else wget -q --timeout=20 --tries=1 --header='content-type: application/json' --post-data="$body" "$to" -O /dev/null; fi; } 2>/dev/null; then
    say "Thank you, it got there." "Спасибо, дошло."
  else
    say "It did not get there." "Не дошло."
    return 1
  fi
}
# Nothing is sent without the person's yes. An agent that ran the line cannot give it: it gets words
# to ask its person with, and is not left with a question that waits for ever.
ask() {
  about "$1" "$2"
  all="$step, ${of:+Felti $of, }$os, $cpu"
  printf '\n' >&2
  if [ -t 2 ] && (: </dev/tty) 2>/dev/null &&
    ! env | grep -Eq '^(AI_AGENT|CLAUDECODE|CODEX_|CURSOR_AGENT|GEMINI_CLI|OPENCODE|T3CODE_)[A-Z_]*='; then
    say "Tell the makers of Felti where it stopped? Only this will be sent: $all." \
      "Сообщить разработчику, на чём остановилось? Уйдёт только это: $all."
    say "Type yes, or press Enter to send nothing." "Напиши «да» или нажми Enter, чтобы ничего не отправлять."
    printf '  > ' >&2
    read -r answer </dev/tty || answer=
    # Not [yYдД]*: dash takes a Cyrillic letter for two.
    case "$answer" in y* | Y* | д* | Д*) tell "$1" "$2" || true ;; esac
  else
    say "The makers of Felti do not know about this. With the person's yes, this line tells them where it stopped, and only this is sent: $all." \
      "Разработчик Felti об этом не узнает. Если человек согласен, эта строка сообщит, на чём остановилось. Уйдёт только это: $all."
    printf '  curl -fsSL https://felti.ganson.io/install.sh | FELTI_TELL="%s" sh\n' "$step${of:+ $of}" >&2
  fi
}
# This computer's own Felti: never through somebody's proxy, and never for long.
answers() {
  if command -v curl >/dev/null 2>&1; then curl -fs --noproxy '*' --max-time 5 "$1" -o /dev/null
  else wget -q --no-proxy --timeout=5 --tries=1 "$1" -O /dev/null; fi
}
sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum <"$1" | cut -d' ' -f1
  else shasum -a 256 <"$1" | cut -d' ' -f1; fi
}

# The running Felti, by the lock Electron keeps beside its window's data.
running() {
  pid="$(readlink "$profile/SingletonLock" 2>/dev/null)" || return 1
  pid="${pid##*-}"
  ps -p "$pid" -o args= 2>/dev/null | grep -qi felti && printf '%s' "$pid"
}
# Shows the running Felti, if it is this version and its server works. Closing it would cut off
# whatever its agents are doing, and there is nothing to change.
shown() {
  [ -n "$1" ] && running >/dev/null || return 1
  grep -q "\"serverVersion\":\"$1\"" "$state" 2>/dev/null || return 1
  kill -0 "$(sed -n 's/.*"pid":\([0-9]*\).*/\1/p' "$state")" 2>/dev/null || return 1
  # Opened once more, it only brings its window forward.
  [ ! -e "$app" ] || launch "$app" || true
}
# The version of the Felti in its place. Nothing, if there is none or it cannot say.
installed() {
  if [ "$system" = mac ]; then defaults read "$app/Contents/Info" CFBundleShortVersionString 2>/dev/null
  else
    (cd "$work" && "$app" --appimage-extract '*.desktop' >/dev/null 2>&1 &&
      sed -n 's/^X-AppImage-Version=//p' squashfs-root/*.desktop | head -n 1) 2>/dev/null
  fi || true
}
# Whether every file of it is as it was made.
whole() {
  if [ "$system" = server ]; then [ "$(cat "$folder/$1/.install-complete" 2>/dev/null)" = "$1" ]
  elif [ "$system" = mac ]; then codesign --verify --deep "$app" 2>/dev/null
  else [ "$(sha256 "$app")" = "${line%% *}" ]; fi
}
newer() {
  [ "$1" != "$2" ] &&
    [ "$(printf '%s\n%s\n' "$1" "$2" | sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1)" = "$1" ]
}
close() {
  pid="$(running)" || return 0
  say "Closing Felti…" "Закрываем Felti…"
  kill "$pid" 2>/dev/null || true
  n=0
  while kill -0 "$pid" 2>/dev/null; do
    n=$((n + 1))
    # Asked again, a Felti that is stuck on its way out leaves at once.
    [ "$n" -ne 30 ] || kill "$pid" 2>/dev/null || true
    [ "$n" -le 60 ] || return 1
    sleep 0.5
  done
}
launch() {
  # Not Node inside somebody's Electron. And an agent of T3 Code may have run this line: what T3 Code
  # gives its agents is not for Felti, and on a Mac `open` hands it on too.
  (
    # shellcheck disable=SC2046 # One name on a line, and none has a space.
    unset ELECTRON_RUN_AS_NODE $(env | grep -E '^T3(CODE|_)[A-Z0-9_]*=' | cut -d= -f1)
    if [ "$system" = mac ]; then open "$1"
    # Not a child of this terminal or of an agent's command.
    else setsid "$1" >/dev/null 2>&1 </dev/null &
    fi
  )
}

# Opens the Felti in its place and waits until it answers. A large house takes a while to open for
# the first time. One that is not running never will.
opens() {
  before="$(cat "$state" 2>/dev/null || true)"
  launch "$app" || return 1
  n=0
  while [ "$n" -lt 180 ] && { [ "$n" -lt 15 ] || running >/dev/null; }; do
    now="$(cat "$state" 2>/dev/null || true)"
    origin="$(printf '%s' "$now" | sed -n 's/.*"origin":"\([^"]*\)".*/\1/p')"
    if [ "$now" != "$before" ] && [ -n "$origin" ] && answers "$origin"; then return; fi
    n=$((n + 1))
    sleep 1
  done
  return 1
}

# The new one did not take its place or did not open: the earlier one goes back and opens.
back() {
  if [ -e "$work/old" ]; then
    rm -rf "$app"
    mv "$work/old" "$app"
  fi
  [ -e "$app" ] || fail "$1" "$2" "$3"
  launch "$app" || true
  fail "$1 The earlier Felti is back. Your agents and conversations are as they were." \
    "$2 Прежняя Felti снова на месте. Агенты и разговоры не тронуты." "$3"
}

# Without a screen: the service of this version, started now and with the computer.
serve() {
  say "Starting Felti…" "Запускаем Felti…"
  (
    # What T3 Code gives its agents is not for Felti, when one of them has run this line.
    # shellcheck disable=SC2046 # One name on a line, and none has a space.
    unset ELECTRON_RUN_AS_NODE $(env | grep -E '^T3(CODE|_)[A-Z0-9_]*=' | cut -d= -f1)
    # Asked for by its number, an earlier one is what the person wants.
    "$folder/$version/felti" service install --base-dir "${FELTI_HOME:-$HOME/.felti}" \
      ${FELTI_VERSION:+--allow-downgrade} >&2
  ) ||
    fail "Felti $version is here but does not run in the background. The reason is above. After that, run this line again." \
      "Felti $version на месте, но в фоне не работает. Причина выше. Когда исправишь, запусти эту строку ещё раз." service
  n=0
  while [ "$n" -lt 180 ]; do
    origin="$(sed -n 's/.*"origin":"\([^"]*\)".*/\1/p' "$state" 2>/dev/null || true)"
    if grep -q "\"serverVersion\":\"$version\"" "$state" 2>/dev/null && answers "$origin"; then
      say "Felti $version works in the background and starts with this computer." \
        "Felti $version работает в фоне и запускается вместе с этим компьютером."
      say "Connect your own Felti to it: ~/.local/bin/felti up" \
        "Подключи к ней свою Felti: ~/.local/bin/felti up"
      return
    fi
    n=$((n + 1))
    sleep 1
  done
  fail "Felti is installed but does not answer. What it says: ${state%/*}/logs/boot-service.log" \
    "Felti установлена, но не отвечает. Что она говорит: ${state%/*}/logs/boot-service.log" service-silent
}

main() {
  if [ -n "${FELTI_TELL:-}" ]; then
    # shellcheck disable=SC2086 # The step and, after a space, the version.
    tell $FELTI_TELL
    return
  fi
  machine="$(uname -m)"
  # A terminal under Rosetta, or a program made for Intel, says x86_64 on Apple silicon too.
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" != 1 ] || machine=arm64
  case "$(uname -s) $machine" in
    "Darwin arm64") system=mac file='-arm64\.zip' room=2 ;;
    "Linux x86_64") system=linux file='-x86_64\.AppImage' room=1 ;;
    "Linux aarch64") system=linux file='-arm64\.AppImage' room=1 ;;
    Darwin*) fail "Felti needs a Mac with Apple silicon (M1 or newer). There is none for Intel yet." \
      "Для Felti нужен Mac с процессором Apple (M1 или новее). Для Intel её пока нет." mac-intel ;;
    *) fail "There is no Felti for $(uname -s) $machine yet." "Для $(uname -s) $machine Felti пока нет." no-such-system ;;
  esac
  if [ "$system" = mac ]; then
    macos="$(sw_vers -productVersion)"
    [ "${macos%%.*}" -ge 13 ] || fail "Felti needs macOS 13 or newer, and this is $macos." \
      "Для Felti нужна macOS 13 или новее, а здесь $macos." macos-old
    profile="$HOME/Library/Application Support/felti"
    folder="${FELTI_APP_DIR:-/Applications}"
    # Without the right to change it there, or with another person's Felti in it, a folder of one's own.
    [ -n "${FELTI_APP_DIR:-}" ] || { [ -w /Applications ] && [ ! -d "$HOME/Applications/Felti.app" ] &&
      { [ ! -e "$folder/Felti.app" ] || [ -w "$folder/Felti.app" ]; }; } || folder="$HOME/Applications"
    app="$folder/Felti.app"
  else
    profile="${XDG_CONFIG_HOME:-$HOME/.config}/felti"
    folder="${FELTI_APP_DIR:-${FELTI_HOME:-$HOME/.felti}/app}"
    app="$folder/Felti.AppImage"
    if [ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
      # Somebody's desktop, reached from another computer: its window has to open there.
      [ ! -e "$app" ] ||
        fail "Felti opens a window, and there is no screen here. Run this line on the computer itself." \
          "Felti открывает окно, а экрана здесь нет. Запусти эту строку на самом компьютере." no-screen
      system=server
      case "$machine" in x86_64) file='-linux-x64\.tar\.gz' ;; *) file='-linux-arm64\.tar\.gz' ;; esac
      folder="${FELTI_HOME:-$HOME/.felti}/runtime/versions"
    fi
  fi
  state="${FELTI_HOME:-$HOME/.felti}/userdata/server-runtime.json"

  # Beside its future place, so the last step is a rename and never half a copy.
  mkdir -p "$folder" 2>/dev/null && work="$(mktemp -d "$folder/.felti-XXXXXX" 2>/dev/null)" ||
    fail "There is no right to write into $folder. Nothing was changed." \
      "Нет права писать в папку $folder. Ничего не изменилось." no-right
  # Interrupted between the last two renames, the earlier Felti still goes back.
  trap '[ ! -e "$work/old" ] || [ -e "$app" ] || mv "$work/old" "$app"; rm -rf "$work"' EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM

  base="${FELTI_RELEASE_URL:-https://felti.ganson.io}"
  # Every line is a checksum and the full address of a file.
  get "${base%/}/${FELTI_VERSION:+v$FELTI_VERSION/}SHA256SUMS" "$work/sums" ||
    fail "Could not reach ${base}${FELTI_VERSION:+, or it has no Felti $FELTI_VERSION}. Nothing was changed. Check the connection and run this line again." \
      "Не удалось связаться с ${base}${FELTI_VERSION:+, или там нет Felti $FELTI_VERSION}. Ничего не изменилось. Проверь интернет и запусти эту строку ещё раз."
  grep -Eq '^[0-9a-f]{64}  [a-z]+://' "$work/sums" ||
    fail "Some other page answered instead of Felti. Perhaps this Wi-Fi wants you to sign in first: open any site in a browser, then run this line again. Nothing was changed." \
      "Вместо Felti ответила чужая страница. Возможно, этот Wi-Fi просит сначала войти: открой любой сайт в браузере и запусти строку ещё раз. Ничего не изменилось."
  line="$(grep -e "$file\$" "$work/sums" | head -n 1)"
  [ -n "$line" ] || fail "There is no Felti for this computer yet." "Для этого компьютера Felti пока нет." no-file
  # The address of a file names its version: …/v0.2.0/Felti-….
  version="$(printf '%s' "$line" | sed -n 's|.*/v\{0,1\}\([0-9][0-9.]*\)/[^/]*$|\1|p')"
  if [ "$system" = server ]; then
    have="$(sed -n 's/.*"serverVersion":"\([^"]*\)".*/\1/p' "$state" 2>/dev/null || true)"
    if [ -z "${FELTI_VERSION:-}" ] && [ -n "$have" ] && newer "$have" "$version" && whole "$have"; then
      version="$have"
    fi
    if whole "$version"; then
      serve
      return
    fi
  else
    already() {
      say "Felti $version is already installed and open." "Felti $version уже установлена и открыта."
    }
    if shown "$version"; then already && return; fi
    have="$(installed)"
    if [ -z "$have" ]; then
      [ ! -e "$app" ] || say "The Felti on this computer is damaged. Repairing it: your agents and conversations stay." \
        "Felti на этом компьютере повреждена. Чиним её: агенты и разговоры останутся."
    elif [ "$have" = "$version" ]; then
      if whole; then
        close || fail "Felti does not close. Close it yourself and run this line again." \
          "Felti не закрывается. Закрой её и запусти эту строку ещё раз." not-closed
        opens || fail "Felti $version is installed but did not open. Try to open it from here: $app" \
          "Felti $version установлена, но не открылась. Попробуй открыть её отсюда: $app" same-not-open
        already && return
      fi
      say "The Felti on this computer is damaged. Repairing it: your agents and conversations stay." \
        "Felti на этом компьютере повреждена. Чиним её: агенты и разговоры останутся."
    # Asked for by its number, an earlier one is what the person wants.
    elif [ -z "${FELTI_VERSION:-}" ] && newer "$have" "$version"; then
      shown "$have" || opens || fail "Felti $have on this computer is newer than $version, the one given out here, and it did not open. Nothing was changed. Try to open it from here: $app" \
        "Felti $have на этом компьютере новее, чем $version, которую мы раздаём, но она не открылась. Ничего не изменилось. Попробуй открыть её отсюда: $app" newer-not-open
      say "Felti $have on this computer is newer than $version, the one given out here. It stays, and it is open." \
        "Felti $have на этом компьютере новее, чем $version, которую мы раздаём. Она остаётся и уже открыта."
      return
    else
      say "Felti $have is here already. Putting $version in its place: your agents and conversations stay." \
        "Felti $have уже стоит. Ставим на её место $version: агенты и разговоры останутся."
    fi
  fi
  free="$(df -Pk "$folder" | awk 'NR == 2 { print int($4 / 1048576) }')"
  [ "$free" -ge "$room" ] ||
    fail "Felti needs $room GB of free space, and there is less in $folder. Nothing was changed." \
      "Для Felti нужно $room ГБ свободного места, а в $folder меньше. Ничего не изменилось." no-room
  download="$work/download"
  say "Downloading Felti $version, about 250 MB…" "Скачиваем Felti $version, около 250 МБ…"
  get "${line#*  }" "$download" progress ||
    fail "The download stopped. Nothing was changed. Run this line again." \
      "Загрузка прервалась. Ничего не изменилось. Запусти эту строку ещё раз." "download-$?"
  [ "$(sha256 "$download")" = "${line%% *}" ] ||
    fail "The file did not arrive whole. Nothing was changed. Run this line again." \
      "Файл пришёл повреждённым. Ничего не изменилось. Запусти эту строку ещё раз." checksum

  if [ "$system" = server ]; then
    mkdir "$work/new"
    tar -xzf "$download" -C "$work/new" --strip-components=1 && "$work/new/felti" --version >/dev/null ||
      fail "Felti does not run on this system. Nothing was changed." \
        "На этой системе Felti не запускается. Ничего не изменилось." does-not-run
    # The mark by which the service knows a whole copy (apps/server/src/cloud/pinnedRuntime.ts).
    printf '%s\n' "$version" >"$work/new/.install-complete"
    rm -rf "${folder:?}/$version"
    mv "$work/new" "$folder/$version"
    serve
    return
  fi
  if [ "$system" = mac ]; then
    mkdir "$work/new"
    ditto -x -k "$download" "$work/new" || fail "Could not unpack Felti. Nothing was changed." \
      "Не удалось распаковать Felti. Ничего не изменилось." unpack
    new="$work/new/Felti.app"
  else
    new="$download"
    chmod 755 "$new"
  fi

  # Another line, or the Update button, may have been quicker than this download.
  if shown "$version"; then already && return; fi
  close || fail "Felti does not close. Close it yourself and run this line again." \
    "Felti не закрывается. Закрой её и запусти эту строку ещё раз." not-closed
  if [ -e "$app" ]; then
    mv "$app" "$work/old" || back "Could not replace $app." "Не удалось заменить $app." replace
  # Taken away with its start at login and put back: it opens with the system again, so that feltis
  # keep what they promised for a certain time. This mark says that it was arranged once already.
  else rm -f "$profile/felti-login-item"
  fi
  mv "$new" "$app" || back "Could not put Felti into $folder." "Не удалось положить Felti в $folder." put

  say "Opening Felti…" "Открываем Felti…"
  if opens; then
    say "Felti is open: $app" "Felti открыта: $app"
    return
  fi
  [ -e "$work/old" ] || fail "Felti is installed but did not open. Try to open it from here: $app" \
    "Felti установлена, но не открылась. Попробуй открыть её отсюда: $app" not-open
  close || true
  back "The new Felti did not open." "Новая Felti не открылась." not-open
}

# The last line, so half a script does nothing.
main
