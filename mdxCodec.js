export function loadSource(rawSource) {
  const docMatch = rawSource.match(/<Document\s+([^>]+)>/i);
  const config = {
    font: docMatch?.[1].match(/font="([^"]+)"/i)?.[1] || 'Arial',
    size: docMatch?.[1].match(/size="([^"]+)"/i)?.[1] || '10pt',
  };

  let body = rawSource
    .replace(/<\/?Document[^>]*>/gi, '')
    .replace(/<Style[^>]*\/?>/gi, '')
    .replace(/<\/?Page[^>]*>/gi, '')
    .trim();

  // </> page breaks
  body = body.replace(/^\s*<\/>\s*$/gm, '<div data-mdx-page-break="true" class="mdx-page-break"></div>');

  // <+ ... > / <- ... > size modifiers
  body = body.replace(/<(\++|-+)\s+([^<>]+?)>/g, (_, ops, inner) => {
    const delta = (ops.startsWith('+') ? 1 : -1) * ops.length;
    return `<span data-size-delta="${delta}" style="font-size: calc(1em + (${delta}) * 1pt);">${inner.trim()}</span>`;
  });

  // Basic headings & bold
  body = body
    .replace(/^###\s+(.+)$/gm, '<h3>$1</h3>')
    .replace(/^##\s+(.+)$/gm, '<h2>$1</h2>')
    .replace(/^#\s+(.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const html = body
    .split(/\n{2,}/)
    .map((block) => {
      const t = block.trim();
      if (!t) return '';
      if (/^<(?:h[1-6]|div)\b/i.test(t)) return t;
      return `<p>${t.replace(/\n/g, ' ')}</p>`;
    })
    .filter(Boolean)
    .join('\n');

  return { config, html };
}

function serializeInline(nodes = []) {
  return nodes
    .map((n) => {
      if (n.type === 'text') {
        let text = n.text || '';
        if (n.marks?.some((m) => m.type === 'bold')) {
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

export function serializeDoc(docJson, config) {
  const bodyLines = (docJson.content || [])
    .map((node) => {
      if (node.type === 'pageBreak') return '</>';
      if (node.type === 'heading') {
        return `${'#'.repeat(node.attrs?.level || 1)} ${serializeInline(node.content)}`;
      }
      if (node.type === 'paragraph') {
        return serializeInline(node.content);
      }
      return '';
    })
    .filter((line) => line !== undefined);

  return [
    `<Document font="${config.font}" size="${config.size}">`,
    '  <Page size="letter" padding="0.75in">',
    bodyLines.join('\n\n'),
    '  </Page>',
    '</Document>',
  ].join('\n');
}
