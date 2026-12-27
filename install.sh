#!/bin/bash
# Adds the pstack section to the Herdr desktop app on this machine.
# Safe to rerun: after pulling changes, or after a Herdr update, to rebuild the
# layout from that version's default one.

set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
app=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
skills=$HOME/.local/share/pstack
pstack_commit=01a302959b3b1645687ed8692d24945daf7b031a
layout=$app/layouts/pstack.json

for cmd in herdr-app git jq; do
  command -v "$cmd" >/dev/null || { echo "Install $cmd first." >&2; exit 1; }
done
[[ -f $app/layouts/main.json ]] || { echo "Open Herdr once first, so it creates $app." >&2; exit 1; }

# The skill files, for every agent without a pstack plugin. Pinned, so all machines match.
if [[ ! -d $skills/.git ]]; then
  git init -q "$skills"
  git -C "$skills" remote add origin https://github.com/PickleBoxer/pstack.git
fi
if [[ $(git -C "$skills" rev-parse -q --verify HEAD || true) != "$pstack_commit" ]]; then
  git -C "$skills" fetch -q --depth 1 origin "$pstack_commit"
  git -C "$skills" checkout -q --detach "$pstack_commit"
fi

if command -v claude >/dev/null && ! claude plugin list | grep -q 'pstack@pickleboxer'; then
  claude plugin marketplace add PickleBoxer/claude-plugins
  claude plugin install pstack@pickleboxer
fi

mkdir -p "$app/mods/pstack"
cp "$here"/mods/pstack/* "$app/mods/pstack/"
herdr-app check "$app/mods/pstack"

# Herdr's own layout, plus one block above the space list
built=$(jq '
  .title = "Herdr + pstack"
  | (.children[] | select(.id == "sidebar") | .children) |= (
      map(.id) as $ids | ($ids | index("sidebar-lists")) as $at
      | if $at == null then error("this Herdr version changed its sidebar; the layout step needs updating") else . end
      | .[:$at]
        + [{id: "pstack", type: "block", size: {px: 82}, content: {mod: "pstack", props: {view: "panel"}}}]
        + .[$at:])
' "$app/layouts/main.json")
[[ $built == *'"mod": "pstack"'* ]] || { echo "This Herdr version has no sidebar to add to." >&2; exit 1; }
if [[ -f $layout && $(<"$layout") != "$built" ]]; then
  cp "$layout" "$layout.bak"
  echo "Your previous pstack layout is in $layout.bak"
fi
printf '%s\n' "$built" >"$layout"

if herdr-app "do" layout.switch '{"name":"pstack"}' >/dev/null 2>&1; then
  echo "Done. New task is at the top of the sidebar."
else
  echo "Done. Open Herdr and choose \"Herdr + pstack\" in Settings > Look."
fi
