#!/bin/bash
# Runs after a task merges: install what the merged lockfile lists, without changing it.
set -e

npx --yes bun install --frozen-lockfile
