#!/bin/bash
# Instalador da skill audit-ui-design-system para macOS. Auto-contido: não exige Node.js, Homebrew nem administrador.
# 1. Instala o Node.js oficial (nodejs.org, com checksum) em ~/.audit-ui-design-system/node quando falta ou é antigo.
# 2. Copia a skill para ~/.claude/skills/audit-ui-design-system, sem node_modules.
# 3. Roda app/instalar.mjs: dependências, Chromium e registro da skill.
# Uso: ./instalar-mac.command [--simular] [--verificar] [--ajuda]
set -euo pipefail

NOME="audit-ui-design-system"
NODE_MAJOR=24
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
CONFIG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
DESTINO="$CONFIG/skills/$NOME"
DIR_NODE="$HOME/.audit-ui-design-system/node"
MARCA="# audit-ui-design-system: Node.js da skill"
SIMULAR=0
VERIFICAR=0

linha() { printf '%s\n' "$*"; }

ajuda() {
  cat <<AJUDA
Uso: ./instalar-mac.command [--simular] [--verificar] [--ajuda]
  --simular    mostra o plano, sem baixar, copiar nem instalar nada
  --verificar  só confere o ambiente, sem instalar
Instala o Node.js ${NODE_MAJOR} (se faltar), copia a skill para ~/.claude/skills e roda app/instalar.mjs.
Saída: linhas NODE, PATH, SKILL e EXECUTAR, e depois as de app/instalar.mjs, terminando em PRONTO ou PENDENTE.
AJUDA
}

for arg in "$@"; do
  case "$arg" in
    --simular) SIMULAR=1 ;;
    --verificar) VERIFICAR=1 ;;
    --ajuda|--help) ajuda; exit 0 ;;
    *) echo "Opção desconhecida: $arg. Use --ajuda." >&2; exit 1 ;;
  esac
done

case "$(uname -m)" in
  arm64) ARQ=arm64 ;;
  x86_64) ARQ=x64 ;;
  *) linha "FALTA arquitetura $(uname -m) não tem Node.js oficial para Mac."; exit 2 ;;
esac

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local major
  major="$(node -p 'Number(process.versions.node.split(".")[0])' 2>/dev/null || echo 0)"
  [ "$major" -ge "$NODE_MAJOR" ]
}

baixar_node() {
  local base="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  local sufixo="darwin-$ARQ.tar.gz" sums arquivo esperado real tmp
  sums="$(curl -fsSL "$base/SHASUMS256.txt")"
  arquivo="$(printf '%s\n' "$sums" | awk -v s="$sufixo" '$2 ~ (s "$") {print $2}' | head -n 1)"
  esperado="$(printf '%s\n' "$sums" | awk -v f="$arquivo" '$2 == f {print $1}')"
  if [ -z "$arquivo" ] || [ -z "$esperado" ]; then linha "FALTA node não achei $sufixo em $base."; exit 2; fi
  tmp="$(mktemp -d)"
  linha "BAIXANDO $arquivo"
  curl -fL --progress-bar -o "$tmp/$arquivo" "$base/$arquivo"
  real="$(shasum -a 256 "$tmp/$arquivo" | awk '{print $1}')"
  if [ "$real" != "$esperado" ]; then rm -rf "$tmp"; linha "FALTA node o checksum do download não confere. Tente de novo."; exit 2; fi
  rm -rf "$DIR_NODE"; mkdir -p "$DIR_NODE"
  tar -xzf "$tmp/$arquivo" -C "$DIR_NODE" --strip-components=1
  rm -rf "$tmp"
}

registrar_path() {
  local perfil
  for perfil in "$HOME/.zprofile" "$HOME/.zshrc"; do
    touch "$perfil"
    if ! grep -q "$MARCA" "$perfil"; then
      printf '\n%s\nexport PATH="$HOME/.audit-ui-design-system/node/bin:$PATH"\n' "$MARCA" >> "$perfil"
    fi
  done
}

# Arquivos baixados pelo navegador vêm em quarentena do macOS, o que bloqueia os scripts.
[ "$SIMULAR" = 0 ] && xattr -dr com.apple.quarantine "$AQUI" 2>/dev/null || true

[ -x "$DIR_NODE/bin/node" ] && export PATH="$DIR_NODE/bin:$PATH"
PATH_ALTERADO=0
if node_ok; then
  linha "NODE ok $(node -p 'process.versions.node') $(command -v node)"
else
  if [ "$VERIFICAR" = 1 ]; then linha "FALTA node necessario=${NODE_MAJOR}+ Rode ./instalar-mac.command sem --verificar."; linha "PENDENTE"; exit 2; fi
  linha "NODE baixar darwin-$ARQ para $DIR_NODE"
  linha "PATH adicionar $DIR_NODE/bin em $HOME/.zprofile"
  if [ "$SIMULAR" = 0 ]; then
    baixar_node
    export PATH="$DIR_NODE/bin:$PATH"
    node_ok || { linha "FALTA node a instalação não concluiu."; exit 2; }
    registrar_path
    PATH_ALTERADO=1
    linha "INSTALADO node $(node -p 'process.versions.node') em $DIR_NODE"
  fi
fi

RAIZ="$DESTINO"
if [ -L "$DESTINO" ]; then
  ALVO="$(cd "$DESTINO" && pwd -P)"
  if [ "$ALVO" = "$AQUI" ]; then linha "SKILL ja-instalada $DESTINO"; else linha "AVISO skill $DESTINO aponta para $ALVO, que é a cópia que o Claude Code usa."; fi
  RAIZ="$ALVO"
elif [ -d "$DESTINO" ] && [ "$(cd "$DESTINO" && pwd -P)" = "$AQUI" ]; then
  linha "SKILL ja-instalada $DESTINO"
else
  linha "SKILL copiar $AQUI para $DESTINO"
  if [ "$SIMULAR" = 0 ] && [ "$VERIFICAR" = 0 ]; then
    mkdir -p "$DESTINO"
    rsync -a --delete --exclude node_modules --exclude .git --exclude .superpowers "$AQUI/" "$DESTINO/"
  fi
fi

linha "EXECUTAR node app/instalar.mjs"
CODIGO=0
if [ "$SIMULAR" = 0 ]; then
  cd "$RAIZ"
  set +e
  if [ "$VERIFICAR" = 1 ]; then node app/instalar.mjs --verificar; else node app/instalar.mjs; fi
  CODIGO=$?
  set -e
  if [ "$CODIGO" = 0 ] && [ "$PATH_ALTERADO" = 1 ]; then linha "AVISO node Abra uma nova janela do Terminal para o Node.js entrar no PATH."; fi
fi

if [ -t 0 ] && [ "$#" -eq 0 ]; then read -r -p "Pressione Enter para fechar. " _ || true; fi
exit "$CODIGO"
