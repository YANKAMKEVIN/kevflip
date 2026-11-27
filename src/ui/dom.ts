/** Petit utilitaire de construction DOM typé. */
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k === 'html') el.innerHTML = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== false && c !== undefined) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
}

export function button(label: string, onClick: () => void, opts: { testid?: string; cls?: string; disabled?: boolean } = {}): HTMLButtonElement {
  return h('button', { class: `btn ${opts.cls ?? ''}`.trim(), 'data-testid': opts.testid, disabled: opts.disabled, onclick: () => onClick() }, label);
}

export function setScreen(name: string): void {
  document.body.dataset.screen = name;
}
