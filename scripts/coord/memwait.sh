#!/usr/bin/env bash
# Waits until at least $1 GB (default 6) of memory is available. Use before coverage, Playwright, an engine, an eval or a build,
# and before booting the emulator (which heavyq never runs).
# Usage: memwait.sh [GB]
case "${1:-}" in -h | --help) sed -n '2,4p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;; esac
need=${1:-6}
while [ "$(awk '/^MemAvailable:/ { print int($2 / 1048576) }' /proc/meminfo)" -lt "$need" ]; do sleep 30; done
