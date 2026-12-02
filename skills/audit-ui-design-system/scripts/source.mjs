import fs from 'node:fs';
import path from 'node:path';
import {parse} from '@babel/parser';
import postcss from 'postcss';

const skip = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', 'vendor']);
function walk(root, files = []) {
  for (const entry of fs.readdirSync(root, {withFileTypes: true})) {
    if (entry.isSymbolicLink() || skip.has(entry.name)) continue;
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) walk(file, files); else if (/\.(tsx|jsx|ts|js|css)$/.test(file)) files.push(file);
    if (files.length > 20000) throw new Error('Mais de 20.000 arquivos: restrinja sourceRoot.');
  }
  return files;
}
function visit(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(item => visit(item, fn)); return; }
  if (node.type) fn(node);
  for (const [key, value] of Object.entries(node)) if (!['loc', 'start', 'end', 'comments', 'tokens', 'errors'].includes(key)) visit(value, fn);
}
function jsxName(node) {
  if (node.type === 'JSXIdentifier') return node.name;
  if (node.type === 'JSXMemberExpression') return `${jsxName(node.object)}.${jsxName(node.property)}`;
  return '';
}
export function analyzeSource(root, ds) {
  const index = {root: path.resolve(root), consumers: {}, filesScanned: 0, unsupported: [], findings: [], componentUses: [], coverage: 'Somente imports JSX estáticos e CSS. Templates Vue e Angular, imports dinâmicos, wrappers em tempo de execução e políticas de token em CSS-in-JS exigem adaptadores.'};
  const files = walk(index.root);
  for (const file of files) {
    if (fs.statSync(file).size > 2_000_000) {index.unsupported.push({file: path.relative(index.root, file), reason: 'file-too-large'}); continue;}
    const rel = path.relative(index.root, file).replaceAll('\\', '/');
    const text = fs.readFileSync(file, 'utf8'); index.filesScanned++;
    if (file.endsWith('.css')) {
      if (!ds.tokenPolicy) continue;
      let css; try {css = postcss.parse(text, {from: rel});} catch {index.unsupported.push({file: rel, reason: 'css-parse-error'}); continue;}
      css.walkDecls(decl => {
        if (!ds.tokenPolicy.properties.includes(decl.prop) || decl.prop.startsWith('--')) return;
        const variables = [...decl.value.matchAll(/var\(\s*(--[\w-]+)/g)].map(m => m[1]);
        const allowed = new Set(ds.tokenPolicy.allowedVariables ?? ds.tokens?.map(t => t.cssVariable).filter(Boolean) ?? []);
        const literalAllowed = (ds.tokenPolicy.allowedValues ?? ['inherit', 'initial', 'unset', 'transparent', 'currentColor', '0']).includes(decl.value);
        if (literalAllowed || (variables.length && variables.every(v => allowed.has(v)) && !/#[0-9a-f]{3,8}\b|\b\d+(px|rem|em)\b/i.test(decl.value))) return;
        index.findings.push({category: 'design-system', rule: 'ds-token-literal', status: 'confirmed', severity: 'moderate',
          title: 'Valor CSS fora da política explícita de tokens', actual: `${decl.prop}: ${decl.value}`,
          expected: 'Utilizar apenas os tokens/valores autorizados para esta propriedade.',
          impact: 'Pode causar inconsistências entre temas e instâncias.', recommendation: 'Substituir pelo token semântico adequado e validar seus consumidores.',
          sourceLocation: `${rel}:${decl.source.start.line}`, reference: ds.tokenPolicy.reference, scope: 'unverified'});
      });
      continue;
    }
    let ast;
    try {ast = parse(text, {sourceType: 'unambiguous', plugins: ['jsx', 'typescript']});}
    catch {index.unsupported.push({file: rel, reason: 'javascript-parse-error'}); continue;}
    const imports = new Map();
    visit(ast, node => {
      if (node.type !== 'ImportDeclaration') return;
      for (const spec of node.specifiers) {
        const imported = spec.type === 'ImportDefaultSpecifier' ? 'default' : spec.type === 'ImportNamespaceSpecifier' ? '*' : spec.imported?.name ?? spec.imported?.value;
        imports.set(spec.local.name, {module: node.source.value, imported});
      }
    });
    visit(ast, node => {
      if (node.type !== 'JSXOpeningElement') return;
      const name = jsxName(node.name);
      if (!/^[A-Z]/.test(name)) {
        const policy = (ds.nativeElements ?? []).find(r => r.tag === name);
        if (policy) index.findings.push({category: 'design-system', rule: 'ds-native-element', status: 'confirmed', severity: 'moderate',
          component: policy.replacement, title: 'Elemento JSX direto contrário à política explícita', actual: name, expected: policy.replacement,
          sourceLocation: `${rel}:${node.loc.start.line}`, reference: policy.reference,
          impact: 'A implementação ignora uma regra documentada de adoção do design system.', recommendation: 'Verificar exceções e migrar para o componente oficial com testes de regressão.'});
        return;
      }
      const [local, member] = name.split('.'); const imp = imports.get(local);
      const imported = imp?.imported === '*' ? member : imp?.imported;
      const component = ds.components.find(c => c.imports?.some(i => i.module === imp?.module && i.export === imported));
      const loc = `${rel}:${node.loc.start.line}`;
      if (component) {
        const consumers = index.consumers[component.id] ?? []; if (!consumers.includes(rel)) consumers.push(rel);
        index.consumers[component.id] = consumers;
        index.componentUses.push({component: component.id, location: loc, module: imp.module, imported});
        for (const attribute of node.attributes) {
          if (attribute.type !== 'JSXAttribute') continue;
          const prop = attribute.name?.name; const policy = component.props?.[prop];
          if (!policy) continue;
          let value;
          if (!attribute.value) value = true;
          else if (attribute.value.type === 'StringLiteral') value = attribute.value.value;
          else if (attribute.value.expression && ['StringLiteral', 'BooleanLiteral', 'NumericLiteral'].includes(attribute.value.expression.type)) value = attribute.value.expression.value;
          else {index.unsupported.push({file: rel, reason: 'dynamic-prop-value', prop, location: loc}); continue;}
          if (!policy.allowed.includes(value)) index.findings.push({category: 'design-system', rule: `ds-source-prop:${component.id}:${prop}`, status: 'confirmed', severity: 'moderate',
            component: component.id, title: 'Propriedade fora do contrato do componente', actual: `${prop}=${JSON.stringify(value)}`, expected: policy.allowed,
            sourceLocation: loc, reference: policy.reference, changeTypes: policy.changeTypes ?? ['Design-system'],
            impact: 'A propriedade utilizada diverge dos valores documentados.', recommendation: 'Aplicar valor permitido ou registrar a necessidade de evolução do contrato.'});
        }
      } else if (!(ds.sourceExemptions ?? []).includes(name)) {
        index.findings.push({category: 'catalog', rule: 'source-outside-catalog', status: 'needs-review', severity: 'minor', component: name,
          title: 'Uso JSX sem correspondência no catálogo de componentes', actual: imp ? `${imp.module} → ${imported}` : 'Componente local ou wrapper não resolvido',
          expected: 'Identificar equivalente oficial, composição legítima ou lacuna.', sourceLocation: loc,
          impact: 'A implementação pode divergir do design system, e a ausência de correspondência não comprova uma violação.',
          recommendation: 'Comparar contrato e finalidade com o catálogo antes de substituir ou propor incorporação.'});
      }
    });
  }
  return index;
}
