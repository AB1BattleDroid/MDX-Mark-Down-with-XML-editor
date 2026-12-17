import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { PageBreakNode, SizeStepNode, HighlightMark } from './mdxNodes.js';
import { loadSource, serializeDoc } from './mdxCodec.js';

const initialSource = `<Document font="Arial" size="10pt">
  <Page size="letter" padding="0.75in">
    # Document Title
    Start typing here with **bold**, *italic*, ==highlights==, or size steps.

    </>

    ## Page Two
    Use the toolbar above to format text or upload/download an .mdx file.
  </Page>
</Document>`;

let currentDoc = loadSource(initialSource);

const visualWrap = document.getElementById('visual-wrap');
const sourceBox = document.getElementById('source-box');
const fontSelect = document.getElementById('font-select');
const headingSelect = document.getElementById('heading-select');
const fileInput = document.getElementById('file-input');

function syncCanvasAppearance() {
  visualWrap.style.fontFamily = currentDoc.config.font;
  visualWrap.style.fontSize = currentDoc.config.size;
  fontSelect.value = currentDoc.config.font;
}

syncCanvasAppearance();
sourceBox.value = initialSource;

const editor = new Editor({
  element: document.getElementById('editor'),
  extensions: [StarterKit, PageBreakNode, SizeStepNode, HighlightMark],
  content: currentDoc.html,
  onUpdate({ editor: ed }) {
    sourceBox.value = serializeDoc(
      ed.getJSON(),
      currentDoc.config,
      currentDoc.styles
    );
  },
});

function applySizeDelta(delta) {
  const { from, to } = editor.state.selection;
  const selectedText = editor.state.doc.textBetween(from, to, ' ');
  if (!selectedText) return;

  editor
    .chain()
    .focus()
    .deleteSelection()
    .insertContent({
      type: 'sizeStep',
      attrs: { delta },
      content: [{ type: 'text', text: selectedText }],
    })
    .run();
}

headingSelect.addEventListener('change', (e) => {
  const val = e.target.value;
  if (val === 'paragraph') {
    editor.chain().focus().setParagraph().run();
  } else {
    const level = Number(val.replace('h', ''));
    editor.chain().focus().toggleHeading({ level }).run();
  }
});

fontSelect.addEventListener('change', (e) => {
  currentDoc.config.font = e.target.value;
  syncCanvasAppearance();
  sourceBox.value = serializeDoc(
    editor.getJSON(),
    currentDoc.config,
    currentDoc.styles
  );
});

document.getElementById('btn-bold').addEventListener('click', () => {
  editor.chain().focus().toggleBold().run();
});

document.getElementById('btn-italic').addEventListener('click', () => {
  editor.chain().focus().toggleItalic().run();
});

document.getElementById('btn-highlight').addEventListener('click', () => {
  editor.chain().focus().toggleMark('mdxHighlight', { color: '#fef08a' }).run();
});

document.getElementById('btn-indent').addEventListener('click', () => {
  editor.chain().focus().toggleBlockquote().run();
});

document.getElementById('btn-outdent').addEventListener('click', () => {
  editor.chain().focus().lift('blockquote').run();
});

document.getElementById('btn-minus').addEventListener('click', () => applySizeDelta(-1));
document.getElementById('btn-plus').addEventListener('click', () => applySizeDelta(1));

document.getElementById('btn-break').addEventListener('click', () => {
  editor.chain().focus().insertContent({ type: 'pageBreak' }).run();
});

// Upload .mdx file
document.getElementById('btn-upload').addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const raw = String(reader.result || '');
    currentDoc = loadSource(raw);
    syncCanvasAppearance();
    editor.commands.setContent(currentDoc.html);
    sourceBox.value = serializeDoc(
      editor.getJSON(),
      currentDoc.config,
      currentDoc.styles
    );
    fileInput.value = '';
  };
  reader.readAsText(file);
});

// Download .mdx file
document.getElementById('btn-download').addEventListener('click', () => {
  const mdxContent = serializeDoc(
    editor.getJSON(),
    currentDoc.config,
    currentDoc.styles
  );
  sourceBox.value = mdxContent;

  const blob = new Blob([mdxContent], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'document.mdx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

// Toggle Visual vs Raw Source
let showingSource = false;
document.getElementById('btn-toggle').addEventListener('click', () => {
  showingSource = !showingSource;
  if (showingSource) {
    sourceBox.value = serializeDoc(
      editor.getJSON(),
      currentDoc.config,
      currentDoc.styles
    );
    visualWrap.style.display = 'none';
    sourceBox.style.display = 'block';
    document.getElementById('btn-toggle').textContent = 'Visual View';
  } else {
    currentDoc = loadSource(sourceBox.value);
    syncCanvasAppearance();
    editor.commands.setContent(currentDoc.html);
    visualWrap.style.display = 'block';
    sourceBox.style.display = 'none';
    document.getElementById('btn-toggle').textContent = 'Source View';
  }
});
