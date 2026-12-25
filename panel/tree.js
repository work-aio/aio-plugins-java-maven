// A tree like the one of an editor: with arrow keys, and a double click or Enter to run something.

const SVG = "http://www.w3.org/2000/svg";

export function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  // As text, never as HTML: names come from files that somebody else may have written.
  element.append(...children);
  return element;
}

/** One of the pictures in index.html. */
export function icon(name) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

/**
 * Items are `{ id, label }`, and as needed `icon`, `detail`, `title`, `children`, `checked` with
 * `check(on)`, and `run()`. `open` has the ids of those that are open.
 */
export function createTree(element, open, onOpen) {
  let items = [];
  let rows = [];
  let selected = null;

  function toggle(item, on) {
    if (!item.children || open.has(item.id) === on) return;
    if (on) open.add(item.id);
    else open.delete(item.id);
    onOpen();
    draw();
  }

  function select(id) {
    selected = id;
    for (const { item, row } of rows) {
      row.setAttribute("aria-selected", String(item.id === id));
      row.tabIndex = item.id === id ? 0 : -1;
    }
  }

  function rowOf(item, depth) {
    const isOpen = open.has(item.id);
    const row = make("div", { className: "row", title: item.title ?? "" });
    row.setAttribute("role", "treeitem");
    row.setAttribute("aria-level", String(depth + 1));
    row.style.setProperty("--depth", depth);
    const arrow = make("span", { className: "arrow" });
    if (item.children) {
      arrow.append(icon(isOpen ? "open" : "closed"));
      arrow.onclick = () => toggle(item, !open.has(item.id));
      row.setAttribute("aria-expanded", String(isOpen));
    }
    row.append(arrow);
    if (item.check) {
      const box = make("input", { type: "checkbox", checked: item.checked, tabIndex: -1, onchange: () => item.check(box.checked) });
      box.setAttribute("aria-label", item.label);
      row.append(box);
    } else if (item.icon) row.append(icon(item.icon));
    row.append(make("span", { className: "label" }, item.label, ...(item.detail ? [make("span", { className: "detail" }, ` ${item.detail}`)] : [])));
    if (item.run) {
      const button = make("button", { type: "button", className: "run", title: `Run ${item.label}`, tabIndex: -1, onclick: () => item.run() }, icon("run"));
      button.setAttribute("aria-label", `Run ${item.label}`);
      row.append(button);
    }
    row.onclick = (event) => {
      select(item.id);
      row.focus();
      if (item.check && event.target.tagName !== "INPUT") row.querySelector("input").click();
    };
    row.ondblclick = (event) => {
      if (event.target.closest(".arrow, .run")) return;
      if (item.run) item.run();
      else toggle(item, !open.has(item.id));
    };
    return row;
  }

  function draw() {
    const hadFocus = element.contains(document.activeElement);
    rows = [];
    const add = (list, depth) => {
      for (const item of list) {
        rows.push({ item, depth, row: rowOf(item, depth) });
        if (item.children && open.has(item.id)) add(item.children, depth + 1);
      }
    };
    add(items, 0);
    element.replaceChildren(...rows.map(({ row }) => row));
    select(rows.some(({ item }) => item.id === selected) ? selected : rows[0]?.item.id);
    if (hadFocus) rows.find(({ item }) => item.id === selected)?.row.focus();
  }

  element.addEventListener("keydown", (event) => {
    const at = rows.findIndex(({ item }) => item.id === selected);
    if (at < 0 || event.metaKey || event.ctrlKey || event.altKey) return;
    const { item, depth } = rows[at];
    const go = (index) => {
      if (!rows[index]) return;
      select(rows[index].item.id);
      rows[index].row.focus();
    };
    if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(rows.length - 1);
    else if (event.key === "ArrowRight") item.children && !open.has(item.id) ? toggle(item, true) : item.children?.length && go(at + 1);
    else if (event.key === "ArrowLeft") {
      if (item.children && open.has(item.id)) toggle(item, false);
      else go(rows.findLastIndex((row, index) => index < at && row.depth < depth));
    } else if (event.key === "Enter" || event.key === " ") {
      if (item.check) rows[at].row.querySelector("input").click();
      else if (item.run && event.key === "Enter") item.run();
      else toggle(item, !open.has(item.id));
    } else return;
    event.preventDefault();
  });

  return {
    show(next) {
      items = next;
      draw();
    },
  };
}
