#!/bin/sh
set -eu

if [ -e .env ]; then
  echo '.env already exists. Your settings have been left in place.'
  exit 0
fi

umask 077
set -C
database=$(openssl rand -hex 24)
studio=$(openssl rand -hex 24)
while IFS= read -r line; do
  case "$line" in
    PGPASSWORD=*) echo "PGPASSWORD=$database" ;;
    WARKAH_STUDIO_PASSWORD=*) echo "WARKAH_STUDIO_PASSWORD=$studio" ;;
    *) printf '%s\n' "$line" ;;
  esac
done < .env.example > .env
echo 'Created .env. Your private editor password is under WARKAH_STUDIO_PASSWORD.'
