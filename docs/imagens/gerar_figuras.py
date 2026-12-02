"""Gera as figuras do README do skills-usabilidade no padrão visual dos workshops.

Uso, a partir da raiz do repositório:
    python3 docs/imagens/gerar_figuras.py docs/imagens
    for f in docs/imagens/*.svg; do rsvg-convert -w 1600 "$f" -o "${f%.svg}.png"; done
"""
import sys
from pathlib import Path
from xml.sax.saxutils import escape

TEAL, TEAL_BG = '#00695c', '#e0f2f1'
INK, BODY, MUTED = '#12302b', '#37474f', '#78909c'
ORANGE, ORANGE_BG = '#e65100', '#fff3e0'
GRAY_BG, GRAY = '#f5f7f8', '#cfd8dc'
SLATE, SLATE_BG = '#455a64', '#eceff1'
FONT = 'Helvetica, Arial, sans-serif'
MONO = 'Menlo, monospace'


def wrap(text, width, size, bold=False, mono=False):
    factor = 0.61 if mono else (0.57 if bold else 0.52)
    limit = max(8, int(width / (size * factor)))
    lines, cur = [], ''
    for word in text.split():
        cand = (cur + ' ' + word).strip()
        if len(cand) <= limit:
            cur = cand
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


class Svg:
    def __init__(self, w, h, title, subtitle):
        self.w, self.h = w, h
        self.parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" font-family="{FONT}">',
            '<defs><marker id="seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#78909c"/></marker>'
            '<marker id="seta-laranja" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#e65100"/></marker></defs>',
            f'<rect width="{w}" height="{h}" fill="#ffffff"/>',
        ]
        self.text(50, 60, title, 30, INK, bold=True)
        self.text(50, 96, subtitle, 18, BODY)

    def text(self, x, y, s, size, color, bold=False, mono=False, anchor='start'):
        weight = ' font-weight="bold"' if bold else ''
        family = f' font-family="{MONO}"' if mono else ''
        anc = '' if anchor == 'start' else f' text-anchor="{anchor}"'
        self.parts.append(f'<text x="{x}" y="{y}" font-size="{size}"{weight}{family}{anc} fill="{color}">{escape(s)}</text>')

    def para(self, x, y, s, width, size, color, bold=False, mono=False, gap=1.45, anchor='start'):
        lines = wrap(s, width, size, bold, mono)
        for i, line in enumerate(lines):
            self.text(x, y + i * size * gap, line, size, color, bold, mono, anchor)
        return y + len(lines) * size * gap

    def rect(self, x, y, w, h, fill, stroke, sw=3, rx=14, dash=False):
        d = ' stroke-dasharray="8 6"' if dash else ''
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def line(self, x1, y1, x2, y2, color=MUTED, arrow=True, sw=3, dash=False):
        m = ''
        if arrow:
            m = ' marker-end="url(#seta-laranja)"' if color == ORANGE else ' marker-end="url(#seta)"'
        d = ' stroke-dasharray="8 6"' if dash else ''
        self.parts.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{sw}"{d}{m}/>')

    def path(self, d, color=MUTED, arrow=True):
        m = ' marker-end="url(#seta)"' if arrow else ''
        self.parts.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="3"{m}/>')

    def card(self, x, y, w, h, head, stroke, bg, head_h=62, head_size=24):
        self.rect(x, y, w, h, '#ffffff', stroke)
        self.rect(x, y, w, head_h, bg, stroke)
        self.para(x + 18, y + head_h / 2 + head_size * 0.35 - (len(wrap(head, w - 36, head_size, True)) - 1) * head_size * 0.72,
                  head, w - 36, head_size, INK, bold=True)

    def pill(self, x, y, label, stroke, bg, size=15):
        w = int(len(label) * size * 0.6) + 26
        self.rect(x, y, w, size + 16, bg, stroke, sw=2, rx=(size + 16) / 2)
        self.text(x + w / 2, y + size + 4, label, size, stroke, bold=True, anchor='middle')
        return w

    def note(self, x, y, w, h, s, size=17):
        self.rect(x, y, w, h, GRAY_BG, GRAY, sw=2)
        self.para(x + 24, y + 32, s, w - 48, size, BODY)

    def save(self, path):
        self.parts.append('</svg>')
        Path(path).write_text('\n'.join(self.parts) + '\n', encoding='utf-8')


def esteira(out):
    s = Svg(1600, 716, 'Etapas da avaliação e o responsável por cada uma',
            'Os scripts coletam, medem e validam sem chamar modelo de IA. O Claude interpreta as capturas e confirma a linha no código.')
    etapas = [
        ('Coleta', 'Script', 'node scripts/audit.mjs',
         'Abre cada tela, estado e perfil no navegador e grava capturas, retratos do DOM, mensagens e estilos medidos.',
         ['coleta/audit.json']),
        ('Localização', 'Script', 'node scripts/locate.mjs',
         'Lista arquivos e linhas candidatos para cada achado, com o código clonado em modo somente leitura.',
         ['candidatos.json']),
        ('Parecer', 'Claude', 'Claude Code',
         'Aplica as dez heurísticas, cita as diretrizes de mensagem e pontua cada mensagem de erro e de aviso na rubrica.',
         ['parecer.json', 'rubrica-mensagens.json']),
        ('Confirmação no código', 'Claude', 'Claude Code',
         'Lê o arquivo candidato e registra apenas a linha que confirmou na leitura.',
         ['localizacoes.json']),
        ('Finalização', 'Script', 'node scripts/finalize.mjs',
         'Recusa o achado com elo vazio, classifica a evidência e distribui as quatro filas.',
         ['report.html', 'audit.json', 'findings.csv', 'teste-com-usuarios.md']),
    ]
    w, gap, x0, y = 274, 32, 50, 140
    h = 470
    for i, (nome, quem, cmd, desc, saidas) in enumerate(etapas):
        x = x0 + i * (w + gap)
        stroke, bg = (TEAL, TEAL_BG) if quem == 'Script' else (ORANGE, ORANGE_BG)
        s.card(x, y, w, h, nome, stroke, bg, head_h=86 if len(nome) > 14 else 62)
        top = y + (86 if len(nome) > 14 else 62)
        s.pill(x + 18, top + 18, 'Claude' if quem == 'Claude' else 'Script determinístico', stroke, bg)
        s.text(x + 18, top + 84, cmd, 15, INK, mono=True)
        s.para(x + 18, top + 120, desc, w - 36, 17, BODY)
        base = y + h - 24 - (len(saidas) - 1) * 26
        s.text(x + 18, base - 32, 'Grava', 15, MUTED, bold=True)
        for j, f in enumerate(saidas):
            s.text(x + 18, base + j * 26, f, 15, INK, mono=True)
        if i < len(etapas) - 1:
            s.line(x + w + 2, y + h / 2, x + w + gap - 4, y + h / 2)
    s.note(50, 636, 1500, 58,
           'A mesma esteira roda na conversa com o Claude Code, no app local pelo botão Executar ou passo a passo no terminal, com os comandos de references/fluxo.md.')
    s.save(out / 'esteira-da-avaliacao.svg')


def cadeia(out):
    elos = [
        ('Observado', 'observed', TEAL, TEAL_BG, 'fato',
         'O botão #duplicar-meta mostra apenas um ícone de duas folhas sobrepostas, sem texto visível. O nome acessível no retrato do DOM é Duplicar meta, vindo de aria-label.'),
        ('Interpretação', 'interpretation', ORANGE, ORANGE_BG, 'previsão',
         'A pessoa do perfil colaborador pode não reconhecer que o ícone duplica a meta e deixar de usar o recurso, recriando metas parecidas campo a campo.'),
        ('Heurística 6', 'heuristicRationale', TEAL, TEAL_BG, None,
         'A heurística 6 pede que as ações fiquem reconhecíveis na tela. O significado do ícone precisa ser lembrado, porque não há rótulo visível.'),
        ('Outras explicações', 'alternatives', TEAL, TEAL_BG, None,
         'O ícone pode já ser conhecido de outras telas do sistema. A dica de ferramenta pode aparecer ao passar o mouse, o que a captura estática não registra.'),
        ('Proposta', 'proposal', TEAL, TEAL_BG, None,
         'Usar a variante de botão com ícone e texto do design system, com o rótulo Duplicar meta visível.'),
        ('Como validar', 'validation', TEAL, TEAL_BG, None,
         'Em teste com usuários, pedir que a pessoa crie uma meta parecida com uma existente e registrar se ela usa o botão de duplicar.'),
        ('Para aprender', 'learning', TEAL, TEAL_BG, None,
         'Ícones sem texto exigem que a pessoa lembre o significado. O roteiro completo está em references/heuristicas/h06-reconhecimento-sem-memorizacao.md.'),
    ]
    row, y0 = 84, 140
    h = y0 + len(elos) * row + 110
    s = Svg(1600, h, 'Cadeia de orientação de um achado do parecer',
            'Exemplo da heurística 6 na tela de edição de meta, perfil colaborador, extraído de references/parecer.md.')
    for i, (nome, campo, stroke, bg, selo, texto) in enumerate(elos):
        y = y0 + i * row
        s.rect(50, y, 330, row - 16, bg, stroke)
        s.text(72, y + 30, nome, 21, INK, bold=True)
        s.text(72, y + 56, campo, 15, stroke, mono=True)
        if selo:
            s.pill(380 - 18 - int(len(selo) * 14 * 0.6) - 26, y + 14, selo, stroke, '#ffffff', size=14)
        s.rect(410, y, 1140, row - 16, '#ffffff', GRAY, sw=2)
        s.para(434, y + 29, texto, 1090, 17, BODY)
        if i < len(elos) - 1:
            s.line(215, y + row - 16, 215, y + row - 2, sw=3)
    s.note(50, y0 + len(elos) * row + 12, 1500, 82,
           'A finalização recusa o item com algum elo vazio, com texto de menos de 20 caracteres, sem outra explicação, com tela ausente da coleta ou com seletor que não existe no retrato do DOM da captura.')
    s.save(out / 'cadeia-do-achado.svg')


def mensagens(out):
    s = Svg(1600, 760, 'Análise das mensagens exibidas em cada captura',
            'O inventário registra texto, tipo, forma de exibição, botões e campo associado. Três mecanismos examinam esse inventário.')
    # entrada
    s.card(50, 140, 250, 500, 'Inventário', SLATE, SLATE_BG)
    tipos = ['erro', 'aviso', 'sucesso', 'informação', 'confirmação', 'estado vazio', 'carregamento']
    s.text(68, 236, 'Tipos de mensagem', 16, MUTED, bold=True)
    for i, t in enumerate(tipos):
        s.rect(68, 254 + i * 46, 214, 34, '#ffffff', GRAY, sw=2, rx=8)
        s.text(84, 277 + i * 46, t, 17, INK)
    s.para(68, 596, 'Campos com erro e sem texto entram no inventário.', 214, 15, BODY)
    cols = [
        ('Verificações automáticas', '10', 'regras', TEAL, TEAL_BG,
         ['Código técnico na mensagem', 'Frase genérica como "Ocorreu um erro"', 'Termo que culpa a pessoa',
          'Caixa alta ou exclamações repetidas', 'Erro em notificação temporária', 'Campo com erro sem texto',
          'Confirmação com botões Sim e Não', 'Confirmação que não diz o que fará', 'Estado vazio sem próxima ação',
          'Estado vazio junto do carregamento'],
         'Saída: achado com status para revisão'),
        ('Diretrizes citáveis', '30', 'diretrizes', TEAL, TEAL_BG, None,
         'Saída: id citado no achado, como E-C3'),
        ('Rubrica de mensagens', '12', 'diretrizes', ORANGE, ORANGE_BG, None,
         'Saída: conceito de A a D'),
    ]
    x, w, gap = 360, 380, 25
    for i, (nome, num, unid, stroke, bg, itens, saida) in enumerate(cols):
        cx = x + i * (w + gap)
        s.card(cx, 140, w, 500, nome, stroke, bg)
        s.text(cx + 20, 262, num, 54, stroke, bold=True)
        s.text(cx + 20 + len(num) * 33 + 14, 262, unid, 22, INK, bold=True)
        if itens:
            for j, it in enumerate(itens):
                s.parts.append(f'<circle cx="{cx + 28}" cy="{292 + j * 29}" r="4" fill="{stroke}"/>')
                s.text(cx + 42, 297 + j * 29, it, 15, BODY)
        elif i == 1:
            grupos = [('Erro', 12), ('Notificação', 6), ('Confirmação', 5), ('Estado vazio', 4), ('Formulário', 3)]
            for j, (g, n) in enumerate(grupos):
                yy = 296 + j * 52
                s.text(cx + 20, yy + 4, g, 17, INK)
                s.rect(cx + 150, yy - 16, n * 15, 26, bg, stroke, sw=2, rx=6)
                s.text(cx + 150 + n * 15 + 10, yy + 4, str(n), 17, INK, bold=True)
            s.para(cx + 20, 560, 'Ids por grupo, como E-V1, N-2, C-4, V-1 e F-3.', w - 40, 15, BODY)
        else:
            s.para(cx + 20, 300, 'Cada mensagem de erro e de aviso recebe nota de 1 a 4 nas diretrizes de visibilidade, comunicação e eficiência.', w - 40, 16, BODY)
            faixas = [('A', 'média a partir de 3,3'), ('B', 'a partir de 2,5'), ('C', 'a partir de 1,6'), ('D', 'abaixo de 1,6')]
            for j, (g, t) in enumerate(faixas):
                yy = 384 + j * 46
                s.rect(cx + 20, yy, 40, 34, bg, stroke, sw=2, rx=8)
                s.text(cx + 40, yy + 24, g, 19, stroke, bold=True, anchor='middle')
                s.text(cx + 76, yy + 24, t, 17, INK)
        s.line(cx + 20, 590, cx + w - 20, 590, color=GRAY, arrow=False, sw=2)
        s.para(cx + 20, 618, saida, w - 40, 16, INK, bold=True)
    s.note(50, 664, 1500, 72,
           'O parecer do Claude decide se o padrão apontado pela verificação automática prejudica a pessoa naquele contexto. O catálogo completo está em references/mensagens.md.')
    s.save(out / 'analise-de-mensagens.svg')


def filas(out):
    s = Svg(1600, 740, 'Atribuição de cada achado a uma fila de esforço',
            'A finalização faz as perguntas nesta ordem e atribui a primeira fila cuja condição o achado satisfaz.')
    s.card(50, 160, 150, 150, 'Achado', SLATE, SLATE_BG)
    s.para(68, 258, 'do parecer ou da coleta', 120, 15, BODY)
    qw, qh, qy = 300, 150, 160
    qs = [(250, 'É hipótese do avaliador, sem medição?'),
          (610, 'Tem arquivo e linha confirmados no código?'),
          (970, 'Confirmado, de complexidade baixa e só CSS, atributo HTML ou conteúdo?')]
    for x, q in qs:
        s.rect(x, qy, qw, qh, '#ffffff', SLATE, sw=3)
        s.para(x + 22, qy + 44, q, qw - 44, 20, INK, bold=True)
    s.line(202, 235, 246, 235)
    s.line(552, 235, 606, 235)
    s.text(560, 222, 'não', 15, MUTED, bold=True)
    s.line(912, 235, 966, 235)
    s.text(920, 222, 'sim', 15, MUTED, bold=True)
    s.path('M 1272 235 L 1425 235 L 1425 406')
    s.text(1284, 222, 'não', 15, MUTED, bold=True)
    outs = [
        (250, qw, 'Hipóteses para testar', ORANGE, ORANGE_BG, 'sim',
         'Previsão do avaliador. Vira entrada do teste com pessoas usuárias.', 'teste-com-usuarios.md'),
        (610, qw, 'Sem origem no código', SLATE, SLATE_BG, 'não',
         'Problema confirmado ou para revisão que ainda não tem arquivo e linha.', None),
        (970, qw, 'Correções rápidas', TEAL, TEAL_BG, 'sim',
         'Localizado no código, de baixa complexidade e restrito a CSS, atributo HTML ou conteúdo.', None),
        (1300, 250, 'Decisões de design', TEAL, TEAL_BG, None,
         'Token global, componente compartilhado, estrutura, comportamento ou divergência sem regra oficial.', None),
    ]
    for x, w, nome, stroke, bg, lbl, desc, extra in outs:
        s.card(x, 410, w, 240, nome, stroke, bg, head_size=22)
        yy = s.para(x + 18, 410 + 62 + 34, desc, w - 36, 16, BODY)
        if extra:
            s.text(x + 18, yy + 14, extra, 15, INK, mono=True)
        if lbl:
            s.line(x + qw / 2, qy + qh + 2, x + qw / 2, 406)
            s.text(x + qw / 2 + 12, 366, lbl, 15, MUTED, bold=True)
    s.note(50, 672, 1500, 50,
           'O relatório exibe as filas na ordem Correções rápidas, Decisões de design, Hipóteses para testar e Sem origem no código.', size=17)
    s.save(out / 'filas-de-esforco.svg')


def evidencia(out):
    s = Svg(1600, 800, 'Tipos de evidência e réguas de severidade',
            'Nenhuma hipótese é promovida a fato sem medição ou teste. A severidade prevista fica separada da severidade medida.')
    tipos = [
        ('Confirmado', TEAL, TEAL_BG, 'Uma regra ou medição da coleta mostrou o problema.',
         'Exemplo: variantes de cor medidas que divergem do token do design system.'),
        ('Para revisão', SLATE, SLATE_BG, 'O resultado automático é inconclusivo e o parecer decide.',
         'Exemplo: mensagem com código técnico apontada pela verificação automática.'),
        ('Hipótese', ORANGE, ORANGE_BG, 'Previsão do avaliador, sem medição que a confirme.',
         'Segue para teste-com-usuarios.md como "Se proposta, então comportamento esperado".'),
    ]
    w, gap = 480, 30
    for i, (nome, stroke, bg, def_, ex) in enumerate(tipos):
        x = 50 + i * (w + gap)
        s.card(x, 140, w, 220, nome, stroke, bg)
        yy = s.para(x + 20, 236, def_, w - 40, 18, INK, bold=True)
        s.para(x + 20, yy + 14, ex, w - 40, 17, BODY)
    s.parts.append('<path d="M 1310 364 L 1310 404 L 290 404 L 290 372" fill="none" stroke="#e65100" stroke-width="3" marker-end="url(#seta-laranja)"/>')
    s.text(800, 432, 'measured: true com achado confirmado relacionado promove a hipótese a confirmado', 15, ORANGE, bold=True, anchor='middle')
    # réguas
    s.text(50, 500, 'Severidade heurística, prevista pelo avaliador', 20, INK, bold=True)
    s.text(830, 500, 'Severidade das verificações automáticas', 20, INK, bold=True)
    heur = [('Crítico', 'Impede a tarefa ou leva a erro irreversível'), ('Alto', 'Desvio significativo, retrabalho ou apoio'),
            ('Médio', 'Hesitação, tentativa e erro ou desconforto'), ('Baixo', 'Ruído percebido, sem impacto no percurso')]
    auto = ['critical', 'serious', 'moderate', 'minor']
    tons = ['#bf360c', '#e65100', '#fb8c00', '#ffb74d']
    for j, (nivel, crit) in enumerate(heur):
        yy = 522 + j * 56
        s.rect(50, yy, 130, 44, tons[j], tons[j], sw=2, rx=8)
        s.text(115, yy + 29, nivel, 18, '#ffffff' if j < 2 else INK, bold=True, anchor='middle')
        s.text(196, yy + 29, crit, 17, BODY)
        s.rect(830, yy, 150, 44, '#ffffff', tons[j], sw=3, rx=8)
        s.text(905, yy + 29, auto[j], 17, INK, mono=True, anchor='middle')
        s.line(650, yy + 22, 822, yy + 22, color=GRAY, sw=2, dash=True)
    s.para(1010, 550, 'Consistência, design system e mensagens mantêm a própria severidade e nunca recebem a severidade heurística.', 520, 17, BODY)
    s.para(1010, 670, 'A finalização grava a equivalência só para o filtro único do relatório.', 520, 17, BODY)
    s.save(out / 'evidencia-e-severidade.svg')


def formas(out):
    s = Svg(1600, 540, 'Formas de uso da skill',
            'Três formas executam a esteira completa com navegador local. No Claude na web, a skill revisa uma coleta já produzida.')
    formas_ = [
        ('Conversa no Claude Code', TEAL, TEAL_BG, '/audit-ui-design-system',
         'O Claude confere o ambiente, entrevista sobre telas, perfis e estados, abre o navegador visível para o login de cada perfil e devolve o resumo.'),
        ('App local', TEAL, TEAL_BG, 'npm start -- --saida <pasta>',
         'Tela de parametrização no navegador. O botão Executar roda a esteira, inclusive as etapas do Claude Code, e grava um portal das avaliações.'),
        ('Execução manual', TEAL, TEAL_BG, 'node scripts/audit.mjs ...',
         'Cada etapa roda por comando no terminal, com controle de cada arquivo intermediário. Os comandos estão em references/fluxo.md.'),
        ('Claude na web', SLATE, SLATE_BG, 'python3 scripts/package.py',
         'Pacote enviado em Customize e Skills. Sem navegador local nem acesso a sites autenticados, a skill revisa uma coleta já produzida.'),
    ]
    w, gap = 357, 24
    for i, (nome, stroke, bg, cmd, desc) in enumerate(formas_):
        x = 50 + i * (w + gap)
        s.card(x, 140, w, 360, nome, stroke, bg)
        s.rect(x + 18, 222, w - 36, 44, '#263238', '#263238', sw=1, rx=8)
        s.text(x + 32, 250, cmd, 15, '#e0f2f1', mono=True)
        s.para(x + 18, 310, desc, w - 36, 17, BODY)
        cobre = 'Navegador, login e código' if i < 3 else 'Somente revisão da coleta'
        s.line(x + 18, 440, x + w - 18, 440, color=GRAY, arrow=False, sw=2)
        s.text(x + 18, 474, cobre, 17, stroke, bold=True)
    s.save(out / 'formas-de-uso.svg')


if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for f in (esteira, cadeia, mensagens, filas, evidencia, formas):
        f(out)
