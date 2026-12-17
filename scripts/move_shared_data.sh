#!/bin/bash
# One-time copy of the shared data directory to its new home. It copies and
# never deletes: the old directory stays behind as the rollback.
#
# Run on an Anvil login node, as the owner of the new directory, while nobody
# is using the app:    bash scripts/move_shared_data.sh
set -euo pipefail

OLD_DIR="${OLD_DIR:-/anvil/projects/x-cda090008/anvil_reu26_pj4/pelican-ui-shared}"
NEW_DIR="${NEW_DIR:-/anvil/datasets/pelicanvil}"

die() { echo "error: $*" >&2; exit 1; }

[ -f "$OLD_DIR/pelican.db" ] || die "no pelican.db in $OLD_DIR"
[ -d "$NEW_DIR" ] && [ -w "$NEW_DIR" ] || die "$NEW_DIR is missing or not writable"
[ ! -e "$NEW_DIR/pelican.db" ] || die "$NEW_DIR/pelican.db already exists; not overwriting it"

# The indexing worker and health check resubmit themselves, and a queued job
# keeps the paths it was submitted with.
if command -v squeue >/dev/null; then
    jobs="$(squeue -h -n pelican-ui-indexing,pelicanvil-health-check -o '%i %u %j')"
    [ -z "$jobs" ] || die "cancel these jobs first (scancel <id>):"$'\n'"$jobs"
fi

# setgid: files that any group member creates here stay in the shared group.
[ -g "$NEW_DIR" ] || chmod g+s "$NEW_DIR"

# Everything except the database: queue, flags, health status, logs, container.
find "$OLD_DIR" -mindepth 1 -maxdepth 1 ! -name 'pelican.db*' -exec cp -a -t "$NEW_DIR" {} +

# The database is in WAL mode, so recent writes can live in pelican.db-wal.
# SQLite's backup API reads both; a plain cp of pelican.db would not. It is
# written under a temporary name so a partial copy is never picked up.
python3 - "$OLD_DIR/pelican.db" "$NEW_DIR/pelican.db" <<'PY'
import os, sqlite3, sys

source, destination = sys.argv[1:]
partial = destination + ".partial"
for leftover in (partial, partial + "-wal", partial + "-shm"):
    if os.path.exists(leftover):
        os.remove(leftover)

src = sqlite3.connect(source, timeout=30)
dst = sqlite3.connect(partial)
print("copying database ...", flush=True)
src.backup(dst)

print("verifying ...", flush=True)
result = dst.execute("PRAGMA quick_check").fetchone()[0]
if result != "ok":
    sys.exit(f"quick_check failed: {result}")
for (table,) in src.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall():
    query = f'SELECT COUNT(*) FROM "{table}"'
    before, after = src.execute(query).fetchone()[0], dst.execute(query).fetchone()[0]
    print(f"  {table}: {before} -> {after}")
    if before != after:
        sys.exit(f"row count differs for {table}; was something still writing?")
src.close()
dst.close()
os.replace(partial, destination)
PY

# SQLite creates files without group write; the -wal/-shm files copy this mode.
chmod --reference="$OLD_DIR/pelican.db" "$NEW_DIR/pelican.db"

echo "done:"
ls -la "$NEW_DIR" | grep -v ' health_check_[0-9]*\.log$'
