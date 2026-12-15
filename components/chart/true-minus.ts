import { MINUS } from "@/lib/shared/format";

/**
 * A hyphen standing for a minus: at the start of the text or after a space or "(", right before a digit ("-0.11%",
 * "Last: 0.2035 (-0.41%)"). A hyphen between digits, as in a date ("2026-12-13"), is not one.
 */
const HYPHEN_FIGURE = /(^|[\s(])-(?=\d)/g;

/** The text with each hyphen-minus of a figure written as a true minus (U+2212); other text unchanged. */
export function trueMinus(text: string): string {
  return text.replace(HYPHEN_FIGURE, `$1${MINUS}`);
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
