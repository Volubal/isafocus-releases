#!/bin/bash
#
# ISAFocus on macOS, from one line in the Terminal:
#
#   curl -fsSL https://volubal.github.io/isafocus-releases/install.sh | bash
#
# Installs the latest version, or updates the copy already there, then opens
# it. Downloaded with curl it carries no quarantine, so macOS opens it without
# asking for anything in Réglages. It goes where the copy already is, else in
# /Applications, else, when this account may not write there (no admin
# rights, a school Mac), in ~/Applications. Never sudo nor a password: the app
# then updates itself.
#
# Nothing runs until the whole script has arrived: main is called on the last
# line, so a cut download does nothing.
#
# For tests: ISAFOCUS_INSTALL_DIRS="/a/folder:/another" installs in the first
# that accepts it, without looking for, quitting or ejecting other copies;
# ISAFOCUS_NO_OPEN=1 does not open it.

REPO="Volubal/isafocus-releases"
PAGE="https://volubal.github.io/isafocus-releases/"
MANIFEST="https://github.com/$REPO/releases/latest/download/update.json"
BUNDLE_ID="fr.isafocus.app"
APP="ISAFocus.app"
EXECUTABLE="Contents/MacOS/isafocus"
MIN_MACOS=13
# The archive, the unpacked app and some room.
NEEDED_MB=300

# Stopped and removed on the way out, whatever happens.
WORK=""
STAGED=""
DOWNLOAD=""
BUSY=""

# ── Output ───────────────────────────────────────────────────────────────────

if [ -t 1 ]; then
  BOLD=$'\033[1m' DIM=$'\033[2m' RESET=$'\033[0m'
  BRAND=$'\033[38;5;99m' GREEN=$'\033[38;5;35m' RED=$'\033[38;5;167m'
  CLEAR=$'\r\033[K'
  TTY=1
else
  BOLD="" DIM="" RESET="" BRAND="" GREEN="" RED="" CLEAR="" TTY=""
fi
FRAMES=(⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏)

show_cursor() { [ -n "$TTY" ] && printf '\033[?25h'; }
hide_cursor() { [ -n "$TTY" ] && printf '\033[?25l'; }
done_line() { printf '%s  %s✓%s %s\n' "$CLEAR" "$GREEN" "$RESET" "$1"; }
note_line() { printf '    %s%s%s\n' "$DIM" "$1" "$RESET"; }

# Stops with what went wrong and what to do.
fail() {
  printf '%s  %s✗ %s%s\n' "$CLEAR" "$RED$BOLD" "$1" "$RESET"
  [ -n "${2:-}" ] && printf '    %s\n' "$2"
  [ -n "${3:-}" ] && note_line "$3"
  printf '\n'
  exit 1
}

# A turning line while the command runs, its errors told our way; the next line replaces it.
spin() {
  local label=$1 pid i=0
  shift
  if [ -z "$TTY" ]; then
    "$@" 2>/dev/null
    return
  fi
  "$@" 2>/dev/null &
  pid=$!
  BUSY=$pid
  hide_cursor
  while kill -0 "$pid" 2>/dev/null; do
    printf '%s  %s%s%s %s' "$CLEAR" "$BRAND" "${FRAMES[i++ % 10]}" "$RESET" "$label"
    sleep 0.08
  done
  show_cursor
  wait "$pid"
  set -- $?
  BUSY=""
  return "$1"
}

# 12345678 bytes → « 12,3 ».
megabytes() {
  local tenths=$((($1 + 50000) / 100000))
  printf '%d,%d' $((tenths / 10)) $((tenths % 10))
}

repeat() {
  local out="" n=$2
  while [ "$n" -gt 0 ]; do
    out="$out$1"
    n=$((n - 1))
  done
  printf '%s' "$out"
}

bar() {
  local got=$1 total=$2 width=$3 percent filled
  percent=$((got * 100 / total))
  [ "$percent" -gt 100 ] && percent=100
  filled=$((percent * width / 100))
  printf '%s  %s↓%s Téléchargement  %s%s%s%s%s  %3d %%  %s%s / %s Mo%s' "$CLEAR" "$BRAND" "$RESET" \
    "$BRAND" "$(repeat █ "$filled")" "$DIM" "$(repeat ░ $((width - filled)))" "$RESET" \
    "$percent" "$DIM" "$(megabytes "$got")" "$(megabytes "$total")" "$RESET"
}

# ── This Mac ─────────────────────────────────────────────────────────────────

# A folder as Finder names it.
pretty() {
  case $1 in
    /Applications) printf 'Applications' ;;
    "$HOME/Applications") printf 'le dossier Applications de ton compte' ;;
    "$HOME/Downloads") printf 'Téléchargements' ;;
    "$HOME/Desktop") printf 'le Bureau' ;;
    "$HOME"/*) printf '~%s' "${1#"$HOME"}" ;;
    *) printf '%s' "$1" ;;
  esac
}

version_of() {
  /usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$1/Contents/Info.plist" 2>/dev/null
}

# A folder this account can really write in: on a managed Mac the permissions shown may lie.
writable() {
  local probe
  [ -d "$1" ] || mkdir -p "$1" 2>/dev/null || return 1
  probe=$(mktemp "$1/.isafocus.XXXXXX" 2>/dev/null) || return 1
  rm -f "$probe"
}

# An app this account can swap: its folder and itself are its own.
replaceable() {
  writable "$(dirname "$1")" && [ -w "$1" ] && [ -O "$1" ]
}

# The bundles of the running ISAFocus, if any.
running_paths() {
  ps -axo comm= | sed -n "s|/$EXECUTABLE\$||p" | grep "/$APP\$"
}

running() { pgrep -f "/$APP/$EXECUTABLE" >/dev/null 2>&1; }

# This Mac's copies, the running one first, without disk images, the trash or build folders.
copies() {
  {
    running_paths
    printf '%s\n' "/Applications/$APP" "$HOME/Applications/$APP"
    mdfind "kMDItemCFBundleIdentifier == '$BUNDLE_ID'" 2>/dev/null
  } | awk '!seen[$0]++' | while IFS= read -r path; do
    case $path in
      /Volumes/* | /private/* | /var/* | */AppTranslocation/* | */.Trash/* | */target/* | */node_modules/* | */Library/*) continue ;;
    esac
    case ${path##*/} in .*) continue ;; esac
    [ -d "$path/Contents" ] && printf '%s\n' "$path"
  done
}

# Like ⌘Q, then more firmly if it does not answer.
quit_app() {
  local waited=0 asking
  osascript -e "quit app id \"$BUNDLE_ID\"" >/dev/null 2>&1 &
  asking=$!
  while running && [ "$waited" -lt 80 ]; do
    sleep 0.1
    waited=$((waited + 1))
  done
  kill "$asking" 2>/dev/null
  if running; then
    pkill -f "/$APP/$EXECUTABLE"
    sleep 1
    running && pkill -9 -f "/$APP/$EXECUTABLE" && sleep 0.5
  fi
  ! running
}

cleanup() {
  local pid
  for pid in $DOWNLOAD $BUSY; do
    kill "$pid" 2>/dev/null
    wait "$pid" 2>/dev/null
  done
  [ -n "$STAGED" ] && rm -rf "$STAGED"
  [ -n "$WORK" ] && rm -rf "$WORK"
  show_cursor
}

interrupted() {
  printf '%s\n  %sInstallation annulée.%s\n\n' "$CLEAR" "$DIM" "$RESET"
  exit 130
}

# ── Installation ─────────────────────────────────────────────────────────────

main() {
  trap cleanup EXIT
  trap interrupted INT TERM

  printf '\n  %s%sISAFocus%s\n  %sInstallation sur ce Mac%s\n\n' "$BOLD" "$BRAND" "$RESET" "$DIM" "$RESET"

  # The right system, without sudo.
  [ "$(uname -s)" = Darwin ] || fail "Cette ligne est pour macOS." "Pour Windows ou Linux : $PAGE"
  [ "$(id -u)" -ne 0 ] || fail "Pas besoin de « sudo »." "Recolle la ligne sans « sudo » devant."
  local macos major
  macos=$(sw_vers -productVersion)
  major=${macos%%.*}
  [ "$major" -ge "$MIN_MACOS" ] ||
    fail "ISAFocus demande macOS $MIN_MACOS ou plus récent." "Ce Mac a macOS $macos : menu  › Réglages Système › Mise à jour de logiciels."
  done_line "macOS $macos"

  # The latest published version, from the file the app's own updates read.
  WORK=$(mktemp -d "${TMPDIR:-/tmp}/isafocus.XXXXXX") || fail "Impossible de préparer l’installation." "Redémarre le Mac, puis recolle la ligne."
  spin "Recherche de la dernière version" \
    curl -fsSL --retry 2 --connect-timeout 15 --max-time 60 -o "$WORK/update.json" "$MANIFEST" ||
    fail "Impossible de joindre GitHub." "Vérifie ta connexion à Internet, puis recolle la ligne." "Sinon, télécharge ISAFocus sur $PAGE"
  local platform latest url size
  [ "$(uname -m)" = arm64 ] && platform=darwin-aarch64 || platform=darwin-x86_64
  latest=$(plutil -extract version raw -o - "$WORK/update.json" 2>/dev/null)
  url=$(plutil -extract "platforms.$platform.url" raw -o - "$WORK/update.json" 2>/dev/null)
  size=$(plutil -extract "platforms.$platform.size" raw -o - "$WORK/update.json" 2>/dev/null)
  [ -n "$url" ] || url=$(grep -o 'https://[^"]*\.app\.tar\.gz' "$WORK/update.json" | head -n 1)
  [ -n "$latest" ] && [ -n "$url" ] || fail "Aucune version pour Mac n’est encore publiée." "Réessaie un peu plus tard : $PAGE"
  case $size in '' | *[!0-9]*) size=0 ;; esac
  done_line "Dernière version : $latest"

  # Where: in place of the copy already there, else Applications, else the account's own.
  local target="" dir="" path candidates others="" locked=""
  if [ -n "${ISAFOCUS_INSTALL_DIRS:-}" ]; then
    candidates=$ISAFOCUS_INSTALL_DIRS
  else
    candidates="/Applications:$HOME/Applications"
    while IFS= read -r path; do
      case $path in
        "$HOME/Downloads/"* | "$HOME/Desktop/"*) others="$others$path"$'\n' ;;
        *)
          if [ -n "$target" ]; then
            others="$others$path"$'\n'
          elif replaceable "$path"; then
            target=$path
          else
            locked="$locked$path"$'\n'
          fi
          ;;
      esac
    done < <(copies)
  fi
  if [ -z "$target" ]; then
    local IFS=:
    for path in $candidates; do
      if writable "$path" && { [ ! -e "$path/$APP" ] || replaceable "$path/$APP"; }; then
        target="$path/$APP"
        break
      fi
    done
    unset IFS
    [ -n "$target" ] || fail "Ce Mac ne laisse installer ISAFocus nulle part." "Demande à la personne qui gère ce Mac, ou télécharge ISAFocus sur $PAGE"
  fi
  dir=$(dirname "$target")
  local previous="" installed=""
  [ -e "$target" ] && previous=$(version_of "$target")

  if [ -n "$previous" ] && [ "$previous" = "$latest" ]; then
    # Up to date: maybe still to unblock, when it came from the disk image.
    xattr -dr com.apple.quarantine "$target" 2>/dev/null
    done_line "ISAFocus $latest est déjà dans $(pretty "$dir")"
    # Another copy running would get the opening instead.
    if [ -z "${ISAFOCUS_INSTALL_DIRS:-}" ] && running && ! running_paths | grep -qxF "$target"; then
      spin "Fermeture de l’autre copie d’ISAFocus" quit_app
    fi
  else
    local free_kb
    free_kb=$(df -Pk "$dir" | awk 'NR == 2 { print $4 }')
    [ "${free_kb:-0}" -ge $((NEEDED_MB * 1024)) ] ||
      fail "Il manque de la place sur ce Mac." "Libère au moins $NEEDED_MB Mo (Corbeille, Téléchargements), puis recolle la ligne."

    # The download, with its bar.
    local archive="$WORK/ISAFocus.app.tar.gz" status got
    curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 -o "$archive" "$url" 2>/dev/null &
    DOWNLOAD=$!
    if [ -n "$TTY" ] && [ "$size" -gt 0 ]; then
      local columns width i=0
      columns=$(tput cols 2>/dev/null || echo 80)
      width=$((columns - 52))
      [ "$width" -gt 24 ] && width=24
      [ "$width" -lt 6 ] && width=6
      hide_cursor
      while kill -0 "$DOWNLOAD" 2>/dev/null; do
        bar "$(stat -f %z "$archive" 2>/dev/null || echo 0)" "$size" "$width"
        sleep 0.1
      done
      show_cursor
    elif [ -n "$TTY" ]; then
      hide_cursor
      while kill -0 "$DOWNLOAD" 2>/dev/null; do
        printf '%s  %s%s%s Téléchargement' "$CLEAR" "$BRAND" "${FRAMES[i++ % 10]}" "$RESET"
        sleep 0.08
      done
      show_cursor
    fi
    wait "$DOWNLOAD"
    status=$?
    DOWNLOAD=""
    [ "$status" -eq 0 ] || fail "Le téléchargement s’est interrompu." "Vérifie ta connexion à Internet, puis recolle la ligne."
    got=$(stat -f %z "$archive")
    [ "$size" -eq 0 ] || [ "$got" -eq "$size" ] || fail "Le téléchargement est incomplet." "Recolle la ligne pour réessayer."
    done_line "Téléchargée ($(megabytes "$got") Mo)"

    # Unpacked and checked: the right app, intact.
    mkdir -p "$WORK/app"
    local fresh="$WORK/app/$APP"
    spin "Vérification" tar -xzf "$archive" -C "$WORK/app" &&
      [ "$(/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$fresh/Contents/Info.plist" 2>/dev/null)" = "$BUNDLE_ID" ] &&
      codesign --verify --deep "$fresh" 2>/dev/null ||
      fail "Le fichier téléchargé est abîmé." "Recolle la ligne pour réessayer."

    # The running one closes while it is replaced.
    if [ -z "${ISAFOCUS_INSTALL_DIRS:-}" ] && running; then
      spin "Fermeture d’ISAFocus" quit_app || fail "ISAFocus ne se ferme pas." "Quitte-la (⌘Q), puis recolle la ligne."
      done_line "ISAFocus fermée le temps de la mise à jour"
    fi

    # Copied beside it, then swapped at once, Ctrl+C held: never a half-installed app.
    STAGED="$dir/.ISAFocus.app.new.$$"
    spin "Installation" ditto "$fresh" "$STAGED" || fail "Impossible de copier ISAFocus dans $(pretty "$dir")." "Recolle la ligne pour réessayer."
    trap '' INT TERM
    if [ -e "$target" ]; then
      local old="$dir/.ISAFocus.app.old.$$"
      mv "$target" "$old" || fail "Impossible de remplacer l’ancienne version." "Mets-la à la Corbeille, puis recolle la ligne."
      mv "$STAGED" "$target" || {
        mv "$old" "$target"
        fail "Impossible de remplacer l’ancienne version." "Mets-la à la Corbeille, puis recolle la ligne."
      }
      rm -rf "$old"
    else
      mv "$STAGED" "$target" || fail "Impossible d’installer ISAFocus dans $(pretty "$dir")." "Recolle la ligne pour réessayer."
    fi
    STAGED=""
    trap interrupted INT TERM
    xattr -dr com.apple.quarantine "$target" 2>/dev/null
    # Launchpad and Spotlight see it at once.
    /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$target" >/dev/null 2>&1
    if [ -n "$previous" ]; then
      done_line "Mise à jour $previous → $latest dans $(pretty "$dir")"
    else
      done_line "Installée dans $(pretty "$dir")"
    fi
    installed=1
  fi

  # The disk image opened to install it by hand is no longer needed.
  if [ -z "${ISAFOCUS_INSTALL_DIRS:-}" ]; then
    local volume
    for volume in /Volumes/ISAFocus*; do
      [ -d "$volume/$APP" ] && hdiutil detach "$volume" -quiet >/dev/null 2>&1
    done
  fi

  if [ -z "${ISAFOCUS_NO_OPEN:-}" ]; then
    if open "$target" 2>/dev/null; then
      done_line "ISAFocus s’ouvre"
    else
      done_line "Ouvre ISAFocus depuis $(pretty "$dir")"
    fi
  fi

  printf '\n  %sC’est prêt.%s' "$BOLD" "$RESET"
  [ -n "$installed" ] && printf ' %sISAFocus se mettra à jour toute seule.%s' "$DIM" "$RESET"
  printf '\n'
  while IFS= read -r path; do
    [ -n "$path" ] && note_line "Une ancienne version reste dans $(pretty "$(dirname "$path")") : ce compte ne peut pas la supprimer."
  done <<<"$locked"
  while IFS= read -r path; do
    [ -n "$path" ] && note_line "Une autre copie est dans $(pretty "$(dirname "$path")") : tu peux la mettre à la Corbeille."
  done <<<"$others"
  printf '  %sTu peux fermer cette fenêtre.%s\n\n' "$DIM" "$RESET"
}

main "$@"
