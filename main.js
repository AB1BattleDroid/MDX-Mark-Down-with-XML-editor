import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { PageBreakNode, SizeStepNode } from './mdxNodes.js';
import { loadSource, serializeDoc } from './mdxCodec.js';

const initialSource = `<Document font="Arial" size="10pt">
  <Page size="letter" padding="0.75in">
    # References
    **<-- The nature of the atom >**

    </>

    # Page Two
    Vanilla JS Tiptap editor without React.
  </Page>
</Document>`;

const { config, html } = loadSource(initialSource);

const visualWrap = document.getElementById('visual-wrap');
const sourceBox = document.getElementById('source-box');
visualWrap.style.fontFamily = config.font;
visualWrap.style.fontSize = config.size;
sourceBox.value = initialSource;

const editor = new Editor({
  element: document.getElementById('editor'),
  extensions: [StarterKit, PageBreakNode, SizeStepNode],
  content: html,
  onUpdate({ editor: ed }) {
    sourceBox.value = serializeDoc(ed.getJSON(), config);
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

document.getElementById('btn-minus').addEventListener('click', () => applySizeDelta(-1));
document.getElementById('btn-plus').addEventListener('click', () => applySizeDelta(1));
document.getElementById('btn-break').addEventListener('click', () => {
  editor.chain().focus().insertContent({ type: 'pageBreak' }).run();
});

let showingSource = false;
document.getElementById('btn-toggle').addEventListener('click', () => {
  showingSource = !showingSource;
  if (showingSource) {
    sourceBox.value = serializeDoc(editor.getJSON(), config);
    visualWrap.style.display = 'none';
    sourceBox.style.display = 'block';
    document.getElementById('btn-toggle').textContent = 'Toggle Visual';
  } else {
    const next = loadSource(sourceBox.value);
    visualWrap.style.fontFamily = next.config.font;
    visualWrap.style.fontSize = next.config.size;
    editor.commands.setContent(next.html);
    visualWrap.style.display = 'block';
    sourceBox.style.display = 'none';
    document.getElementById('btn-toggle').textContent = 'Toggle Source';
  }
});
  
