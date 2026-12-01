#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="$HOME/Library/pnpm/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  print 'Node.js 24 is required. Install it, then open this launcher again.'
  read '?Press Return to close.'
  exit 1
fi
if [[ ! -f dist/index.html ]]; then
  print 'Build the app first with npm ci and npm run build.'
  read '?Press Return to close.'
  exit 1
fi
if [[ -x /usr/bin/caffeinate ]]; then
  /usr/bin/caffeinate -i node scripts/start-laptop.mjs
else
  node scripts/start-laptop.mjs
fi
read '?Server stopped. Press Return to close.'
