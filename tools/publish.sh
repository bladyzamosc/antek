#!/usr/bin/env bash
# Publikacja gry na GitHub Pages (https://bladyzamosc.github.io/antek/).
# Strona jest serwowana z gałęzi gh-pages = sam folder prototyp/ (git subtree split).
# 1) podbija wersję gry (GAME_V w prototyp/index.html) - telefony od razu pobierają nowe pliki,
# 2) commit wszystkich zmian (jeśli są) z podanym opisem,
# 3) push main + gh-pages.
# Użycie: tools/publish.sh "Opis zmian"
set -euo pipefail
cd "$(dirname "$0")/.."
msg="${1:-Aktualizacja gry}"
ver="$(date +%Y-%m-%d-%H%M)"
sed -i "s/window.GAME_V = '[^']*';/window.GAME_V = '$ver';/" prototyp/index.html
grep -q "window.GAME_V = '$ver';" prototyp/index.html || { echo "Nie znaleziono GAME_V w prototyp/index.html"; exit 1; }
git add prototyp tools
git commit -q -m "$msg" -m "Wersja gry: $ver"
git push -q origin main
split="$(git subtree split -P prototyp)"
git push -q origin "$split:refs/heads/gh-pages"
echo "Opublikowano wersję $ver (main $(git rev-parse --short HEAD), gh-pages ${split:0:7})"
