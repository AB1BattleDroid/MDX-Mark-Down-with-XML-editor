function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtmlText(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function maskEscapes(text) {
  const escaped = [];
  const masked = text.replace(/\\(.)/g, (_, char) => {
    const idx = escaped.length;
    escaped.push(char);
    return `%%ESC_${idx}%%`;
  });
  return { masked, escaped };
}

function unmaskEscapes(text, escaped) {
  return text.replace(/%%ESC_(\d+)%%/g, (_, idx) => {
    const ch = escaped[Number(idx)] ?? '';
    return escapeHtmlText(ch);
  });
}

function applyBehaviors(html, rule, isInline = false) {
  let out = html;

  if (rule.highlightColor) {
    out = `<span style="background: ${rule.highlightColor}; padding: 0 0.2em; border-radius: 3px;">${out}</span>`;
  }

  if (rule.badgeColor) {
    out = `<span class="mdx-badge" style="background: ${rule.badgeColor};">${out}</span>`;
  }

  if (rule.collapsible && !isInline) {
    out = `<details class="mdx-collapse"><summary>Click to expand</summary><div>${out}</div></details>`;
  }

  if (rule.copyable) {
    out = isInline
      ? `<span class="copy-inline"><span class="copy-content">${out}</span><button type="button" class="copy-btn" onclick="copyText(this)">Copy</button></span>`
      : `<div class="copy-block"><div class="copy-content">${out}</div><button type="button" class="copy-btn" onclick="copyText(this)">Copy</button></div>`;
  }

  if (rule.hideOnPrint) {
    const tag = isInline ? 'span' : 'div';
    out = `<${tag} class="no-print">${out}</${tag}>`;
  }

  return out;
}

function buildRuleInlineCss(rule, docFont, docSize) {
  const parts = [];
  const fontFamily = rule.font || docFont;
  const fontSize = rule.size || docSize;
  const fontWeight = rule.weight || 'normal';

  parts.push(`font-family: '${fontFamily}', sans-serif`);
  parts.push(`font-size: ${fontSize}`);
  parts.push(`font-weight: ${fontWeight}`);

  if (rule.align) {
    parts.push(`text-align: ${rule.align}`);
  }
  if (rule.lineHeight) {
    parts.push(`line-height: ${rule.lineHeight}`);
  }
  if (rule.hangingIndent) {
    parts.push(`padding-left: ${rule.hangingIndent}`);
    parts.push(`text-indent: calc(-1 * ${rule.hangingIndent})`);
  } else if (rule.indent) {
    parts.push(`text-indent: ${rule.indent}`);
  }

  return parts.join('; ') + ';';
}

function resolveStyleRules(token, styleRules) {
  const exact = styleRules.find((r) => r.target === token);
  if (exact) return [exact];

  const sorted = [...styleRules]
    .filter((r) => r.target)
    .sort((a, b) => b.target.length - a.target.length);

  const matched = [];
  let i = 0;

  while (i < token.length) {
    const hit = sorted.find((r) => token.startsWith(r.target, i));
    if (!hit) return null;
    matched.push(hit);
    i += hit.target.length;
  }

  return matched;
}

function renderMatchedRules(innerHtml, matchedRules, docFont, docSize, isInline = true) {
  let out = innerHtml;
  const primary = matchedRules[0];

  if (primary) {
    const hasBlockFormatting = Boolean(
      primary.align || primary.lineHeight || primary.indent || primary.hangingIndent
    );
    const tag = hasBlockFormatting && !isInline ? 'div' : isInline ? 'span' : 'div';
    const css = buildRuleInlineCss(primary, docFont, docSize);
    out = `<${tag} style="${css}">${out}</${tag}>`;
  }

  for (const rule of matchedRules) {
    out = applyBehaviors(out, rule, isInline);
  }

  return out;
}

const knownLayoutTags = ['Page', 'Grid', 'CalloutBox', 'PinnedBottom', 'Spacer'];

function findClosingAngle(str, startIdx) {
  let depth = 1;
  let i = startIdx;
  while (i < str.length) {
    if (str[i] === '<') {
      if (/^<(\++|-+)\s+/.test(str.slice(i))) {
        depth += 1;
      }
    } else if (str[i] === '>') {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function parseNestedDelimiters(input, styleRules, docFont, docSize, stepUnit = '1pt') {
  const tokensFromRules = styleRules.map((r) => r.target).filter(Boolean);
  const compoundTokens = [];

  const singleTargets = tokensFromRules.filter((t) => t.length === 1);
  for (let a = 0; a < singleTargets.length; a += 1) {
    for (let b = 0; b < singleTargets.length; b += 1) {
      if (a !== b) {
        compoundTokens.push(`${singleTargets[a]}${singleTargets[b]}`);
      }
    }
  }

  const symbolTokens = [...new Set([...tokensFromRules, ...compoundTokens])].sort(
    (a, b) => b.length - a.length
  );

  function findClosingSymbol(str, startIdx, token) {
    let i = startIdx;
    while (i <= str.length - token.length) {
      if (str.startsWith(token, i)) return i;
      i += 1;
    }
    return -1;
  }

  function scan(segment) {
    let out = '';
    let i = 0;

    while (i < segment.length) {
      if (segment[i] === '<') {
        const isLayoutTag = knownLayoutTags.some((tag) =>
          new RegExp(`^<\\/?${tag}\\b`, 'i').test(segment.slice(i))
        );

        if (!isLayoutTag) {
          const opMatch = segment.slice(i + 1).match(/^(\++|-+)\s+/);
          if (opMatch) {
            const ops = opMatch[1];
            const contentStart = i + 1 + opMatch[0].length;
            const closeIdx = findClosingAngle(segment, contentStart);

            if (closeIdx !== -1) {
              const delta = (ops.startsWith('+') ? 1 : -1) * ops.length;
              const innerHtml = scan(segment.slice(contentStart, closeIdx));
              out += `<span class="mdx-size-mod" style="font-size: calc(1em + (${delta}) * ${stepUnit});">${innerHtml}</span>`;
              i = closeIdx + 1;
              continue;
            }
          }
        }
      }

      const matchedToken = symbolTokens.find((tok) => segment.startsWith(tok, i));
      if (matchedToken) {
        const contentStart = i + matchedToken.length;
        const closeIdx = findClosingSymbol(segment, contentStart, matchedToken);

        if (closeIdx !== -1) {
          const innerHtml = scan(segment.slice(contentStart, closeIdx));
          const resolvedRules = resolveStyleRules(matchedToken, styleRules);
          if (resolvedRules && resolvedRules.length > 0) {
            const hasBlockProp = resolvedRules.some(
              (r) =>
                r.type === 'quote' &&
                (r.align || r.lineHeight || r.indent || r.hangingIndent)
            );
            out += renderMatchedRules(innerHtml, resolvedRules, docFont, docSize, !hasBlockProp);
          } else {
            out += `<span data-mdx-delim="${escapeHtmlText(matchedToken)}">${innerHtml}</span>`;
          }
          i = closeIdx + matchedToken.length;
          continue;
        }
      }

      out += segment[i];
      i += 1;
    }

    return out;
  }

  return scan(input);
}

export function buildCombinedDelimiter(activeFlags, styleRules) {
  const matchedSymbols = [];

  for (const rule of styleRules) {
    if (!rule.target) continue;
    if (rule.copyable && activeFlags.includes('copyable')) {
      matchedSymbols.push(rule.target);
    }
    if (rule.hideOnPrint && activeFlags.includes('hideOnPrint')) {
      matchedSymbols.push(rule.target);
    }
  }

  return [...new Set(matchedSymbols)].join('');
}

export function serializeStyledSpan(text, activeFlags, styleRules) {
  const prefix = buildCombinedDelimiter(activeFlags, styleRules);
  if (!prefix) return text;
  return `${prefix} ${text} ${prefix}`;
}

function extractAndLinkFootnotes(text) {
  const definitions = new Map();

  let out = text.replace(/^\[\^([^\]]+)\]:\s*(.+)$/gm, (_, id, content) => {
    definitions.set(id.trim(), content.trim());
    return '';
  });

  if (definitions.size === 0) return out;

  out = out.replace(/\[\^([^\]]+)\]/g, (_, rawId) => {
    const id = rawId.trim();
    if (!definitions.has(id)) return `[^${id}]`;
    return `<sup class="fn-ref"><a id="fnref-${id}" href="#fn-${id}">[${id}]</a></sup>`;
  });

  const items = [...definitions.entries()]
    .map(
      ([id, content]) =>
        `<li id="fn-${id}">${content} <a href="#fnref-${id}" class="fn-backref" aria-label="Back to content">↩</a></li>`
    )
    .join('\n');

  out += `\n<section class="mdx-footnotes"><hr /><ol>${items}</ol></section>\n`;
  return out;
}

function parseAlignments(separatorLine) {
  return separatorLine
    .trim()
    .slice(1, -1)
    .split('|')
    .map((cell) => {
      const trimmed = cell.trim();
      const left = trimmed.startsWith(':');
      const right = trimmed.endsWith(':');
      if (left && right) return 'center';
      if (right) return 'right';
      if (left) return 'left';
      return 'left';
    });
}

function parseGFM(text) {
  let out = text;

  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  out = out.replace(
    /^(\s*)[-*+]\s+\[([ xX])\]\s+(.+)$/gm,
    (_, indent, checked, label) => {
      const checkedAttr = checked.toLowerCase() === 'x' ? 'checked' : '';
      return `${indent}<div class="gfm-task"><input type="checkbox" disabled ${checkedAttr} /> <span>${label}</span></div>`;
    }
  );

  out = out.replace(/((?:^\|.*\|\s*\n)+)/gm, (tableBlock) => {
    const rows = tableBlock
      .trim()
      .split('\n')
      .map((r) => r.trim());
    if (rows.length < 2) return tableBlock;
    if (!/^\|(?:\s*:?-{3,}:?\s*\|)+$/.test(rows[1])) return tableBlock;

    const alignments = parseAlignments(rows[1]);

    const parseRow = (row) =>
      row
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim());

    const headers = parseRow(rows[0])
      .map((cell, idx) => {
        const align = alignments[idx] || 'left';
        return `<th style="text-align: ${align};">${cell}</th>`;
      })
      .join('');

    const bodyRows = rows
      .slice(2)
      .map((row) => {
        const cells = parseRow(row)
          .map((cell, idx) => {
            const align = alignments[idx] || 'left';
            return `<td style="text-align: ${align};">${cell}</td>`;
          })
          .join('');
        return `<tr>${cells}</tr>`;
      })
      .join('');

    return `<table class="gfm-table"><thead><tr>${headers}</tr></thead><tbody>${bodyRows}</tbody></table>\n`;
  });

  out = extractAndLinkFootnotes(out);

  out = out.replace(
    /(^|[\s(>])(https?:\/\/[^\s<)]+)/g,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>'
  );

  return out;
}

function wrapParagraphs(html) {
  const blockStartRegex =
    /^(?:<(?:h[1-6]|p|div|figure|figcaption|ul|ol|li|table|thead|tbody|tr|th|td|blockquote|pre|section|hr|details|summary)\b|%%CODE_BLOCK_\d+%%)/i;

  return html
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (blockStartRegex.test(trimmed)) return trimmed;
      return `<p>${trimmed.replace(/\n/g, ' ')}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

function parseDefaultMarkdown(text) {
  let out = text;

  out = out.replace(/ {2,}$/gm, '<br />');
  out = out.replace(/^(?:---|\*\*\*)\s*$/gm, '<hr class="md-hr" />');

  out = out.replace(/^(#{1,6})\s+(.+)$/gm, (_, hashes, title) => {
    const level = hashes.length;
    return `<h${level}>${title.trim()}</h${level}>`;
  });

  out = out.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
    (_, alt, src, title) => {
      const titleAttr = title ? ` title="${title}"` : '';
      return `<img src="${src}" alt="${alt}"${titleAttr} style="max-width: 100%; height: auto;" />`;
    }
  );

  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
    (_, label, href, title) => {
      const titleAttr = title ? ` title="${title}"` : '';
      return `<a href="${href}"${titleAttr} target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
  );

  out = out
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\w)__([^_]+)__(?!\w)/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/(?<!\w)_([^_]+)_(?!\w)/g, '<em>$1</em>');

  out = out.replace(/^>\s+(.+)$/gm, '<blockquote>$1</blockquote>');

  out = out.replace(/^\s*\d+\.\s+(.+)$/gm, '<oli>$1</oli>');
  out = out.replace(
    /((?:<oli>.*<\/oli>\n?)+)/g,
    (match) => `<ol>${match.replace(/<\/?oli>/g, (tag) => tag.replace('oli', 'li'))}</ol>`
  );

  out = out.replace(/^[-*+]\s+(.+)$/gm, '<li>$1</li>');
  out = out.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');

  return wrapParagraphs(out);
}

export function parseCustomMDX(input) {
  const docMatch = input.match(/<Document\s+([^>]+)>/i);
  const docFont = docMatch?.[1].match(/font="([^"]+)"/i)?.[1] || 'Arial';
  const docSize = docMatch?.[1].match(/size="([^"]+)"/i)?.[1] || '10pt';

  const styles = [];
  const styleRegex = /<Style\s+([^>]+)\/?>/gi;
  let styleMatch;
  while ((styleMatch = styleRegex.exec(input)) !== null) {
    const attrs = styleMatch[1];
    const font = attrs.match(/font="([^"]+)"/i)?.[1];
    const size = attrs.match(/size="([^"]+)"/i)?.[1];
    if (!font || !size) continue;

    styles.push({
      target: attrs.match(/target="([^"]+)"/i)?.[1] || null,
      type: attrs.match(/type="([^"]+)"/i)?.[1] || 'line',
      role: attrs.match(/role="([^"]+)"/i)?.[1] || null,
      align: attrs.match(/align="([^"]+)"/i)?.[1] || null,
      lineHeight: attrs.match(/(?:line-height|lineHeight)="([^"]+)"/i)?.[1] || null,
      indent: attrs.match(/indent="([^"]+)"/i)?.[1] || null,
      hangingIndent:
        attrs.match(/(?:hanging-indent|hangingIndent)="([^"]+)"/i)?.[1] || null,
      weight: attrs.match(/weight="([^"]+)"/i)?.[1] || 'normal',
      font,
      size,
      copyable: /\bcopyable(?:="true")?\b/i.test(attrs),
      collapsible: /\bcollapsible(?:="true")?\b/i.test(attrs),
      badgeColor: attrs.match(/badge="([^"]+)"/i)?.[1] || null,
      highlightColor: attrs.match(/highlight="([^"]+)"/i)?.[1] || null,
      hideOnPrint: /print="hide"/i.test(attrs),
    });
  }

  styles.sort((a, b) => (b.target?.length || 0) - (a.target?.length || 0));

  const images = {};
  const imgRegex = /<Image\s+([^>]+)\/?>/gi;
  let imgMatch;
  while ((imgMatch = imgRegex.exec(input)) !== null) {
    const attrs = imgMatch[1];
    const id = attrs.match(/id="([^"]+)"/i)?.[1];
    const mode = attrs.match(/mode="([^"]+)"/i)?.[1] || 'block';
    const width = attrs.match(/width="([^"]+)"/i)?.[1] || 'auto';
    const height = attrs.match(/height="([^"]+)"/i)?.[1] || 'auto';
    const align = attrs.match(/align="([^"]+)"/i)?.[1] || 'left';
    const gap = attrs.match(/gap="([^"]+)"/i)?.[1] || '0.15in';
    const caption = attrs.match(/caption="([^"]+)"/i)?.[1] || '';
    const data = attrs.match(/data="([^"]+)"/i)?.[1] || '';

    if (id && data) {
      images[id] = { id, mode, width, height, align, gap, caption, data };
    }
  }

  let body = input
    .replace(/<Document[^>]*>/gi, '')
    .replace(/<\/Document>/gi, '')
    .replace(/<Style[^>]*\/?>/gi, '')
    .replace(/<Image[^>]*\/?>/gi, '');

  const codeBlocks = [];
  body = body.replace(/```(\w*)\n([\s\S]*?)```/g, (_, _lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="gfm-code"><code>${escapeHtmlText(code)}</code></pre>`);
    return `%%CODE_BLOCK_${idx}%%`;
  });

  const inlineCodes = [];
  body = body.replace(/`([^`]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(`<code class="gfm-inline-code">${escapeHtmlText(code)}</code>`);
    return `%%INLINE_CODE_${idx}%%`;
  });

  const { masked, escaped } = maskEscapes(body);
  body = masked;

  body = body.replace(/^\s*<\/>\s*$/gm, '<div class="page-break"></div>');

  const overriddenLineTargets = new Set();
  body = body
    .split('\n')
    .map((line) => {
      let result = line;

      for (const rule of styles) {
        if (rule.type !== 'line' || !rule.target) continue;
        const escapedTarget = escapeRegex(rule.target);
        const lineRegex = new RegExp(`^\\s*${escapedTarget}\\s+(.+)$`);
        const lineMatch = result.match(lineRegex);

        if (lineMatch) {
          overriddenLineTargets.add(rule.target);
          let content = parseNestedDelimiters(lineMatch[1], styles, docFont, docSize);

          if ((rule.role === 'header' || rule.role === 'footer') && content.includes('|')) {
            const parts = content.split('|').map((p) => p.trim());
            content = `<div class="hf-cols"><span>${parts[0] || ''}</span><span>${parts[1] || ''}</span><span>${parts[2] || ''}</span></div>`;
          }

          const css = `${buildRuleInlineCss(rule, docFont, docSize)} text-align: ${rule.align || 'left'};`;
          if (rule.role === 'header') {
            result = `<div class="doc-header" style="${css}">${applyBehaviors(content, rule, false)}</div>`;
          } else if (rule.role === 'footer') {
            result = `<div class="doc-footer" style="${css}">${applyBehaviors(content, rule, false)}</div>`;
          } else {
            result = applyBehaviors(
              `<div style="${css} margin: 0 0 0.4em 0;">${content}</div>`,
              rule,
              false
            );
          }
        }
      }

      if (!result.startsWith('<div class="doc-header"') && !result.startsWith('<div class="doc-footer"')) {
        result = parseNestedDelimiters(result, styles, docFont, docSize);
      }

      return result;
    })
    .join('\n');

  body = body.replace(/\[img:([a-zA-Z0-9_-]+)\]/g, (fullMatch, id) => {
    const img = images[id];
    if (!img) return fullMatch;

    const sizeStyle = `width: ${img.width}; height: ${img.height};`;
    const imgEl = `<img src="${img.data}" alt="${img.caption || img.id}" style="${sizeStyle} max-width: 100%;" />`;

    if (img.mode === 'inline') {
      return img.caption
        ? `<span class="img-inline-cap">${imgEl}<span class="img-caption-inline">${escapeHtmlText(img.caption)}</span></span>`
        : `<img src="${img.data}" alt="${img.id}" style="${sizeStyle} display: inline; vertical-align: middle;" />`;
    }

    if (img.mode === 'wrap-left' || img.mode === 'wrap-right') {
      const isLeft = img.mode === 'wrap-left';
      const floatSide = isLeft ? 'left' : 'right';
      const marginRule = isLeft
        ? `0 ${img.gap} ${img.gap} 0`
        : `0 0 ${img.gap} ${img.gap}`;

      if (img.caption) {
        return `<figure class="img-figure" style="float: ${floatSide}; margin: ${marginRule}; width: ${img.width === 'auto' ? '220px' : img.width};">${imgEl}<figcaption class="img-caption">${escapeHtmlText(img.caption)}</figcaption></figure>`;
      }
      return `<img src="${img.data}" alt="${img.id}" style="${sizeStyle} float: ${floatSide}; margin: ${marginRule};" />`;
    }

    const marginMap = {
      left: '0 auto 0 0',
      center: '0 auto',
      right: '0 0 0 auto',
    };
    const margin = marginMap[img.align] || marginMap.left;

    if (img.caption) {
      return `<figure class="img-figure" style="margin: 0.6em ${margin}; clear: both; width: fit-content; max-width: 100%; text-align: ${img.align};">${imgEl}<figcaption class="img-caption">${escapeHtmlText(img.caption)}</figcaption></figure>`;
    }

    return `<div style="margin: 0.5em 0; clear: both;"><img src="${img.data}" alt="${img.id}" style="${sizeStyle} display: block; margin: ${margin};" /></div>`;
  });

  body = parseGFM(body);
  body = parseDefaultMarkdown(body);

  if (!overriddenLineTargets.has('#')) {
    body = body.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');
  }

  if (!/<Page\b/i.test(body)) {
    body = `<div class="page" style="--doc-size: ${docSize}; padding: 0.75in;">${body}</div>`;
  }

  body = body
    .replace(
      /<Page\s+size="letter"\s+padding="([^"]+)"\s*>/gi,
      `<div class="page" style="--doc-size: ${docSize}; padding: $1;">`
    )
    .replace(/<\/Page>/gi, '</div>')
    .replace(/<Spacer\s*\/>/gi, '<span class="spacer"></span>')
    .replace(
      /<Grid\s+cols=\{(\d+)\}\s+gap="([^"]+)"\s*>/gi,
      `<div style="display: grid; grid-template-columns: repeat($1, 1fr); gap: $2;">`
    )
    .replace(/<\/Grid>/gi, '</div>')
    .replace(
      /<CalloutBox\s+bo
