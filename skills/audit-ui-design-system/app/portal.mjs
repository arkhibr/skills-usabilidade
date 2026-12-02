// Portal da raiz da pasta de saída: um index.html autocontido, sem rede, com as abas Avaliações e Metodologia.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {listRuns} from './runs.mjs';

const conteudo = path.join(path.dirname(fileURLToPath(import.meta.url)), 'conteudo');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const STATUS = {criada: 'Criada', 'em-execucao': 'Em execução', concluida: 'Concluída', bloqueada: 'Bloqueada', cancelada: 'Cancelada'};
const data = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}).replace(',', ''); };

const CSS = `
:root{--bg:#f6f6f3;--surface:#fff;--ink:#1c1f24;--muted:#5b616b;--line:#dcdcd5;--accent:#1d4e89;--ok:#1f6b3a;--warn:#8a5a00;--bad:#9b2c2c;--quiet:#555}
@media (prefers-color-scheme:dark){:root{--bg:#14161a;--surface:#1c1f24;--ink:#ecece8;--muted:#a3a8b0;--line:#33373e;--accent:#8db7ee;--ok:#7fd49b;--warn:#e6b455;--bad:#f09a9a;--quiet:#aaa}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:62rem;margin:0 auto;padding:2rem 1rem 4rem}
h1{font-size:1.7rem;margin:0 0 .25rem}h2{font-size:1.25rem;margin:2.2rem 0 .6rem}
a{color:var(--accent)}a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sub{color:var(--muted);margin:0 0 1.5rem}.topo{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;align-items:baseline}
.lista{list-style:none;margin:0;padding:0;display:grid;gap:.75rem}
.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:1rem 1.1rem}
.card h2{font-size:1.05rem;margin:0}.meta{color:var(--muted);font-size:.9rem;margin:.2rem 0 0}.bloq{margin:.5rem 0 0;padding-left:1.1rem;color:var(--bad);font-size:.92rem}
.chip{display:inline-block;border:1px solid currentColor;border-radius:99px;padding:0 .6rem;font-size:.8rem;font-weight:600;margin-left:.5rem;vertical-align:middle}
.st-concluida,.s-concluido{color:var(--ok)}.st-bloqueada{color:var(--bad)}.st-cancelada,.st-criada{color:var(--quiet)}.st-em-execucao,.s-solicitado{color:var(--warn)}.s-novo{color:var(--accent)}
.vazio{border:1px dashed var(--line);border-radius:10px;padding:2rem;text-align:center;color:var(--muted)}
.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.93rem}th,td{border:1px solid var(--line);padding:.45rem .6rem;text-align:left;vertical-align:top}th{background:var(--surface)}
.toc{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:.8rem 1.1rem;margin:1rem 0}.toc ol{margin:.3rem 0;padding-left:1.2rem;columns:2}
.eyebrow{font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:700}
.n{display:inline-block;min-width:1.6rem;margin-right:.5rem;color:var(--muted)}
.callout,.note{border-left:4px solid var(--accent);background:var(--surface);padding:.7rem 1rem;border-radius:0 8px 8px 0}
.compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:.8rem;margin:1rem 0}.compare>div{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:.8rem 1rem}.bad{border-left:4px solid var(--bad)!important}.good{border-left:4px solid var(--ok)!important}.help{color:var(--muted);font-size:.9rem}
.lane{display:inline-block;border:1px solid var(--line);border-radius:6px;padding:0 .5rem;font-size:.85rem;font-weight:600}.l-uv{color:var(--warn)}.l-un{color:var(--quiet)}.l-si{color:var(--ok)}.l-dd{color:var(--accent)}
code{background:var(--surface);border:1px solid var(--line);border-radius:4px;padding:0 .3rem;font-size:.9em}
.tight li{margin:.25rem 0}.chain li,.steps li{margin:.4rem 0}.refs li{margin:.4rem 0;font-size:.93rem}
[role=tablist]{display:flex;gap:.25rem;border-bottom:1px solid var(--line);margin:0 0 1.5rem}
[role=tab]{font:inherit;font-weight:600;color:var(--muted);background:none;border:0;border-bottom:3px solid transparent;padding:.6rem 1rem;margin-bottom:-1px;cursor:pointer}
[role=tab][aria-selected=true]{color:var(--ink);border-bottom-color:var(--accent)}
[role=tab]:focus-visible{outline:3px solid var(--accent);outline-offset:-3px}
[role=tabpanel]:focus{outline:none}
@media (max-width:40rem){.toc ol{columns:1}}
`;
const pagina = (titulo, corpo, script = '') => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
${corpo}
</main>
${script ? `<script>${script}</script>
` : ''}</body>
</html>
`;

const ABAS_JS = `(function(){
var abas=[].slice.call(document.querySelectorAll('[role=tab]')),paineis=[].slice.call(document.querySelectorAll('[role=tabpanel]'));
function ativar(id){abas.forEach(function(a){var on=a.getAttribute('aria-controls')===id;a.setAttribute('aria-selected',on?'true':'false');a.tabIndex=on?0:-1;});paineis.forEach(function(p){p.hidden=p.id!==id;});}
function doHash(){var h=location.hash.slice(1);if(!h)return;if(h==='avaliacoes'||h==='metodologia')ativar(h);else if(h.indexOf('d-')===0){ativar('metodologia');var el=document.getElementById(h);if(el)el.scrollIntoView();}}
abas.forEach(function(a,i){
a.addEventListener('click',function(){var id=a.getAttribute('aria-controls');ativar(id);history.replaceState(null,'','#'+id);});
a.addEventListener('keydown',function(e){var d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;var n=abas[(i+d+abas.length)%abas.length];n.focus();n.click();e.preventDefault();});
});
window.addEventListener('hashchange',doHash);ativar('avaliacoes');doHash();
})();`;

export const corpoMetodologia = () => fs.readFileSync(path.join(conteudo, 'como-funciona.html'), 'utf8').replace(/^<!--.*?-->\n/s, '');

export function renderIndex(runs) {
  const itens = runs.map(r => {
    const titulo = r.status === 'concluida' && r.relatorio ? `<a href="./${esc(r.id)}/index.html">${esc(r.nome)}</a>` : esc(r.nome);
    const bloqueios = r.bloqueios?.length ? `<ul class="bloq">${r.bloqueios.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
    return `<li class="card"><h2>${titulo}<span class="chip st-${esc(r.status)}">${esc(STATUS[r.status] ?? r.status)}</span></h2>
<p class="meta">${r.cliente ? `${esc(r.cliente)} · ` : ''}${esc(data(r.criadoEm))} · ${esc(r.id)}</p>${bloqueios}</li>`;
  }).join('\n');
  // Sem JavaScript os dois painéis aparecem em sequência; com JavaScript, um por vez.
  return pagina('Avaliações de usabilidade', `<h1>Avaliações de usabilidade</h1>
<div role="tablist" aria-label="Seções do portal">
<button role="tab" id="aba-avaliacoes" aria-controls="avaliacoes" aria-selected="true">Avaliações</button>
<button role="tab" id="aba-metodologia" aria-controls="metodologia" aria-selected="false" tabindex="-1">Metodologia</button>
</div>
<section id="avaliacoes" role="tabpanel" aria-labelledby="aba-avaliacoes">
<p class="sub">${runs.length ? `${runs.length} ${runs.length === 1 ? 'avaliação' : 'avaliações'} nesta pasta, da mais recente à mais antiga.` : ''}</p>
${runs.length ? `<ul class="lista">\n${itens}\n</ul>` : '<p class="vazio">Nenhuma avaliação executada nesta pasta.</p>'}
</section>
<section id="metodologia" role="tabpanel" aria-labelledby="aba-metodologia">
${corpoMetodologia()}
</section>`, ABAS_JS);
}

export function writePortal(outRoot) {
  fs.mkdirSync(outRoot, {recursive: true});
  const index = path.join(outRoot, 'index.html');
  fs.writeFileSync(index, renderIndex(listRuns(outRoot)));
  // Versão anterior publicava a metodologia em página separada; agora é uma aba do index.html.
  fs.rmSync(path.join(outRoot, 'como-funciona.html'), {force: true});
  return {index};
}
