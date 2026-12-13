import { MINUS } from "@/lib/format";

/** A figure that starts with a hyphen standing for a minus: "-0.11%", "-1.2". */
const HYPHEN_FIGURE = /^-(?=\d)/;

/** The text of one node with a leading hyphen-minus of a figure written as a true minus (U+2212); other text unchanged. */
export function trueMinus(text: string): string {
  return text.replace(HYPHEN_FIGURE, MINUS);
}

/**
 * Keeps the figures the chart widget draws in its HTML legend (its bar change prints "-0.11%") in the app's signed
 * format, a true minus, as every other figure of the app. Watches `root` and rewrites text nodes as the widget redraws
 * them. Returns the function that stops watching.
 */
export function keepTrueMinus(root: HTMLElement): () => void {
  const fix = (node: Node) => {
    if (node.nodeType !== Node.TEXT_NODE || node.textContent === null) return;
    const next = trueMinus(node.textContent);
    if (next !== node.textContent) node.textContent = next;
  };
  const walk = (node: Node) => {
    fix(node);
    node.childNodes.forEach(walk);
  };
  walk(root);
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") fix(record.target);
      record.addedNodes.forEach(walk);
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true });
  return () => observer.disconnect();
}
