#!/bin/bash
# Asks for the Supabase keys and saves them in .env.local. What you paste is never shown.
set -euo pipefail
cd "$(dirname "$0")/.."
file="${ENV_FILE:-.env.local}"
[ -f "$file" ] || cp .env.example "$file"
chmod 600 "$file"

ask() { # name, required start, question
  local value
  while true; do
    printf '%s\n> ' "$3"
    IFS= read -rs value || { printf '\nStopped. This one was not saved.\n'; exit 1; }
    value="$(printf '%s' "$value" | tr -d '[:space:]')"
    printf '\n'
    if [ -z "$value" ]; then echo "Skipped."; return; fi
    case "$value" in $2) break ;; esac
    echo "That does not look right. Please copy it again."
  done
  NEW="$value" awk -v name="$1" '
    index($0, name "=") == 1 { if (!done) print name "=" ENVIRON["NEW"]; done = 1; next }
    { print }
    END { if (!done) print name "=" ENVIRON["NEW"] }
  ' "$file" > "$file.new"
  cat "$file.new" > "$file"
  rm "$file.new"
  echo "Saved."
}

echo "Paste each value and press Enter. It stays hidden. Press Enter alone to skip one."
ask NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 'sb_publishable_?*' '1 of 3: publishable key (starts with sb_publishable_)'
ask SUPABASE_SECRET_KEY 'sb_secret_?*' '2 of 3: secret key (starts with sb_secret_)'
ask FIRST_ADMIN_EMAIL '?*@?*.?*' '3 of 3: the email you will sign in with'

# Says what the file holds now, so a skipped value is never mistaken for a saved one.
missing=""
for name in NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY FIRST_ADMIN_EMAIL; do
  if grep -q "^$name=." "$file"; then echo "saved:   $name"; else echo "MISSING: $name"; missing=1; fi
done
if [ -n "$missing" ]; then echo "NOT FINISHED. Run this again and paste the missing ones."; exit 1; fi
echo "ALL SAVED. Go back to the chat."
