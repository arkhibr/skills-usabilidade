#!/usr/bin/env python3
"""Gerar o ZIP da skill para o Claude, com uma única pasta raiz audit-ui-design-system."""
import argparse
import hashlib
import json
import stat
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAME = "audit-ui-design-system"
EXCLUDED = {"node_modules", ".git", ".superpowers", "__pycache__", ".pytest_cache", "audit-output"}
INTRO_HEADING = "## Executar no Claude"
CLAUDE_INTRO = INTRO_HEADING + """

Ler [claude.md](references/claude.md) antes da primeira execução. No Claude Code, invocar /audit-ui-design-system. No Claude, solicitar a skill pelo nome.

Resolver scripts e referências pela pasta deste SKILL.md, que no Claude Code é ${CLAUDE_SKILL_DIR}. Verificar Node.js >=24, Chromium e acesso às URLs antes de avaliar e registrar o que estiver bloqueado, sem simular testes.

"""


def with_claude_intro(text: str) -> str:
    """Insere a introdução do Claude depois do título, só quando o SKILL.md ainda não a contém."""
    if INTRO_HEADING in text:
        return text
    lines = text.split("\n")
    for i, line in enumerate(lines):
        if line.startswith("# "):
            return "\n".join(lines[:i + 1] + ["", CLAUDE_INTRO.rstrip(), ""] + lines[i + 1:])
    return text


def build(target: str, output: Path) -> dict:
    output = output.resolve()
    if output.is_relative_to(ROOT):
        raise ValueError("Salvar o ZIP fora da pasta da skill.")
    required = {"SKILL.md", "LICENSE", "package.json", "package-lock.json"}
    for file in required:
        if not (ROOT / file).is_file():
            raise ValueError("Arquivo obrigatório ausente: " + file)
    paths = [ROOT / file for file in required]
    paths += [ROOT / name for name in (".gitignore", "instalar-mac.command", "instalar-windows.cmd", "instalar-windows.ps1") if (ROOT / name).is_file()]
    if target != "claude":
        raise ValueError("Alvo não suportado: " + target + ". A versão 2 gera apenas o pacote claude.")
    for directory in ["app", "assets", "references", "scripts"]:
        paths += [p for p in (ROOT / directory).rglob("*") if p.is_file() and not p.is_symlink()
                  and not EXCLUDED.intersection(p.relative_to(ROOT).parts)
                  and p.relative_to(ROOT).parts[:2] != ("app", "test")
                  and p.suffix not in {".pyc", ".log", ".zip"}]
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for file in sorted(set(paths)):
            relative = file.relative_to(ROOT).as_posix()
            content = file.read_bytes()
            if relative == "SKILL.md":
                content = with_claude_intro(content.decode("utf-8")).encode("utf-8")
            item = zipfile.ZipInfo(NAME + "/" + relative, date_time=(2026, 10, 25, 0, 0, 0))
            item.compress_type = zipfile.ZIP_DEFLATED
            item.external_attr = (stat.S_IFREG | (0o755 if relative.endswith('.command') else 0o644)) << 16
            archive.writestr(item, content)
    with zipfile.ZipFile(output) as archive:
        if archive.testzip() is not None:
            raise ValueError("Falha de integridade no ZIP.")
        names = archive.namelist()
        if any(not name.startswith(NAME + "/") or ".." in Path(name).parts for name in names):
            raise ValueError("Estrutura de caminhos inválida.")
        if any(name.startswith(NAME + "/agents/") for name in names):
            raise ValueError("Metadados de outro hospedeiro presentes no pacote Claude.")
    return {"path": str(output), "target": target, "files": len(names), "bytes": output.stat().st_size,
            "sha256": hashlib.sha256(output.read_bytes()).hexdigest()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", required=True, choices=["claude"])
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(build(args.target, args.output), ensure_ascii=False))
