const Share_Key = "#kenpuComboShare=";
const Share_Ver = 2;
const Save_Key = "sf6memo_v2";
const Msg_Pop = "POP";
const Msg_List = "LIST";
const Msg_Link = "LINK";
const Msg_In = "IN";

function pop(text, kind = "success") {
  const old = document.getElementById("kenpu-share-top-notice");
  if (old) old.remove();

  const el = document.createElement("div");
  el.id = "kenpu-share-top-notice";
  el.textContent = text;

  const isError = kind === "error";

  Object.assign(el.style, {
    position: "fixed",
    top: "calc(env(safe-area-inset-top, 0px) + 14px)",
    left: "50%",
    transform: "translateX(-50%) translateY(-8px)",
    zIndex: "2147483647",
    padding: "10px 14px",
    borderRadius: "12px",
    background: isError ? "#2a1218" : "#151923",
    color: isError ? "#fecdd3" : "#f5f7fb",
    border: "none",
    boxShadow: "none",
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Yu Gothic", sans-serif',
    fontSize: "13px",
    fontWeight: "700",
    letterSpacing: ".01em",
    maxWidth: "calc(100vw - 32px)",
    textAlign: "center",
    pointerEvents: "none",
    opacity: "0",
    transition: "opacity .16s ease, transform .16s ease"
  });

  document.documentElement.appendChild(el);

  requestAnimationFrame(() => {
    el.style.opacity = "1";
    el.style.transform = "translateX(-50%) translateY(0)";
  });

  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(-50%) translateY(-8px)";
    setTimeout(() => el.remove(), 220);
  }, 1800);
}

function isData(obj) {
  return (
    obj &&
    typeof obj === "object" &&
    Array.isArray(obj.chars) &&
    (obj.combos || obj.charMemos || obj.opponents || obj.stratMemos)
  );
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return null;
  }
}

function findSave() {
  const raw0 = localStorage.getItem(Save_Key);
  if (raw0) {
    const obj = parseJson(raw0);
    if (isData(obj)) return { key: Save_Key, data: obj };
  }

  for (const key of Object.keys(localStorage)) {
    if (key === "kenpu-share-import") continue;

    const raw = localStorage.getItem(key);
    if (!raw) continue;

    const obj = parseJson(raw);
    if (isData(obj)) {
      return { key: Save_Key, data: fixData(obj) };
    }
  }

  return null;
}

function getList() {
  const found = findSave();

  if (!found) return { ok: true, combos: [] };

  const combosByChar = found.data.combos || {};
  const result = [];

  for (const [char, arr] of Object.entries(combosByChar)) {
    if (!Array.isArray(arr)) continue;

    for (const combo of arr) {
      if (!combo || typeof combo !== "object") continue;

      result.push({
        char,
        id: String(combo.id || ""),
        summary: combo.summary || "無題コンボ",
        mode: combo.mode || "",
        damage: combo.damage || "",
        fav: !!combo.fav,
        createdAt: combo.createdAt || 0
      });
    }
  }

  result.sort((a, b) => {
    if (a.char !== b.char) return a.char.localeCompare(b.char, "ja");
    if (a.fav !== b.fav) return a.fav ? -1 : 1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  return { ok: true, combos: result };
}

function makeLink(items) {
  const found = findSave();
  if (!found) return { ok: false };

  const combosByChar = found.data.combos || {};
  const selected = {};

  for (const item of items || []) {
    const char = item.char;
    const id = String(item.id || "");
    const arr = combosByChar[char];

    if (!Array.isArray(arr)) continue;

    const combo = arr.find(c => String(c?.id || "") === id);
    if (!combo) continue;

    if (!selected[char]) selected[char] = [];
    selected[char].push(combo);
  }

  const count = Object.values(selected).reduce((sum, arr) => sum + arr.length, 0);
  if (!count) return { ok: false };

  const payload = {
    type: "kenpu-combo-share",
    version: Share_Ver,
    exportedAt: new Date().toISOString(),
    combos: selected
  };

  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(payload));
  const url = `${location.origin}${location.pathname}${Share_Key}${compressed}`;

  return { ok: true, url };
}

function readHash() {
  if (!location.hash.startsWith(Share_Key)) return { ok: false };

  const compressed = location.hash.slice(Share_Key.length);
  const json = LZString.decompressFromEncodedURIComponent(compressed);
  if (!json) return { ok: false };

  const payload = parseJson(json);
  if (!payload || payload.type !== "kenpu-combo-share" || !payload.combos) return { ok: false };

  return { ok: true, payload };
}

function comboSig(combo) {
  return JSON.stringify({
    summary: combo?.summary || "",
    mode: combo?.mode || "",
    damage: combo?.damage || "",
    items: combo?.items || combo?.moves || combo?.steps || [],
    notes: combo?.notes || ""
  });
}

const Deff_Char = [
  "リュウ","ケン","ルーク","ジェイミー","春麗","ガイル","マノン","キンバリー",
  "マリーザ","リリー","JP","ジュリ","ディージェイ","キャミー","ED","ザンギエフ",
  "ブランカ","エドモンド本田","ダルシム","ラシード","A.K.I","豪鬼","テリー","ベガ",
  "エレナ","舞","サガット","C.Viper","Alex"
];

function addChars(payload) {
  const chars = new Set(Deff_Char);
  for (const char of Object.keys(payload?.combos || {})) chars.add(char);
  return [...chars];
}

function fixData(data, payload = null) {
  const normalized = data && typeof data === "object" ? data : {};

  if (!Array.isArray(normalized.chars)) {
    normalized.chars = payload ? addChars(payload) : [...Deff_Char];
  } else {
    const chars = new Set([...Deff_Char, ...normalized.chars]);
    if (payload) for (const c of Object.keys(payload.combos || {})) chars.add(c);
    normalized.chars = [...chars];
  }

  if (!normalized.charMemos || typeof normalized.charMemos !== "object") normalized.charMemos = {};
  if (!Array.isArray(normalized.opponents)) normalized.opponents = [];
  if (!normalized.stratMemos || typeof normalized.stratMemos !== "object") normalized.stratMemos = {};
  if (!normalized.combos || typeof normalized.combos !== "object") normalized.combos = {};
  if (!Array.isArray(normalized.pinnedChars)) normalized.pinnedChars = [];
  if (!Array.isArray(normalized.matchLog)) normalized.matchLog = [];
  if (!normalized.matchLogSelectedChar) normalized.matchLogSelectedChar = "リュウ";
  if (normalized.matchLogSelectedMyCtrl !== "C" && normalized.matchLogSelectedMyCtrl !== "M") {
    normalized.matchLogSelectedMyCtrl = "C";
  }
  if (!normalized.settings || typeof normalized.settings !== "object") normalized.settings = {};

  if (!normalized.frames || typeof normalized.frames !== "object") normalized.frames = {};

  return normalized;
}

function initData(payload) {
  return fixData({}, payload);
}

function takeSave(payload) {
  const found = findSave();
  if (found) {
    found.data = fixData(found.data, payload);
    found.key = Save_Key;
    return found;
  }

  const data = initData(payload);
  localStorage.setItem(Save_Key, JSON.stringify(data));
  return { key: Save_Key, data };
}

function importHash() {
  const payloadResult = readHash();
  if (!payloadResult.ok) return { ok: false };

  const found = takeSave(payloadResult.payload);

  const current = found.data;
  if (!current.combos) current.combos = {};
  if (!current.chars) current.chars = [];

  for (const char of Object.keys(payloadResult.payload.combos || {})) {
    if (!current.chars.includes(char)) current.chars.push(char);
  }

  for (const [char, incomingArr] of Object.entries(payloadResult.payload.combos || {})) {
    if (!Array.isArray(incomingArr)) continue;
    if (!current.combos[char]) current.combos[char] = [];

    const existingSigs = new Set(current.combos[char].map(comboSig));

    for (const incoming of incomingArr) {
      const sig = comboSig(incoming);
      if (existingSigs.has(sig)) continue;

      const copy = JSON.parse(JSON.stringify(incoming));
      copy.id = "co" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      copy.importedAt = Date.now();

      current.combos[char].push(copy);
      existingSigs.add(sig);
    }
  }

  localStorage.setItem(Save_Key, JSON.stringify(fixData(current)));
  localStorage.removeItem("kenpu-share-import");
  setTimeout(() => location.reload(), 700);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  try {
    if (msg?.type === Msg_Pop) {
      pop(msg.text || "", msg.kind || "success");
      sendResponse({ ok: true });
      return;
    }

    if (msg?.type === Msg_List) {
      sendResponse(getList());
      return;
    }

    if (msg?.type === Msg_Link) {
      sendResponse(makeLink(msg.items || []));
      return;
    }

    if (msg?.type === Msg_In) {
      sendResponse(importHash());
      return;
    }
  } catch (error) {
    console.warn("EX KenPu: message failed", error);
    sendResponse({ ok: false });
  }
});
