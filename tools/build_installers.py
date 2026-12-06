#!/usr/bin/env python3
"""
Regenerate the self-contained installers from the plugin source.

  python tools/build_installers.py          # (re)generate installers/
  python tools/build_installers.py --check  # exit 1 if installers/ is out of date

Inputs : js/plugins/RPGLiveEditor.js, tools/templates/*.tpl
Outputs: installers/Install_RPGLiveEditor.bat      (CRLF)
         installers/Install_RPGLiveEditor.command  (LF, executable)

Python 3.6+, standard library only. Run it before every release.
"""
import base64
import os
import re
import sys
import textwrap

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLUGIN = os.path.join(ROOT, "js", "plugins", "RPGLiveEditor.js")
TPL_DIR = os.path.join(ROOT, "tools", "templates")
OUT_DIR = os.path.join(ROOT, "installers")

# (template, output, line ending)
TARGETS = [
    ("installer.bat.tpl", "Install_RPGLiveEditor.bat", "\r\n"),
    ("installer.command.tpl", "Install_RPGLiveEditor.command", "\n"),
]


def read_version(plugin_bytes):
    text = plugin_bytes.decode("utf-8", errors="replace")
    m = re.search(r"@plugindesc\s+v?(\d+(?:\.\d+)*)", text)
    if not m:
        sys.exit("ERROR: could not find '@plugindesc vX.Y.Z' in the plugin header.")
    return m.group(1)


def render(template_name, eol, plugin_bytes, version):
    with open(os.path.join(TPL_DIR, template_name), "rb") as f:
        tpl = f.read().decode("utf-8")
    tpl = tpl.replace("\r\n", "\n").replace("@@VERSION@@", version)
    if not tpl.endswith("\n"):
        tpl += "\n"
    payload = base64.b64encode(plugin_bytes).decode("ascii")
    lines = ["#B64:" + chunk for chunk in textwrap.wrap(payload, 100)]
    text = tpl + "\n".join(lines) + "\n"
    return text.replace("\n", eol).encode("utf-8")


def main():
    check = "--check" in sys.argv[1:]
    with open(PLUGIN, "rb") as f:
        plugin_bytes = f.read()
    version = read_version(plugin_bytes)

    stale = []
    for tpl, out, eol in TARGETS:
        data = render(tpl, eol, plugin_bytes, version)
        path = os.path.join(OUT_DIR, out)
        current = None
        if os.path.exists(path):
            with open(path, "rb") as f:
                current = f.read()
        if check:
            if current != data:
                stale.append(out)
            continue
        os.makedirs(OUT_DIR, exist_ok=True)
        if current != data:
            with open(path, "wb") as f:
                f.write(data)
            print("updated  installers/%s" % out)
        else:
            print("unchanged installers/%s" % out)
        if out.endswith(".command"):
            os.chmod(path, 0o755)

    if check:
        if stale:
            print("Out of date (plugin v%s): %s" % (version, ", ".join(stale)))
            print("Run: python tools/build_installers.py")
            return 1
        print("OK: installers are up to date (plugin v%s)." % version)
        return 0
    print("Done. Embedded plugin version: v%s" % version)
    return 0


if __name__ == "__main__":
    sys.exit(main())
