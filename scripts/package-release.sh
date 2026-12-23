#!/bin/sh
# Run from a clean checkout. Only committed source is included.
set -eu
cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or set aside working tree changes before packaging." >&2
  exit 1
fi
version=$(node -p "require('./package.json').version")
name="warkah-$version"
mkdir -p .data
git archive --format=tar.gz --prefix="$name/" -o ".data/$name.tar.gz" HEAD
cd .data
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$name.tar.gz" > "$name.tar.gz.sha256"
else
  shasum -a 256 "$name.tar.gz" > "$name.tar.gz.sha256"
fi
cat "$name.tar.gz.sha256"
