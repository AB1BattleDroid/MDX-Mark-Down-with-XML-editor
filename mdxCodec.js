function parsePt(sizeStr, fallbackPt = 10) {
  if (!sizeStr) return fallbackPt;
  const match = String(sizeStr).trim().match(/^([\d.]+)\s*pt$/i);
  return match ? Number(match[1]) : fallbackPt;
}

export function loadSource(rawSource) {
  const docMatch = rawSource.match(/<Document\s+([^>]+)>/i);
  const config = {
    font: docMatch?.[1].match(/font="([^"]+)"/i)?.[1] || 'Arial',
    size: docMatch?.[1].match(/size="([^"]+)"/i)?.[1] || '10pt',
  };

  const styles = [];
  const styleRegex = /<Style\s+([^>]+)\/?>/gi;
  let styleMatch;
  while ((styleMatch = styleRegex.exec(rawSource)) !== null) {
    const attrs = styleMatch[1];
    const font = attrs.match(/font="([^"]+)"/i)?.[1];
    const size = attrs.match(/size="([^"]+)"/i)?.[1];
    if (!font || !size) continue;

    styles.push({
      font,
      size,
      target: attrs.match(/target="([^"]+)"/i)?.[1] || null,
      type: attrs.match(/type="([^"]+)"/i)?.[1] || 'line',
      align: attrs.match(/align="([^"]+)"/i)?.[1] || null,
      lineHeight: attrs.match(/(?:line-height|lineHeight)="([^"]+)"/i)?.[1] || null,
      indent: attrs.match(/indent="([^"]+)"/i)?.[1] || null,
      hangingIndent:
        attrs.match(/(?:hanging-indent|hangingIndent)="([^"]+)"/i)?.[1] || null,
      copyable: /\bcopyable(?:="true")?\b/i.test(attrs),
      hideOnPrint: /print="hide"/i.test(attrs),
    });
  }

  let body = rawSource
    .replace(/<\/?Document[^>]*>/gi, '')
    .replace(/<Style[^>]*\/?>/gi, '')
    .replace(/<Image[^>]*\/?>/gi, '')
    .replace(/<\/?Page[^>]*>/gi, '')
    .trim();

  // </> page breaks
  body = body.replace(
    /^\s*<\/>\s*$/gm,
    '<div data-mdx-page-break="true" class="mdx-page-break"></div>'
  );

  // <+ ... > / <- ... > size modifiers
  body = body.replace(/<(\++|-+)\s+([^<>]+?)>/g, (_, ops, inner) => {
    const delta = (ops.startsWith('+') ? 1 : -1) * ops.length;
    return `<span data-size-delta="${delta}" style="font-size: calc(1em + (${delta}) * 1pt);">${inner.trim()}</span>`;
  });

  // ==highlighted== or <mark> highlights
  body = body.replace(
    /==([^=]+)==/g,
    '<mark data-highlight="#fef08a" style="background-color: #fef08a; padding: 0 0.15em; border-radius: 2px;">$1</mark>'
  );

  // Headings, bold, italic
  body = body
    .replace(/^###\s+(.+)$/gm, '<h3>$1</h3>')
    .replace(/^##\s+(.+)$/gm, '<h2>$1</h2>')
    .replace(/^#\s+(.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');

  const html = body
    .split(/\n{2,}/)
    .map((block) => {
      const t = block.trim();
      if (!t) return '';
      if (/^<(?:h[1-3]|div|blockquote)\b/i.test(t)) return t;
      return `<p>${t.replace(/\n/g, ' ')}</p>`;
    })
    .filter(Boolean)
    .join('\n');

  return { config, styles, html };
}

function collectUsedStyles(docJson, config, existingStyles) {
  const basePt = parsePt(config.size, 10);
  const generated = [...existingStyles];
  const seenKeys = new Set(
    existingStyles.map((s) => `${s.font}|${s.size}|${s.type || 'style'}|${s.target || ''}`)
  );

  function addStyleIfNew(font, size, type = 'style', extra = {}) {
    const key = `${font}|${size}|${type}|${extra.target || ''}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    generated.push({
      font,
      size,
      type,
      ...extra,
    });
  }

  function walk(nodes = []) {
    for (const node of nodes) {
      if (node.type === 'sizeStep') {
        const delta = Number(node.attrs?.delta || 0);
        const computedSize = `${Math.max(1, basePt + delta)}pt`;
        addStyleIfNew(config.font, computedSize, 'size', { delta });
      }
      if (node.attrs?.fontFamily && node.attrs.fontFamily !== config.font) {
        addStyleIfNew(node.attrs.fontFamily, config.size, 'font');
      }
      if (node.content) {
        walk(node.content);
      }
    }
  }

  walk(docJson.content || []);
  return generated;
}

function serializeInline(nodes = []) {
  return nodes
    .map((n) => {
      if (n.type === 'text') {
        let text = n.text || '';
        const marks = n.marks || [];
        if (marks.some((m) => m.type === 'mdxHighlight')) {
          text = `==${text}==`;
        }
        if (marks.some((m) => m.type === 'italic')) {
          text = `*${text}*`;
        }
        if (marks.some((m) => m.type === 'bold')) {
          text = `**${text}**`;
        }
        return text;
      }
      if (n.type === 'sizeStep') {
        const delta = Number(n.attrs?.delta || 0);
        const mag = Math.max(1, Math.abs(delta));
        const marker = delta >= 0 ? '+'.repeat(mag) : '-'.repeat(mag);
        return `<${marker} ${serializeInline(n.content)}>`;
      }
      return '';
    })
    .join('');
}

export function serializeDoc(docJson, config, existingStyles = []) {
  const allStyles = collectUsedStyles(docJson, config, existingStyles);

  const styleLines = allStyles.map((s) => {
    const attrs = [`font="${s.font}"`, `size="${s.size}"`];
    if (s.target) attrs.push(`target="${s.target}"`);
    if (s.type) attrs.push(`type="${s.type}"`);
    if (s.align) attrs.push(`align="${s.align}"`);
    if (s.lineHeight) attrs.push(`lineHeight="${s.lineHeight}"`);
    if (s.indent) attrs.push(`indent="${s.indent}"`);
    if (s.hangingIndent) attrs.push(`hangingIndent="${s.hangingIndent}"`);
    if (s.copyable) attrs.push('copyable');
    if (s.hideOnPrint) attrs.push('print="hide"');
    return `  <Style ${attrs.join(' ')} />`;
  });

  const bodyLines = (docJson.content || [])
    .map((node) => {
      if (node.type === 'pageBreak') return '</>';
      if (node.type === 'heading') {
        const level = node.attrs?.level || 1;
        return `${'#'.repeat(level)} ${serializeInline(node.content)}`;
      }
      if (node.type === 'blockquote') {
        const inner = (node.content || [])
          .map((child) => serializeInline(child.content))
          .join('\n');
        return `> ${inner}`;
      }
      if (node.type === 'paragraph') {
        return serializeInline(node.content);
      }
      return '';
    })
    .filter((line) => line !== undefined);

  return [
    `<Document font="${config.font}" size="${config.size}">`,
    ...styleLines,
    '  <Page size="letter" padding="0.75in">',
    bodyLines.join('\n\n'),
    '  </Page>',
    '</Document>',
  ].join('\n');
    }
