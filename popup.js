const Char_Box = document.getElementById("charSelect");
const Char_Select_Ui = document.getElementById("charSelectUi");
const Char_Button = document.getElementById("charTrigger");
const Char_Label = document.getElementById("charLabel");
const Char_Menu = document.getElementById("charMenu");
const Search_Box = document.getElementById("search");
const List_Box = document.getElementById("comboList");
const Msg_Pop = "POP";
const Msg_List = "LIST";
const Msg_Link = "LINK";
const Msg_In = "IN";

let Combo_List = [];
let Pick_Set = new Set();

async function tabNow() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("タブが見つかりません");
  return tab;
}

async function send(type, payload = {}) {
  const tab = await tabNow();
  return await chrome.tabs.sendMessage(tab.id, { type, ...payload });
}

function pop(text, kind = "success") {
  send(Msg_Pop, { text, kind }).catch(error => {
    console.warn("EX KenPu: notice failed", error);
  });
}

function nowCombos() {
  const char = Char_Box.value;
  const q = Search_Box.value.trim().toLowerCase();
  return Combo_List
    .filter(x => x.char === char)
    .filter(x => !q || String(x.summary || "").toLowerCase().includes(q));
}

function setCharMenu(open) {
  Char_Select_Ui.classList.toggle("open", open);
  Char_Button.setAttribute("aria-expanded", String(open));
}

function syncCharUi() {
  const current = Char_Box.value || "";
  Char_Label.textContent = current;

  Char_Menu.querySelectorAll(".char-select__option").forEach(option => {
    const selected = option.dataset.char === current;
    option.classList.toggle("selected", selected);
    option.setAttribute("aria-selected", String(selected));
  });
}

function chooseChar(char) {
  Char_Box.value = char;
  syncCharUi();
  setCharMenu(false);
  Char_Button.focus();
  drawCombos();
}

function setEmpty(text) {
  const el = document.createElement("div");
  el.className = "empty";
  el.textContent = text;
  List_Box.replaceChildren(el);
}

function makeCharOption(char) {
  const option = document.createElement("option");
  option.value = char;
  option.textContent = char;
  return option;
}

function makeCharButton(char) {
  const button = document.createElement("button");
  button.className = "char-select__option";
  button.type = "button";
  button.setAttribute("role", "option");
  button.dataset.char = char;
  button.textContent = char;
  return button;
}

function makeComboNode(x) {
  const key = `${x.char}::${x.id}`;
  const isSelected = Pick_Set.has(key);
  const fav = x.fav ? "★ " : "";
  const mode = x.mode === "M" ? "モダン" : x.mode === "C" ? "クラシック" : "";
  const dmg = x.damage ? `${x.damage}ダメ` : "";
  const meta = [mode, dmg].filter(Boolean).join(" / ");

  const el = document.createElement("div");
  el.className = "combo";
  el.dataset.key = key;
  el.classList.toggle("selected", isSelected);

  const mark = document.createElement("div");
  mark.className = "mark";

  const body = document.createElement("div");

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = fav + (x.summary || "無題コンボ");
  body.append(title);

  if (meta) {
    const metaEl = document.createElement("div");
    metaEl.className = "meta";
    metaEl.textContent = meta;
    body.append(metaEl);
  }

  el.append(mark, body);
  return el;
}

function drawChars() {
  const chars = [...new Set(Combo_List.map(x => x.char))];
  const current = Char_Box.value;

  Char_Box.replaceChildren(...chars.map(makeCharOption));

  if (chars.includes(current)) Char_Box.value = current;

  Char_Menu.replaceChildren(...chars.map(makeCharButton));

  syncCharUi();
}

function drawCombos() {
  const arr = nowCombos();

  if (!arr.length) {
    setEmpty("保存済みコンボがありません");
    return;
  }

  List_Box.replaceChildren(...arr.map(makeComboNode));
}

async function loadList() {
  try {
    const res = await send(Msg_List);
    if (!res?.ok) throw new Error();

    Combo_List = res.combos || [];
    Pick_Set.clear();
    drawChars();
    drawCombos();

  } catch (error) {
    console.warn("EX KenPu: combo list unavailable", error);
    setEmpty("拳譜ページを開いてから使ってください");
  }
}

Char_Button.addEventListener("click", () => {
  setCharMenu(!Char_Select_Ui.classList.contains("open"));
});

Char_Button.addEventListener("keydown", event => {
  if (event.key !== "ArrowDown" && event.key !== "Enter" && event.key !== " ") return;

  event.preventDefault();
  setCharMenu(true);
  Char_Menu.querySelector(".selected, .char-select__option")?.focus();
});

Char_Menu.addEventListener("click", event => {
  const option = event.target.closest(".char-select__option");
  if (!option) return;
  chooseChar(option.dataset.char);
});

Char_Menu.addEventListener("keydown", event => {
  const options = [...Char_Menu.querySelectorAll(".char-select__option")];
  const index = options.indexOf(document.activeElement);

  if (event.key === "Escape") {
    setCharMenu(false);
    Char_Button.focus();
    return;
  }

  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

  event.preventDefault();
  const next = event.key === "ArrowDown" ? index + 1 : index - 1;
  options[(next + options.length) % options.length]?.focus();
});

document.addEventListener("click", event => {
  if (!Char_Select_Ui.contains(event.target)) setCharMenu(false);
});

Char_Box.addEventListener("change", () => {
  syncCharUi();
  drawCombos();
});

Search_Box.addEventListener("input", drawCombos);

List_Box.addEventListener("click", event => {
  const el = event.target.closest(".combo");
  if (!el || !List_Box.contains(el)) return;

  const key = el.dataset.key;

  if (Pick_Set.has(key)) Pick_Set.delete(key);
  else Pick_Set.add(key);

  drawCombos();
});

document.getElementById("selectAll").addEventListener("click", () => {
  for (const x of nowCombos()) Pick_Set.add(`${x.char}::${x.id}`);
  drawCombos();
});

document.getElementById("clearAll").addEventListener("click", () => {
  for (const x of nowCombos()) Pick_Set.delete(`${x.char}::${x.id}`);
  drawCombos();
});

document.getElementById("share").addEventListener("click", async () => {
  try {
    const items = [...Pick_Set].map(key => {
      const [char, id] = key.split("::");
      return { char, id };
    });

    if (!items.length) {
      pop("共有するコンボを選んでください", "error");
      return;
    }

    const res = await send(Msg_Link, { items });
    if (!res?.ok) throw new Error();

    await navigator.clipboard.writeText(res.url);
    pop("共有リンクをコピーしました");
    window.close();
  } catch (error) {
    console.warn("EX KenPu: share failed", error);
    pop("コピーできませんでした", "error");
  }
});

document.getElementById("import").addEventListener("click", async () => {
  try {
    const res = await send(Msg_In);
    if (!res?.ok) throw new Error();

    pop("コンボを取り込みました");
    window.close();
  } catch (error) {
    console.warn("EX KenPu: import failed", error);
    pop("取り込みできませんでした", "error");
  }
});

loadList();
