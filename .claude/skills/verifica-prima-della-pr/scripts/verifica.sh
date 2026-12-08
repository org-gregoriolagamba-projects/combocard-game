#!/usr/bin/env bash
# Verifica, sullo stato ESATTO che si sta per pubblicare, tutto ciò che la CI verificherà: lint, documenti, test del backend
# con i test PostgreSQL attivi (su un PostgreSQL di prova locale), test del frontend, e2e, test degli script di CI e
# copertura al 100% delle righe e dei rami modificati. Se tutto passa scrive il timbro `.claude/.verifica-ok`, che
# l'hook verifica-prima-della-push.sh controlla prima di ogni `git push` e di ogni PR.
#
# Uso: bash .claude/skills/verifica-prima-della-pr/scripts/verifica.sh [--senza-e2e]
# Prima: tutto committato (il timbro è legato all'albero del commit, non a file sciolti).
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT" || exit 1
STAMP=".claude/.verifica-ok"
PGLITE_DIR="${PGLITE_DIR:-${CLAUDE_JOB_DIR:-/tmp}/tmp/pgsrv}"
PGLITE_PORT="${PGLITE_PORT:-54329}"
DB_URL="postgres://postgres:postgres@127.0.0.1:${PGLITE_PORT}/postgres"
SENZA_E2E=0
[ "${1:-}" = "--senza-e2e" ] && SENZA_E2E=1

rm -f "$STAMP"
PASSI=()
fail() { echo ""; echo "✖ VERIFICA FALLITA: $1"; echo "  Correggi la causa (non il test, se il test ha ragione) e rilancia la verifica. Nessun timbro scritto."; stop_servers; exit 1; }
ok()   { echo "✔ $1"; PASSI+=("$1"); }
step() { echo ""; echo "▶ $1"; }

port_pid() { lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null | head -1; }
# Libera una porta: ferma chi ascolta (e i suoi figli) e aspetta che sia davvero libera. Mai `pkill -f nome`: il nome è anche
# nella riga di comando di questa shell. Ritorna 1 se la porta resta occupata.
libera_porta() {
  local porta="$1" pid prova
  for prova in 1 2 3 4 5 6; do
    pid="$(lsof -ti "tcp:$porta" -sTCP:LISTEN 2>/dev/null | tr '\n' ' ')"
    [ -z "${pid// /}" ] && return 0
    # shellcheck disable=SC2086
    [ "$prova" -ge 4 ] && kill -9 $pid 2>/dev/null || kill $pid 2>/dev/null
    for p in $pid; do pkill -P "$p" 2>/dev/null; done
    sleep 1
  done
  [ -z "$(lsof -ti "tcp:$porta" -sTCP:LISTEN 2>/dev/null)" ]
}
stop_port() { libera_porta "$1" >/dev/null 2>&1; return 0; }
stop_servers() { stop_port 3000; stop_port 3001; stop_port "$PGLITE_PORT"; }
trap stop_servers EXIT

# 1. Stato pulito: il timbro vale per un commit, non per file modificati
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  fail "ci sono modifiche non committate: committa prima (il timbro è legato all'albero del commit)"
fi
git fetch -q origin 2>/dev/null
# Su un branch di lavoro la base è develop; su develop (la PR di release) è main
if [ "$(git rev-parse --abbrev-ref HEAD)" = "develop" ]; then
  BASE="$(git merge-base HEAD origin/main)"
else
  BASE="$(git merge-base HEAD origin/develop 2>/dev/null || git merge-base HEAD origin/main)"
fi
CHANGED="$(git diff --name-only "$BASE" HEAD)"
echo "Base: ${BASE:0:7}; file cambiati: $(printf '%s\n' "$CHANGED" | grep -c .)"
has() { printf '%s\n' "$CHANGED" | grep -Eq "$1"; }

BACKEND=0; FRONTEND=0; E2E=0; CI_SCRIPTS=0
has '^(backend/|package(-lock)?\.json$)' && BACKEND=1
has '^(frontend/|package(-lock)?\.json$)' && FRONTEND=1
has '^(e2e/|backend/|frontend/)' && E2E=1
has '^\.github/scripts/' && CI_SCRIPTS=1
[ "$SENZA_E2E" = 1 ] && E2E=0
echo "Aree: backend=$BACKEND frontend=$FRONTEND e2e=$E2E script-CI=$CI_SCRIPTS (lint e documenti sempre)"

# 2. Lint e documenti: sempre
step "Lint"
npm run lint >/tmp/verifica-lint.log 2>&1 || { tail -20 /tmp/verifica-lint.log; fail "il lint ha errori o warning (si accettano 0 warning)"; }
ok "lint senza errori né warning"
step "Documenti"
node .claude/skills/controllo-documentazione-release/scripts/check-docs.mjs >/tmp/verifica-docs.log 2>&1 || { tail -15 /tmp/verifica-docs.log; fail "check-docs ha errori"; }
ok "documenti: $(tail -1 /tmp/verifica-docs.log)"

# 3. Test degli script della verifica e della CI
step "Test degli script"
node --test .claude/skills/verifica-prima-della-pr/scripts/copertura-modifiche.test.mjs >/tmp/verifica-script.log 2>&1 || { tail -20 /tmp/verifica-script.log; fail "i test di copertura-modifiche.mjs falliscono"; }
ok "test degli script della verifica"
if [ "$CI_SCRIPTS" = 1 ]; then
  { bash .github/scripts/install-playwright.test.sh && node --test .github/scripts/hotfix-sync.test.cjs .github/scripts/lockfile-glob.test.cjs .github/scripts/versioni-actions.test.cjs .github/scripts/licenza.test.cjs; } >/tmp/verifica-ci.log 2>&1 || { tail -15 /tmp/verifica-ci.log; fail "il test degli script di CI fallisce"; }
  ok "test degli script di CI"
fi

# 4. PostgreSQL di prova (serve al backend e agli e2e)
start_db() {
  [ -x "$PGLITE_DIR/node_modules/.bin/pglite-server" ] || {
    echo "Installo il PostgreSQL di prova in $PGLITE_DIR (una volta)…"
    mkdir -p "$PGLITE_DIR" && (cd "$PGLITE_DIR" && npm init -y >/dev/null 2>&1 && npm install @electric-sql/pglite @electric-sql/pglite-socket >/dev/null 2>&1) \
      || fail "non riesco a installare il PostgreSQL di prova (@electric-sql/pglite): senza, i test PostgreSQL non si possono eseguire qui"
  }
  stop_port "$PGLITE_PORT"
  (cd "$PGLITE_DIR" && setsid nohup ./node_modules/.bin/pglite-server --port="$PGLITE_PORT" --max-connections=50 >/tmp/verifica-pglite.log 2>&1 &)
  for _ in $(seq 1 30); do [ -n "$(port_pid "$PGLITE_PORT")" ] && return 0; sleep 1; done
  fail "il PostgreSQL di prova non parte (vedi /tmp/verifica-pglite.log)"
}

# 5. Backend, con i test PostgreSQL attivi e la copertura
if [ "$BACKEND" = 1 ]; then
  step "Backend (con PostgreSQL) e copertura"
  run_backend() {
    start_db
    (cd backend && TEST_DATABASE_URL="$DB_URL" NODE_ENV=test RATE_LIMIT_DISABLED=true node --experimental-vm-modules node_modules/jest/bin/jest.js \
        --runInBand --coverage --coverageReporters=lcov --coverageReporters=text-summary >/tmp/verifica-backend.log 2>&1)
  }
  if ! run_backend; then
    # Il PostgreSQL di prova (PGlite dietro un socket) a volte perde il filo del protocollo con più connessioni insieme:
    # è un difetto dello strumento, non del codice. Solo in quel caso si riprova UNA volta, con un server nuovo (se un test vero
    # fallisce davvero, fallisce anche al secondo tentativo); ogni altro errore ferma subito la verifica.
    if grep -qE "unnamed prepared statement|ECONNRESET|Connection terminated unexpectedly" /tmp/verifica-backend.log; then
      echo "⚠ errore del PostgreSQL di prova (non del codice): riavvio il server e riprovo una volta"
      grep -E "●.*›" /tmp/verifica-backend.log | sort -u | head -5
      stop_port "$PGLITE_PORT"
      run_backend || { grep -E "^FAIL|✕|●.*›|Tests:|threshold" /tmp/verifica-backend.log | head -20; fail "i test del backend falliscono anche al secondo tentativo (log: /tmp/verifica-backend.log)"; }
    else
      grep -E "^FAIL|✕|●.*›|Tests:|threshold" /tmp/verifica-backend.log | head -20; fail "i test del backend falliscono (log: /tmp/verifica-backend.log)"
    fi
  fi
  grep -qE "^Tests:.*skipped" /tmp/verifica-backend.log && fail "ci sono test del backend saltati: i test PostgreSQL devono girare"
  ok "backend: $(grep -E '^Tests:' /tmp/verifica-backend.log), $(grep -E 'Lines' /tmp/verifica-backend.log | tr -s ' ')"
  stop_port "$PGLITE_PORT"
fi

# 6. Frontend con la copertura
if [ "$FRONTEND" = 1 ]; then
  step "Frontend e copertura"
  (cd frontend && npx vitest run --coverage --coverage.reporter=lcov --coverage.reporter=text-summary >/tmp/verifica-frontend.log 2>&1) \
    || { sed 's/\x1b\[[0-9;]*m//g' /tmp/verifica-frontend.log | grep -E "FAIL|×|Tests |threshold" | head -20; fail "i test del frontend falliscono (log: /tmp/verifica-frontend.log)"; }
  ok "frontend: $(sed 's/\x1b\[[0-9;]*m//g' /tmp/verifica-frontend.log | grep -E 'Tests ' | tr -s ' '), $(grep -E 'Lines' /tmp/verifica-frontend.log | tr -s ' ')"
fi

# 7. Copertura al 100% di ciò che si è cambiato
if [ "$BACKEND" = 1 ] || [ "$FRONTEND" = 1 ]; then
  step "Copertura delle righe e dei rami modificati"
  node .claude/skills/verifica-prima-della-pr/scripts/copertura-modifiche.mjs --base "$BASE" || fail "ci sono righe o rami modificati senza test"
  ok "copertura delle modifiche: 100%"
fi

# 8. e2e (con PostgreSQL) sul build di produzione
if [ "$E2E" = 1 ]; then
  step "e2e su chromium, con PostgreSQL, sul build di produzione"
  start_db
  (cd frontend && VITE_API_URL=http://localhost:3001/api VITE_BACKEND_URL=http://localhost:3001 npm run build >/tmp/verifica-build.log 2>&1) || fail "il build del frontend fallisce"
  libera_porta 3000 || fail "la porta 3000 è occupata da un altro processo e non si libera"
  libera_porta 3001 || fail "la porta 3001 è occupata da un altro processo e non si libera"
  (NODE_ENV=production JWT_SECRET=e2e-only-secret-not-used-anywhere-else-0123456789 COOKIE_SECURE=false PORT=3001 CORS_ORIGIN=http://localhost:3000 \
    RATE_LIMIT_DISABLED=true MAIL_PROVIDER=memory MAIL_ALLOW_MEMORY=true SUPPORT_EMAIL=support@example.test DATABASE_URL="$DB_URL" setsid nohup npm --prefix backend start >/tmp/verifica-backend-e2e.log 2>&1 &)
  (setsid nohup npx --prefix e2e serve -s frontend/build -l 3000 -c ../../e2e/serve.json >/tmp/verifica-frontend-e2e.log 2>&1 &)
  for _ in $(seq 1 40); do curl -sf http://localhost:3001/api/health >/dev/null && curl -sf http://localhost:3000 >/dev/null && break; sleep 1; done
  # Deve rispondere il backend appena avviato, non uno rimasto da una prova precedente (collegato a un altro database)
  UP="$(curl -s http://localhost:3001/api/health | jq -r '.data.uptime // 9999' 2>/dev/null)"
  awk -v u="$UP" 'BEGIN { exit !(u < 120) }' || fail "il backend sulla porta 3001 è attivo da ${UP}s: non è quello appena avviato"
  (cd e2e && E2E_DATABASE_URL="$DB_URL" CI=true npx playwright test --project=chromium --workers=1 --reporter=line >/tmp/verifica-e2e.log 2>&1) \
    || { grep -E "✘|failed|Error:" /tmp/verifica-e2e.log | head -20; fail "gli e2e falliscono (log: /tmp/verifica-e2e.log)"; }
  grep -qE "[0-9]+ skipped" /tmp/verifica-e2e.log && fail "ci sono e2e saltati: con PostgreSQL attivo non ne devono restare"
  ok "e2e: $(grep -E '[0-9]+ passed' /tmp/verifica-e2e.log | tail -1 | tr -s ' ')"
  rm -rf e2e/test-results
fi

# 9. Timbro
TREE="$(git rev-parse 'HEAD^{tree}')"
{ echo "$TREE"; echo "commit $(git rev-parse --short HEAD) il $(date -Iseconds)"; printf '%s\n' "${PASSI[@]}"; } >"$STAMP"
echo ""
echo "✔✔ VERIFICA SUPERATA sullo stato $(git rev-parse --short HEAD) (albero ${TREE:0:7}). Timbro scritto in $STAMP."
