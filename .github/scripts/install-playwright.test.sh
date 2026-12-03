#!/usr/bin/env bash
# Tests of install-playwright.sh without installing anything: the install command, the user that runs the cleanup
# and the names of the processes are replaced by fakes. The case that matters is the one of the failed run of the
# release 3.4.0 (#249): an attempt that runs out of time leaves its apt-get alive, the apt-get keeps the lock of dpkg,
# and the next attempts fail at once. The script must end that apt-get before it tries again.
#
# Usage: bash .github/scripts/install-playwright.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$HERE/install-playwright.sh"
WORK="$(mktemp -d)"
trap 'pkill -f "$WORK/apt-fake" 2>/dev/null; rm -rf "$WORK"' EXIT

FAILED=0
ok() { echo "  ok   - $1"; }
ko() { echo "  FAIL - $1"; FAILED=1; }

# A process that is named like apt-get and stays alive (a copy of sleep with another name)
cp "$(command -v sleep)" "$WORK/apt-fake"

# The environment of the script in the tests: a fake install, no sudo, a short pause, files in the work folder
export SUDO="" APT_CONF="$WORK/99-ci-network" RETRY_PAUSE=1 APT_PROCESSES="apt-fake" DPKG_REPAIR="true"
export ATTEMPTS=3 ATTEMPT_TIMEOUT=2s

run_script() { bash "$SCRIPT" "$@" >"$WORK/out" 2>&1; echo $?; }

echo "install-playwright.sh"

# 1. The first attempt starts an apt that holds the lock and runs out of time: the second one must find no lock
cat >"$WORK/install-lock" <<EOS
#!/usr/bin/env bash
if pgrep -f "$WORK/apt-fake" >/dev/null; then echo "E: Could not get lock (held by apt-fake)"; exit 100; fi
if [ ! -e "$WORK/first-done" ]; then
  touch "$WORK/first-done"
  # In its own session, like the apt-get that sudo starts: timeout does not reach it
  setsid "$WORK/apt-fake" 300 &
  sleep 60
fi
exit 0
EOS
chmod +x "$WORK/install-lock"
code="$(INSTALL_COMMAND="$WORK/install-lock" run_script)"
[ "$code" = 0 ] && ok "an attempt that runs out of time and leaves its apt: the next attempt goes through" || ko "exit code $code, expected 0 ($(tail -3 "$WORK/out" | tr '\n' ' '))"
grep -q "attempt 2 of 3" "$WORK/out" && ok "it did try a second time" || ko "no second attempt in the output"
grep -q "Playwright installed" "$WORK/out" && ok "it says that Playwright is installed" || ko "no success message"
pgrep -f "$WORK/apt-fake" >/dev/null && ko "the apt of the first attempt is still alive" || ok "the apt of the first attempt is gone"

# 2. The apt of the CI waits for the lock instead of failing at once
grep -q 'DPkg::Lock::Timeout' "$WORK/99-ci-network" && ok "apt is told to wait for the lock" || ko "no DPkg::Lock::Timeout in the apt configuration"
grep -q 'Acquire::Retries' "$WORK/99-ci-network" && ok "the retries of the network are still there" || ko "Acquire::Retries was lost"

# 3. An install that works at the first attempt does one attempt and no cleanup
rm -f "$WORK/first-done"
printf '#!/usr/bin/env bash\necho "installing $*"\nexit 0\n' >"$WORK/install-ok"; chmod +x "$WORK/install-ok"
code="$(INSTALL_COMMAND="$WORK/install-ok" run_script chromium)"
[ "$code" = 0 ] && grep -q "installing chromium" "$WORK/out" && ! grep -q "attempt 2" "$WORK/out" \
  && ok "it passes the arguments, and one attempt is enough" || ko "unexpected output: $(tail -3 "$WORK/out" | tr '\n' ' ')"

# 4. An install that never works fails after all the attempts, with the message that says what to do
printf '#!/usr/bin/env bash\nexit 100\n' >"$WORK/install-ko"; chmod +x "$WORK/install-ko"
code="$(INSTALL_COMMAND="$WORK/install-ko" run_script)"
[ "$code" = 1 ] && grep -q "could not be installed after 3 attempts" "$WORK/out" \
  && ok "after all the attempts it fails with the message" || ko "exit code $code: $(tail -2 "$WORK/out" | tr '\n' ' ')"

[ "$FAILED" = 0 ] && echo "All good" || { echo "Some tests failed"; exit 1; }
