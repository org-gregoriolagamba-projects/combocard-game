#!/usr/bin/env bash
# Installs the Playwright browsers and their system packages, and gives up quickly when the
# package mirror is slow. A slow mirror once kept this step busy for the whole 30 minutes of
# the job (#95): each attempt now has its own time limit and the step is repeated.
#
# An attempt that runs out of time is stopped, but the apt-get that it started with sudo is not: it stays alive
# and keeps the lock of dpkg, so every next attempt used to fail at once with "Could not get lock
# /var/lib/dpkg/lock-frontend" (the failed run of the release 3.4.0, #249). Before it tries again the script now
# ends what is left of apt and dpkg and repairs the state of dpkg, and apt waits for the lock instead of failing.
#
# Usage: install-playwright.sh [playwright install arguments]   (e.g. chromium)
# Environment: ATTEMPTS (default 3), ATTEMPT_TIMEOUT (default 4m), LOCK_WAIT (seconds apt waits for the lock, default 60)
# For the tests (install-playwright.test.sh): INSTALL_COMMAND, SUDO, APT_CONF, RETRY_PAUSE, APT_PROCESSES, DPKG_REPAIR
set -uo pipefail

ATTEMPTS="${ATTEMPTS:-3}"
ATTEMPT_TIMEOUT="${ATTEMPT_TIMEOUT:-4m}"
LOCK_WAIT="${LOCK_WAIT:-60}"
INSTALL_COMMAND="${INSTALL_COMMAND:-npx --prefix e2e playwright install --with-deps}"
SUDO="${SUDO-sudo}"
APT_CONF="${APT_CONF:-/etc/apt/apt.conf.d/99-ci-network}"
RETRY_PAUSE="${RETRY_PAUSE:-10}"
APT_PROCESSES="${APT_PROCESSES:-apt-get apt dpkg}"
DPKG_REPAIR="${DPKG_REPAIR:-dpkg --configure -a}"

# apt gives up on a connection that does not answer and tries again by itself, instead of waiting for a mirror
# that sends a few KB per second, and it waits for the lock of dpkg instead of failing the moment it is taken
printf 'Acquire::Retries "3";\nAcquire::http::Timeout "30";\nAcquire::https::Timeout "30";\nDPkg::Lock::Timeout "%s";\n' "$LOCK_WAIT" \
  | $SUDO tee "$APT_CONF" >/dev/null

# What an attempt that ran out of time leaves behind: the apt-get and dpkg that it started, with the lock
free_apt() {
  local name
  for name in $APT_PROCESSES; do
    $SUDO pkill -TERM -x "$name" 2>/dev/null || true
  done
  sleep 3
  for name in $APT_PROCESSES; do
    $SUDO pkill -KILL -x "$name" 2>/dev/null || true
  done
  # A dpkg that was stopped half way must be finished before apt can work again
  $SUDO $DPKG_REPAIR >/dev/null 2>&1 || true
}

for attempt in $(seq 1 "$ATTEMPTS"); do
  echo "Playwright install, attempt ${attempt} of ${ATTEMPTS} (limit ${ATTEMPT_TIMEOUT})"
  # shellcheck disable=SC2086  # the command is a few words on purpose
  if timeout --kill-after=15s "$ATTEMPT_TIMEOUT" $INSTALL_COMMAND "$@"; then
    echo "Playwright installed"
    exit 0
  fi
  echo "::warning::Playwright install failed or timed out (attempt ${attempt} of ${ATTEMPTS})"
  free_apt
  sleep "$RETRY_PAUSE"
done

echo "::error::Playwright could not be installed after ${ATTEMPTS} attempts of ${ATTEMPT_TIMEOUT}: the apt mirror or the Playwright download is probably slow or down. Run the job again later."
exit 1
