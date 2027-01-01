import { useLayoutEffect, useRef } from 'react';

// An equation from a Word or EPUB file. The server sends its shape as a small tree and the same thing as one line of text
// ("(a + b)/(2c)"). What is seen is the browser's own MathML, inside a shadow root. The line of text stays in the page at
// no size, so the paragraph's text is exactly what the server has (a question about it finds it) and copying gives words.
const NS = 'http://www.w3.org/1998/Math/MathML';
const LEAVES = new Set(['mi', 'mn', 'mo', 'mtext']);
const SHAPES = new Set(['mrow', 'msup', 'msub', 'msubsup', 'mfrac', 'msqrt', 'mroot', 'mover', 'munder', 'munderover', 'mtable', 'mtr', 'mtd']);

export function drawMath(doc, node, depth = 0) {
  if (!node || depth > 60 || !(LEAVES.has(node.t) || SHAPES.has(node.t))) return doc.createElementNS(NS, 'mrow');
  const el = doc.createElementNS(NS, node.t);
  if (LEAVES.has(node.t)) el.textContent = node.v;
  else for (const c of node.c ?? []) el.append(drawMath(doc, c, depth + 1));
  if (node.t === 'mover' && /^[\u0300-\u036f¯→^~]$/.test(node.c?.[1]?.v ?? '')) el.setAttribute('accent', 'true');
  return el;
}

// alone: nothing else stands in its paragraph, so it is set at full size, as a formula on a line of its own is in print.
export default function Equation({ tree, text, alone = false }) {
  const host = useRef(null);
  useLayoutEffect(() => {
    const root = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' });
    const math = document.createElementNS(NS, 'math');
    if (alone) math.setAttribute('displaystyle', 'true');
    math.append(drawMath(document, tree));
    root.replaceChildren(math);
  }, [tree, alone]);
  return <span className="docx-math"><span className="docx-math-text" aria-hidden="true">{text}</span><span ref={host} /></span>;
}
