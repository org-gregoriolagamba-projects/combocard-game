#!/usr/bin/env bash
# PreToolUse (Bash): blocca `git push` e la creazione di una PR (`gh pr create`, `gh api -X POST …/pulls`) se i test e la
# copertura non sono stati verificati sullo stato ESATTO che si sta per pubblicare. La verifica la fa
# .claude/skills/verifica-prima-della-pr/scripts/verifica.sh, che scrive il timbro .claude/.verifica-ok con l'albero
# del commit: se l'albero di HEAD è un altro (o ci sono modifiche non committate) il timbro non vale.
# Non blocca: l'eliminazione di un branch (`git push --delete`), il push dei soli tag, né la modifica di una PR esistente.
input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // ""')

# Un sottocomando per riga: separa su newline, ;, &&, || e |.
segments=$(printf '%s\n' "$cmd" | sed -E 's/&&|\|\||;|\|/\n/g')

richiede_verifica=0
while IFS= read -r segment; do
  s=$(printf '%s' "$segment" | sed -E 's/^[[:space:]]+//')
  case "$s" in
    "git "*" push"*|"git push"*)
      printf '%s' "$s" | grep -Eq '(^|[[:space:]])push([[:space:]]|$)' || continue
      printf '%s' "$s" | grep -Eq -- '(--delete|[[:space:]]-d[[:space:]]|[[:space:]]:[^[:space:]]+)' && continue
      printf '%s' "$s" | grep -Eq -- '--tags([[:space:]]|$)' && continue
      richiede_verifica=1 ;;
    "gh pr create"*)
      richiede_verifica=1 ;;
    "gh api "*)
      # Solo la creazione di una PR: POST su .../pulls (non .../pulls/N)
      if printf '%s' "$s" | grep -Eq -- '(-X|--method)[[:space:]=]+POST' && printf '%s' "$s" | grep -Eq '/pulls([[:space:]]|$)'; then
        richiede_verifica=1
      fi ;;
  esac
done <<< "$segments"

[ "$richiede_verifica" = 1 ] || exit 0

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"
cd "$root" || exit 0
stamp=".claude/.verifica-ok"
tree=$(git rev-parse 'HEAD^{tree}' 2>/dev/null) || exit 0

blocca() {
  {
    echo "Prima di pubblicare (git push / PR) bisogna verificare test e copertura sullo stato che si pubblica: $1"
    echo "Esegui: bash .claude/skills/verifica-prima-della-pr/scripts/verifica.sh"
    echo "(lint, documenti, test del backend con PostgreSQL, frontend, e2e e copertura al 100% delle righe e dei rami modificati; poi riprova)."
  } >&2
  exit 2
}

[ -f "$stamp" ] || blocca "la verifica non è mai stata fatta in questo checkout."
[ -z "$(git status --porcelain --untracked-files=no)" ] || blocca "ci sono modifiche non committate (il timbro vale per un commit)."
[ "$(head -1 "$stamp")" = "$tree" ] || blocca "il timbro è di uno stato diverso da quello che pubblichi (hai committato dopo la verifica?)."
exit 0
