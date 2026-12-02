# Bibliotecas livres e fontes primárias

Dependências diretas fixadas em `package.json` e `package-lock.json`:

| Biblioteca | Versão | Licença | Uso |
|---|---|---|---|
| Playwright | 1.62.1 | Apache-2.0 | Navegador, interações, DOM, estilos e capturas |
| @babel/parser | 8.0.8 | MIT | AST JSX/TSX e imports |
| PostCSS | 8.5.31 | MIT | AST CSS e políticas de tokens |

Os scripts e o relatório usam Node.js, HTML, CSS e JavaScript, sem exigir Chromatic, Deque comercial, BrowserStack, Evinced, Supernova, Figma SDK ou APIs de IA. A interpretação qualitativa e o parecer heurístico são feitos pelo Claude hospedeiro, e os scripts não chamam modelos.

O axe-core aparece no `package.json` apenas como dependência de desenvolvimento. Os testes da própria skill o usam para conferir a acessibilidade do `report.html`, e a instalação para uso (`npm ci --omit=dev`) não o instala.

O design system é entrada do usuário, e a licença e o acesso dele continuam os mesmos depois da avaliação. Os avisos de licença das dependências são preservados, e nenhuma dependência de execução tem licença com obrigação de abrir código.

Fontes verificadas em 25/10/2026:

- https://github.com/microsoft/playwright/blob/main/LICENSE
- https://babeljs.io/docs/babel-parser
- https://github.com/babel/babel/blob/main/LICENSE
- https://postcss.org/
- https://github.com/postcss/postcss/blob/main/LICENSE
- https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- https://www.designtokens.org/tr/drafts/format/
- https://www.nngroup.com/articles/how-to-conduct-a-heuristic-evaluation/

Ao atualizar versões, verificar licenças e regras e executar os testes, inclusive o caso integrado de navegador, registrando a mudança de versão antes de comparar resultados de motores diferentes.
- https://www.nngroup.com/articles/error-message-guidelines/
- https://www.nngroup.com/articles/error-messages-scoring-rubric/

As demais fontes das diretrizes de mensagem estão em [mensagens.md](mensagens.md), verificadas em 02/12/2026.
