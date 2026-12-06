#!/usr/bin/env bash
#
# RPG Live Editor v@@VERSION@@ installer (Linux / macOS)
#
# GENERATED FILE - do not edit.
# Source: tools/templates/installer.command.tpl (build: tools/build_installers.py)
#
# IMPORTANT: this file must be placed in the SAME directory as the game's
# plugins.js (the "js" folder, or "www/js" if the game uses a "www" folder).
#
# Usage:
#   Terminal : chmod +x Install_RPGLiveEditor.command && ./Install_RPGLiveEditor.command
#   macOS    : double-click the file (first time: right-click > Open)
#
# What it does:
#   1. Checks whether the addon is already listed in plugins.js (then does nothing)
#   2. Creates a backup: plugins.js.bak
#   3. Extracts RPGLiveEditor.js into ./plugins/
#   4. Adds the plugin entry to the $plugins array in plugins.js
#

SELF="${BASH_SOURCE[0]:-$0}"
case "$SELF" in /*) ;; *) SELF="$PWD/$SELF" ;; esac
DIR="$(cd "$(dirname "$SELF")" && pwd)"

PLUGIN_FILE="RPGLiveEditor.js"
ENTRY='{"name": "RPGLiveEditor","status": true,"description": "Live editor","parameters": {}}'
PJS="$DIR/plugins.js"
BAK="$DIR/plugins.js.bak"
PLUG_DIR="$DIR/plugins"
TARGET="$PLUG_DIR/$PLUGIN_FILE"

if [ -t 1 ]; then
  GREEN=$'\033[32m'; YELLOW=$'\033[33m'; RED=$'\033[31m'; CYAN=$'\033[36m'; RESET=$'\033[0m'
else
  GREEN=""; YELLOW=""; RED=""; CYAN=""; RESET=""
fi
ok()   { printf '%s[OK]%s %s\n'    "$GREEN"  "$RESET" "$1"; }
info() { printf '%s[i]%s  %s\n'    "$CYAN"   "$RESET" "$1"; }
warn() { printf '%s[!]%s  %s\n'    "$YELLOW" "$RESET" "$1"; }
fail() { printf '%s[ERROR]%s %s\n' "$RED"    "$RESET" "$1"; }

decode_b64() {
  base64 -d 2>/dev/null || base64 -D 2>/dev/null || base64 --decode 2>/dev/null
}

extract_plugin() {
  sed -n 's/^#B64://p' "$SELF" | decode_b64 > "$TARGET" || return 1
  [ -s "$TARGET" ]
}

install() {
  if [ ! -f "$PJS" ]; then
    fail "plugins.js not found in: $DIR"
    warn "Place this file in the game's 'js' folder (next to plugins.js)."
    return 1
  fi
  if [ ! -d "$PLUG_DIR" ]; then
    fail "The 'plugins' folder was not found in: $DIR"
    return 1
  fi

  # Already installed?
  if grep -Eq '"name"[[:space:]]*:[[:space:]]*"RPGLiveEditor"' "$PJS"; then
    ok "The RPGLiveEditor addon is already present in plugins.js: nothing to do."
    if [ ! -f "$TARGET" ]; then
      warn "However, $PLUGIN_FILE was missing from js/plugins: restoring it."
      extract_plugin || { fail "Could not extract $PLUGIN_FILE."; return 1; }
      ok "$PLUGIN_FILE copied to $PLUG_DIR"
    fi
    return 0
  fi

  # Read plugins.js exactly as-is (trailing newlines preserved)
  local content
  content="$(cat "$PJS"; printf x)"
  content="${content%x}"

  case "$content" in
    *']'*) ;;
    *) fail "Unexpected plugins.js format (no ']' found). No changes were made."; return 1 ;;
  esac

  # Backup (the original is never overwritten)
  if [ -f "$BAK" ]; then
    warn "plugins.js.bak already exists: kept as is (original backup)."
  else
    cp -p "$PJS" "$BAK" || { fail "Could not create the backup."; return 1; }
    ok "Backup created: plugins.js.bak"
  fi

  # Copy the plugin
  extract_plugin || { fail "Could not extract $PLUGIN_FILE."; return 1; }
  ok "$PLUGIN_FILE copied to $PLUG_DIR"

  # Insert the entry before the final ']'
  local nl=$'\n'
  if grep -q $'\r' "$PJS"; then nl=$'\r\n'; fi

  local before after sep=","
  before="${content%']'*}"
  after="]${content##*']'}"
  before="${before%"${before##*[![:space:]]}"}"   # trim trailing whitespace
  case "$before" in *'[' | *',') sep="" ;; esac

  printf '%s' "${before}${sep}${nl}${ENTRY}${nl}${after}" > "$PJS"

  if ! grep -Eq '"name"[[:space:]]*:[[:space:]]*"RPGLiveEditor"' "$PJS"; then
    cp -p "$BAK" "$PJS"
    fail "Could not write plugins.js, file restored from backup."
    return 1
  fi

  ok "Entry added to plugins.js"
  echo
  printf '%sInstallation successful! Launch the game and press F6.%s\n' "$GREEN" "$RESET"
  return 0
}

echo "============================================================"
echo "  RPG Live Editor v@@VERSION@@ installer"
echo "============================================================"
echo
install
STATUS=$?
echo
if [ -t 0 ]; then
  printf 'Press any key to close this window...'
  read -n 1 -s -r
  echo
fi
exit $STATUS

# ---- Embedded RPGLiveEditor.js (base64) ----
