#!/usr/bin/env bash
# Packt files/ in das Proxmox-Skript. Nach jeder Änderung an files/ ausführen.
set -euo pipefail
cd "$(dirname "$0")"
cp ../sepa/vereinfacht-werkzeuge.html files/
python3 - ../vereinfacht-proxmox.sh <<'PY'
import base64, gzip, io, os, re, sys, tarfile
raw = io.BytesIO()
with tarfile.open(fileobj=raw, mode='w') as t:
    entries = [(n, 'files/' + n) for n in sorted(os.listdir('files'))]
    for root, dirs, names in os.walk('../hibiscus'):
        dirs.sort()
        entries += [(os.path.join('hibiscus', os.path.relpath(os.path.join(root, n), '../hibiscus')), os.path.join(root, n)) for n in sorted(names)]
    for name, source in entries:
        i = tarfile.TarInfo(name); b = open(source, 'rb').read(); i.size = len(b); i.mode = 0o644
        t.addfile(i, io.BytesIO(b))
b64 = base64.encodebytes(gzip.compress(raw.getvalue(), 9, mtime=0)).decode()
fn = "#@ADDON-ANFANG\n# Zusatz \"Werkzeuge\" als gepacktes Archiv (tar.gz, base64).\n# Lesbarer Quellcode: Ordner proxmox/integration/files\nwrite_addon() {\nbase64 -d > \"$1\" <<'ADDON'\n" + b64 + "ADDON\n}\n#@ADDON-ENDE"
p = sys.argv[1]; s = open(p).read()
s, n = re.subn(r'#@ADDON-ANFANG.*?#@ADDON-ENDE', lambda m: fn, s, flags=re.S)
assert n == 1
open(p, 'w').write(s)
PY
bash -n ../vereinfacht-proxmox.sh && wc -lc ../vereinfacht-proxmox.sh
