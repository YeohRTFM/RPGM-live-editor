/*:
 * @target MV MZ
 * @plugindesc v1.4.1 Live runtime editor overlay for RPG Maker MV/MZ (F6).
 * @author RPG Maker Live Editor
 * @help
 * RPG Maker Live Editor v1.4.1
 * Install in js/plugins and enable in Plugin Manager.
 *
 * F6: toggle overlay. Escape: close unless a text/select field is focused.
 * Features: actors (level, HP/MP/TP, effective parameters), gold,
 * game variables (counters, skill points...), items, weapons, armors,
 * session snapshot/restore, snapshot comparison, keyboard/mouse isolation.
 *
 * Snapshot is in-memory only. Test on a copy of the game. Third-party plugins
 * may add custom data not covered by this editor.
 *
 * @param ToggleKey
 * @text Toggle key
 * @type string
 * @default F6
 *
 * @param IncludeEquipped
 * @text Include equipped items in inventory adjustments
 * @type boolean
 * @default false
 *
 * @param MaxGold
 * @text Maximum gold
 * @type number
 * @min 1
 * @default 99999999
 *
 * @param MaxItemCount
 * @text Maximum item count
 * @type number
 * @min 1
 * @default 999
 *
 * @param MaxLevel
 * @text Maximum actor level
 * @type number
 * @min 1
 * @default 99
 *
 * @param MaxParameter
 * @text Maximum effective parameter target
 * @type number
 * @min 1
 * @default 999999
 */

(() => {
  "use strict";

  const PLUGIN_NAME = "RPGLiveEditor";
  const raw = window.PluginManager && PluginManager.parameters
    ? PluginManager.parameters(PLUGIN_NAME) : {};
  const cfg = {
    toggleKey: String(raw.ToggleKey || "F6").toUpperCase(),
    includeEquipped: String(raw.IncludeEquipped || "false") === "true",
    maxGold: int(raw.MaxGold, 1, 2147483647, 99999999),
    maxItems: int(raw.MaxItemCount, 1, 999999, 999),
    maxLevel: int(raw.MaxLevel, 1, 9999, 99),
    maxParam: int(raw.MaxParameter, 1, 2147483647, 999999)
  };

  function int(value, min, max, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.trunc(n))) : fallback;
  }
  // Même lecture que Game_Variables.value : une variable vide (undefined, null, "", NaN)
  // vaut 0. Évite de signaler "vide -> 0" alors que rien n'a changé.
  function varValue(v) { return v || 0; }
  function safeName(v) { return String(v == null ? "" : v); }
  // Minuscules + sans accents, pour une recherche tolérante.
  function norm(v) {
    return safeName(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  // Tous les mots saisis doivent être présents (ordre libre) dans le texte.
  // Recherche par quantité (qty) : un nombre seul correspond aussi à la quantité
  // exacte ("5"), et les opérateurs = > < >= <= comparent la quantité ("=5", ">0").
  const QTY_CMP = /^(>=|<=|=|>|<)(-?\d+(?:\.\d+)?)$/;
  function matchesQuery(query, haystack, qty) {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const h = norm(haystack);
    const hasQty = typeof qty === "number" && Number.isFinite(qty);
    return tokens.every(t => {
      const m = QTY_CMP.exec(t);
      if (m) {
        if (!hasQty) return false;
        const n = Number(m[2]);
        return m[1] === "=" ? qty === n : m[1] === ">" ? qty > n :
          m[1] === "<" ? qty < n : m[1] === ">=" ? qty >= n : qty <= n;
      }
      if (h.includes(t)) return true;
      return hasQty && /^-?\d+$/.test(t) && qty === Number(t);
    });
  }
  function esc(v) {
    return safeName(v).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function ready() {
    try {
      return !!(window.DataManager && DataManager.isDatabaseLoaded() &&
        window.$gameParty && window.$gameActors && window.$gameSystem);
    } catch (_) { return false; }
  }
  function activeGame() {
    return ready() && $gameParty.members && $gameParty.members().length > 0;
  }
  function dbEntries(array) {
    return Array.isArray(array) ? array.filter(x => x && x.id && x.name) : [];
  }
  function objectFor(kind, id) {
    const arr = kind === "item" ? window.$dataItems :
      kind === "weapon" ? window.$dataWeapons :
      kind === "armor" ? window.$dataArmors : null;
    return arr && arr[Number(id)] || null;
  }
  function actorFor(id) {
    return window.$gameActors && $gameActors.actor(Number(id));
  }
  function textField(el) {
    if (!el) return false;
    const tag = String(el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || !!el.isContentEditable;
  }
  function engineName() {
    try { return `${Utils.RPGMAKER_NAME} ${Utils.RPGMAKER_VERSION}`; }
    catch (_) { return "RPG Maker MV/MZ"; }
  }
  const PARAMS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];
  // Nombre maximum de variables affichées d'un coup (les jeux en ont souvent 1000+).
  const VAR_DISPLAY_LIMIT = 200;

  const Reader = {
    actors() {
      return dbEntries(window.$dataActors).map(data => {
        const a = actorFor(data.id);
        if (!a) return null;
        const cls = window.$dataClasses && $dataClasses[a._classId];
        return {
          id: data.id, name: a.name ? a.name() : data.name,
          className: cls ? cls.name : "",
          level: a.level, hp: a.hp, mp: a.mp, tp: a.tp,
          mhp: a.mhp, mmp: a.mmp,
          params: PARAMS.map((label, i) => ({ id: i, label, value: a.param(i),
            plus: a._paramPlus ? Number(a._paramPlus[i] || 0) : 0 }))
        };
      }).filter(Boolean);
    },
    gold() { return $gameParty.gold(); },
    inventory() {
      const out = [];
      [
        ["item", dbEntries(window.$dataItems), "Objets"],
        ["weapon", dbEntries(window.$dataWeapons), "Armes"],
        ["armor", dbEntries(window.$dataArmors), "Armures"]
      ].forEach(group => group[1].forEach(data => {
        const obj = objectFor(group[0], data.id);
        if (obj) out.push({ kind: group[0], label: group[2], id: obj.id,
          name: obj.name, count: $gameParty.numItems(obj), object: obj });
      }));
      return out;
    },
    // Même plage d'IDs que Game_Variables.setValue (1 .. variables.length - 1).
    variables() {
      if (!window.$gameVariables || !window.$dataSystem) return [];
      const names = $dataSystem.variables || [];
      const out = [];
      for (let id = 1; id < names.length; id++) {
        out.push({ id, name: safeName(names[id]).trim(), value: $gameVariables.value(id) });
      }
      return out;
    }
  };

  const Snapshot = {
    data: null,
    capture() {
      const actors = {};
      Reader.actors().forEach(info => {
        const a = actorFor(info.id);
        actors[info.id] = {
          level: a.level,
          exp: a._exp ? Object.assign({}, a._exp) : null,
          hp: a.hp, mp: a.mp, tp: a.tp,
          paramPlus: a._paramPlus ? a._paramPlus.slice() : []
        };
      });
      const inventory = {};
      Reader.inventory().forEach(it => {
        inventory[`${it.kind}:${it.id}`] = { kind: it.kind, id: it.id, count: it.count };
      });
      const variables = window.$gameVariables && $gameVariables._data
        ? $gameVariables._data.slice() : [];
      this.data = { gold: Reader.gold(), variables, actors, inventory, timestamp: Date.now() };
    },
    restore() {
      if (!this.data) return false;
      const snap = this.data;

      $gameParty.gainGold(snap.gold - $gameParty.gold());

      if (snap.variables && window.$gameVariables && window.$dataSystem) {
        const total = ($dataSystem.variables || []).length;
        for (let id = 1; id < total; id++) {
          const saved = varValue(snap.variables[id]);
          if ($gameVariables.value(id) !== saved) $gameVariables.setValue(id, saved);
        }
      }

      Object.keys(snap.inventory).forEach(key => {
        const saved = snap.inventory[key];
        const obj = objectFor(saved.kind, saved.id);
        if (obj) $gameParty.gainItem(obj,
          saved.count - $gameParty.numItems(obj), cfg.includeEquipped);
      });

      Object.keys(snap.actors).forEach(id => {
        const a = actorFor(id), saved = snap.actors[id];
        if (!a) return;
        if (saved.exp && a.changeExp) {
          const exp = saved.exp[a._classId] != null ? saved.exp[a._classId] : saved.exp[Object.keys(saved.exp)[0]];
          if (exp != null) a.changeExp(exp, false);
        } else if (a.changeLevel) {
          a.changeLevel(saved.level, false);
        }
        if (a._paramPlus) {
          for (let i = 0; i < saved.paramPlus.length; i++) {
            const delta = Number(saved.paramPlus[i] || 0) - Number(a._paramPlus[i] || 0);
            if (delta && a.addParam) a.addParam(i, delta);
          }
        }
        if (a.refresh) a.refresh();
        a.setHp(Math.min(saved.hp, a.mhp));
        a.setMp(Math.min(saved.mp, a.mmp));
        if (a.setTp) a.setTp(saved.tp);
      });

      refreshScene();
      return true;
    },
    diff() {
      if (!this.data) return [];
      const changes = [];
      const add = (label, before, after) => {
        if (String(before) !== String(after)) changes.push({ label, before, after });
      };
      add("Or", this.data.gold, Reader.gold());
      if (this.data.variables && window.$gameVariables && window.$dataSystem) {
        const names = $dataSystem.variables || [];
        for (let id = 1; id < names.length; id++) {
          const before = varValue(this.data.variables[id]);
          add(`Variable #${id}${names[id] ? " " + names[id] : ""}`, before, $gameVariables.value(id));
        }
      }
      Object.keys(this.data.inventory).forEach(key => {
        const x = this.data.inventory[key], obj = objectFor(x.kind, x.id);
        if (obj) add(`${obj.name} (#${obj.id})`, x.count, $gameParty.numItems(obj));
      });
      Object.keys(this.data.actors).forEach(id => {
        const old = this.data.actors[id], a = actorFor(id);
        if (!a) return;
        const name = a.name ? a.name() : `Acteur ${id}`;
        add(`${name} · Niveau`, old.level, a.level);
        add(`${name} · HP`, old.hp, a.hp);
        add(`${name} · MP`, old.mp, a.mp);
        add(`${name} · TP`, old.tp, a.tp);
        for (let i = 0; i < 8; i++) {
          const before = Number(old.paramPlus[i] || 0);
          const after = Number(a._paramPlus ? a._paramPlus[i] || 0 : 0);
          add(`${name} · ${PARAMS[i]} bonus`, before, after);
        }
      });
      return changes;
    }
  };

  function refreshScene() {
    try {
      const scene = window.SceneManager && SceneManager._scene;
      if (!scene) return;
      ["_statusWindow", "_goldWindow", "_itemWindow", "_equipStatusWindow",
       "_skillStatusWindow", "_actorWindow", "_helpWindow", "_statusListWindow"]
        .forEach(key => {
          const w = scene[key];
          if (w && typeof w.refresh === "function") w.refresh();
        });
      if (scene._spriteset && scene._spriteset.refreshActors) scene._spriteset.refreshActors();
    } catch (e) {
      console.warn("[RPGLiveEditor] Refresh warning:", e);
    }
  }

  const Writer = {
    gold(value) {
      const target = int(value, 0, cfg.maxGold, 0);
      $gameParty.gainGold(target - $gameParty.gold());
      refreshScene();
    },
    variable(id, value) {
      const vid = Number(id);
      if (!window.$gameVariables || !Number.isInteger(vid) || vid < 1) return;
      // Les variables texte (posées par script) restent du texte.
      const next = typeof value === "string" ? value
        : int(value, -2147483647, 2147483647, 0);
      $gameVariables.setValue(vid, next);
      refreshScene();
    },
    item(kind, id, value) {
      const obj = objectFor(kind, id);
      if (!obj) return;
      const target = int(value, 0, cfg.maxItems, 0);
      $gameParty.gainItem(obj, target - $gameParty.numItems(obj), cfg.includeEquipped);
      refreshScene();
    },
    actor(id, field, value) {
      const a = actorFor(id);
      if (!a) return;
      if (field === "level") {
        const max = a.maxLevel ? Math.min(cfg.maxLevel, a.maxLevel()) : cfg.maxLevel;
        a.changeLevel(int(value, 1, max, a.level), false);
      } else if (field === "hp") {
        a.setHp(int(value, 0, a.mhp, a.hp));
      } else if (field === "mp") {
        a.setMp(int(value, 0, a.mmp, a.mp));
      } else if (field === "tp" && a.setTp) {
        a.setTp(int(value, 0, 100, a.tp));
      } else if (field.indexOf("effective:") === 0) {
        const pid = int(field.split(":")[1], 0, 7, 0);
        const target = int(value, 0, cfg.maxParam, a.param(pid));
        if (a.addParam) a.addParam(pid, target - a.param(pid));
      } else if (field.indexOf("bonus:") === 0) {
        const pid = int(field.split(":")[1], 0, 7, 0);
        const target = int(value, -999999, 999999, 0);
        const current = a._paramPlus ? Number(a._paramPlus[pid] || 0) : 0;
        if (a.addParam) a.addParam(pid, target - current);
      }
      if (a.refresh) a.refresh();
      refreshScene();
    }
  };

  const UI = {
    root: null, opened: false, tab: "actors", search: "", varSearch: "", varNamedOnly: true, varNonZero: true, _lastTab: null,
    ensure() {
      if (this.root) return;
      const style = document.createElement("style");
      style.id = "rpgm-live-editor-style";
      style.textContent = `
      #rpgm-live-editor{position:fixed;z-index:2147483646;top:3vh;left:0;right:0;margin:0 auto;transform:none;
       width:960px;max-width:96vw;width:min(1040px,96vw);max-height:94vh;
       image-rendering:auto;text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased;background:#171923;color:#f4f4f5;border:1px solid #52566a;
       border-radius:12px;box-shadow:0 18px 70px #000b;font:14px/1.4 Arial,sans-serif;display:none;overflow:hidden}
      #rpgm-live-editor *{box-sizing:border-box}#rpgm-live-editor .rle-head{display:flex;align-items:center;
       justify-content:space-between;padding:12px 16px;background:#232638;border-bottom:1px solid #41465a}
      #rpgm-live-editor .rle-title{font-size:16px;font-weight:bold}#rpgm-live-editor button,#rpgm-live-editor input,
      #rpgm-live-editor select{font:inherit;border-radius:6px;border:1px solid #555b70;padding:7px 9px}
      #rpgm-live-editor button{background:#343a50;color:#fff;cursor:pointer}#rpgm-live-editor button:hover{background:#46506c}
      #rpgm-live-editor button.active{background:#315c9b}#rpgm-live-editor .rle-close{background:#7f2938}
      #rpgm-live-editor .rle-tabs{display:flex;gap:6px;padding:10px 14px;border-bottom:1px solid #41465a;flex-wrap:wrap}
      #rpgm-live-editor .rle-body{padding:14px;overflow:auto;max-height:69vh}
      #rpgm-live-editor .rle-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:10px}
      #rpgm-live-editor .rle-card{background:#222637;border:1px solid #41465a;border-radius:8px;padding:12px;min-width:0}
      #rpgm-live-editor .rle-card h3{margin:0 0 9px;font-size:15px}#rpgm-live-editor label{display:flex;align-items:center;
       justify-content:space-between;gap:10px;margin:6px 0;color:#d4d7e2}
      #rpgm-live-editor input[type=number]{width:112px;background:#111522;color:#fff}
      #rpgm-live-editor input[type=text]{width:150px;background:#111522;color:#fff}
      #rpgm-live-editor input[type=search],#rpgm-live-editor select{background:#111522;color:#fff}
      #rpgm-live-editor select{max-width:65%;min-width:120px}#rpgm-live-editor .rle-wide{width:100%;margin-bottom:10px}
      #rpgm-live-editor .rle-muted{color:#a7adbf;font-size:12px}#rpgm-live-editor .rle-foot{display:flex;gap:8px;
       justify-content:space-between;align-items:center;padding:11px 14px;background:#232638;border-top:1px solid #41465a;flex-wrap:wrap}
      #rpgm-live-editor .rle-danger{background:#79313c}#rpgm-live-editor .rle-empty{padding:25px;text-align:center;color:#b9bfd0}
      #rpgm-live-editor .rle-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:7px 0}
      #rpgm-live-editor .rle-row>*{min-width:0}#rpgm-live-editor .rle-scroll{max-height:250px;overflow:auto}
      #rpgm-live-editor .rle-change{border-bottom:1px solid #3e4355;padding:7px 0}
      #rpgm-live-editor *{image-rendering:auto !important}
      #rpgm-live-editor .rle-foot>div{display:flex;gap:8px}
      #rpgm-live-editor,#rpgm-live-editor *{cursor:default !important}
      #rpgm-live-editor button,#rpgm-live-editor select,#rpgm-live-editor summary,
      #rpgm-live-editor input[type=checkbox],#rpgm-live-editor label:has(input[type=checkbox]),
      #rpgm-live-editor input[type=number]::-webkit-inner-spin-button{cursor:pointer !important}
      #rpgm-live-editor input[type=search],#rpgm-live-editor input[type=number],
      #rpgm-live-editor input[type=text]{cursor:text !important}
      @media(max-width:600px){#rpgm-live-editor{top:1vh;max-height:98vh}#rpgm-live-editor .rle-body{max-height:76vh}}
      `;
      document.head.appendChild(style);
      this.root = document.createElement("div");
      this.root.id = "rpgm-live-editor";
      // Keep native form controls usable while preventing events from reaching
      // the game's document-level input/touch handlers.
      ["mousedown","mouseup","mousemove","click","dblclick","pointerdown","pointerup",
       "pointermove","touchstart","touchend","touchmove","contextmenu","wheel"].forEach(type => {
        this.root.addEventListener(type, e => e.stopPropagation());
      });
      ["keydown","keyup","keypress"].forEach(type => {
        this.root.addEventListener(type, e => {
          if (textField(e.target)) e.stopPropagation();
        });
      });
      this.root.addEventListener("input", e => e.stopPropagation());
      document.body.appendChild(this.root);
      this.render();
    },
    open() {
      if (!activeGame()) return;
      this.ensure();
      if (!Snapshot.data) Snapshot.capture();
      this.opened = true;
      this.root.style.display = "block";
      this.render();
    },
    close() {
      if (this.root) this.root.style.display = "none";
      this.opened = false;
    },
    toggle() { this.opened ? this.close() : this.open(); },
    field(label, value, write, min, max) {
      return `<label><span>${esc(label)}</span><input type="number" step="1" min="${min}" max="${max}" value="${int(value,-2147483647,2147483647,0)}" data-write="${esc(write)}"></label>`;
    },
    renderActors() {
      const actors = Reader.actors();
      if (!actors.length) return '<div class="rle-empty">Aucun personnage actif.</div>';
      return `<div class="rle-grid">${actors.map(a => `<section class="rle-card">
        <h3>${esc(a.name)} <span class="rle-muted">#${a.id} · ${esc(a.className)}</span></h3>
        ${this.field("Niveau",a.level,`actor|${a.id}|level`,1,cfg.maxLevel)}
        ${this.field(`HP (max ${a.mhp})`,a.hp,`actor|${a.id}|hp`,0,a.mhp)}
        ${this.field(`MP (max ${a.mmp})`,a.mp,`actor|${a.id}|mp`,0,a.mmp)}
        ${this.field("TP",a.tp,`actor|${a.id}|tp`,0,100)}
        <div class="rle-muted">Paramètres effectifs (calculés par le moteur)</div>
        ${a.params.map(p=>this.field(p.label,p.value,`actor|${a.id}|effective:${p.id}`,0,cfg.maxParam)).join("")}
        <details><summary>Bonus internes (_paramPlus)</summary>
          ${a.params.map(p=>this.field(p.label+" bonus",p.plus,`actor|${a.id}|bonus:${p.id}`,-999999,999999)).join("")}
        </details></section>`).join("")}</div>`;
    },
    renderGold() {
      return `<section class="rle-card"><h3>Argent de l'équipe</h3><div class="rle-muted">Total actuel : <span id="rle-gold-total">${Reader.gold()}</span></div>
        ${this.field("Or cible",Reader.gold(),"gold",0,cfg.maxGold)}</section>`;
    },
    varMatches(v) {
      if (this.varNamedOnly && !v.name) return false;
      if (this.varNonZero && (v.value === 0 || v.value === "" || v.value == null)) return false;
      return matchesQuery(this.varSearch,
        `${v.name} #${v.id} ${v.id}${typeof v.value === "string" ? " " + v.value : ""}`,
        typeof v.value === "number" ? v.value : undefined);
    },
    renderVariablesResults() {
      const list = Reader.variables().filter(v => this.varMatches(v));
      const shown = list.slice(0, VAR_DISPLAY_LIMIT);
      const cards = shown.map(v => {
        const title = v.name ? esc(v.name) : '<span class="rle-muted">(sans nom)</span>';
        let control;
        if (typeof v.value === "number") {
          control = `<label><span>Valeur</span><input type="number" step="any" value="${v.value}" data-write="variable|${v.id}" data-vtype="number"></label>`;
        } else if (typeof v.value === "string") {
          control = `<label><span>Texte</span><input type="text" value="${esc(v.value)}" data-write="variable|${v.id}" data-vtype="string"></label>`;
        } else {
          control = `<div class="rle-muted">Valeur non modifiable (${esc(typeof v.value)}) : ${esc(String(v.value))}</div>`;
        }
        return `<section class="rle-card"><h3>${title} <span class="rle-muted">#${v.id}</span></h3>${control}</section>`;
      }).join("");
      const more = list.length > shown.length
        ? ` — affichage limité aux ${shown.length} premières, affinez la recherche` : "";
      return `<div class="rle-muted rle-row">${list.length} variable(s)${more}</div>
        <div class="rle-grid">${cards}</div>
        ${list.length ? "" : '<div class="rle-empty">Aucun résultat.</div>'}`;
    },
    renderVariables() {
      if (!window.$dataSystem || !($dataSystem.variables || []).length)
        return '<div class="rle-empty">Aucune variable dans ce jeu.</div>';
      return `<input id="rle-var-search" class="rle-wide" type="search" placeholder="Nom, ID ou valeur (ex. 5, =5, >0)…" value="${esc(this.varSearch)}">
        <div class="rle-row">
          <label><input type="checkbox" id="rle-var-named" ${this.varNamedOnly ? "checked" : ""}><span>Variables nommées uniquement</span></label>
          <label><input type="checkbox" id="rle-var-nonzero" ${this.varNonZero ? "checked" : ""}><span>Valeur non nulle uniquement</span></label>
        </div>
        <div class="rle-muted">Recherche par valeur : « 5 » ou « =5 » (valeur exacte), « &gt;0 », « &lt;10 », « &gt;=1 », « &lt;=3 ».</div>
        <div class="rle-muted">Les compteurs, points de compétence, etc. sont souvent stockés ici. Les noms viennent de la base de données du jeu : une variable sans nom peut quand même être utilisée par les événements (décochez le filtre pour les voir).</div>
        <div id="rle-var-results">${this.renderVariablesResults()}</div>`;
    },
    renderInventoryResults() {
      const items = Reader.inventory().filter(x =>
        matchesQuery(this.search, `${x.name} ${x.label} #${x.id} ${x.id}`, x.count));
      return `<div class="rle-grid">${items.map(x=>`<section class="rle-card"><h3>${esc(x.name)} <span class="rle-muted">#${x.id} · ${x.label}</span></h3>
        ${this.field("Quantité",x.count,`item|${x.kind}|${x.id}`,0,cfg.maxItems)}</section>`).join("")}</div>
        ${items.length?"":'<div class="rle-empty">Aucun résultat.</div>'}`;
    },
    renderInventory() {
      return `<input id="rle-search" class="rle-wide" type="search" placeholder="Nom, ID, catégorie ou quantité (ex. 5, =5, >0)…" value="${esc(this.search)}">
        <div id="rle-inv-results">${this.renderInventoryResults()}</div>`;
    },
    renderSnapshot() {
      if (!Snapshot.data) return '<div class="rle-empty">Aucun snapshot. Il sera créé à la première ouverture.</div>';
      const changes = Snapshot.diff();
      return `<section class="rle-card"><h3>Snapshot de session</h3>
        <div class="rle-muted">Capture initiale : ${new Date(Snapshot.data.timestamp).toLocaleString()}</div>
        <div class="rle-row"><strong>${changes.length}</strong><span>différence(s) détectée(s)</span></div>
        <div class="rle-scroll">${changes.length ? changes.map(c=>`<div class="rle-change"><strong>${esc(c.label)}</strong><br>
          <span class="rle-muted">${esc(c.before)} → ${esc(c.after)}</span></div>`).join("") :
          '<div class="rle-muted">Aucune différence par rapport au snapshot.</div>'}</div>
        <div class="rle-row"><button data-action="capture">Créer un nouveau snapshot</button>
        <button class="rle-danger" data-action="restore">Restaurer le snapshot</button></div>
        <div class="rle-muted">La restauration concerne l'or, l'inventaire, les variables et les personnages (niveau, HP/MP/TP, bonus de paramètres) connus lors de la capture. Elle reste en mémoire.</div>
      </section>`;
    },
    render() {
      if (!this.root) return;
      const tabs = [["actors","Personnages"],["gold","Argent"],["variables","Variables"],["inventory","Inventaire"],
        ["snapshot","Snapshot"]];
      let body = this.tab==="actors" ? this.renderActors() :
        this.tab==="gold" ? this.renderGold() :
        this.tab==="variables" ? this.renderVariables() :
        this.tab==="inventory" ? this.renderInventory() :
        this.renderSnapshot();
      // --- Sauvegarde de l'état visuel avant de reconstruire le DOM ---
      const sameView = this._lastTab === this.tab;
      const saved = { body: 0, scrolls: [], details: [] };
      if (sameView) {
        const oldBody = this.root.querySelector(".rle-body");
        if (oldBody) saved.body = oldBody.scrollTop;
        saved.scrolls = Array.from(this.root.querySelectorAll(".rle-scroll")).map(e => e.scrollTop);
        saved.details = Array.from(this.root.querySelectorAll("details")).map(e => e.open);
      }
      this._lastTab = this.tab;
      this.root.innerHTML = `<div class="rle-head"><div><div class="rle-title">RPG Maker Live Editor <span class="rle-muted">v1.4.1 · ${esc(engineName())}</span></div>
        <div class="rle-muted">Édition en mémoire · F6 pour masquer</div></div><button class="rle-close" data-action="close">Fermer ✕</button></div>
        <div class="rle-tabs">${tabs.map(t=>`<button data-tab="${t[0]}" class="${this.tab===t[0]?"active":""}">${t[1]}</button>`).join("")}</div>
        <div class="rle-body">${body}</div>
        <div class="rle-foot"><span class="rle-muted">Snapshot ${Snapshot.data?"capturé":"absent"} · ${esc(engineName())}</span>
        <div><button data-action="refresh">Rafraîchir</button><button class="rle-danger" data-action="restore">Annuler les modifications</button></div></div>`;
      // --- Restauration ---
      if (sameView) {
        const newBody = this.root.querySelector(".rle-body");
        if (newBody) newBody.scrollTop = saved.body;
        this.root.querySelectorAll(".rle-scroll").forEach((e, i) => {
          if (saved.scrolls[i] != null) e.scrollTop = saved.scrolls[i];
        });
        this.root.querySelectorAll("details").forEach((e, i) => { if (saved.details[i]) e.open = true; });
      }
      this.bind();
    },
    bindWrites(scope) {
      scope.querySelectorAll("[data-write]").forEach(input=>input.addEventListener("change",()=>{
        const p=input.dataset.write.split("|"), v=Number(input.value);
        if(p[0]==="gold") Writer.gold(v);
        else if(p[0]==="item") Writer.item(p[1],p[2],v);
        else if(p[0]==="actor") Writer.actor(p[1],p[2],v);
        else if(p[0]==="variable") Writer.variable(p[1], input.dataset.vtype==="string" ? input.value : v);
        // Mise à jour sur place : les champs ne sont pas recréés, donc les
        // flèches ▲▼ gardent leur état et le focus reste sur le champ.
        this.syncValues();
      }));
    },
    syncValues() {
      this.root.querySelectorAll("[data-write]").forEach(input => {
        const p = input.dataset.write.split("|");
        let v = null, label = null, max = null;
        if (p[0] === "gold") v = Reader.gold();
        else if (p[0] === "item") {
          const o = objectFor(p[1], p[2]);
          if (o) v = $gameParty.numItems(o);
        } else if (p[0] === "actor") {
          const a = actorFor(p[1]), f = p[2];
          if (a) {
            if (f === "level") v = a.level;
            else if (f === "hp") { v = a.hp; max = a.mhp; label = `HP (max ${a.mhp})`; }
            else if (f === "mp") { v = a.mp; max = a.mmp; label = `MP (max ${a.mmp})`; }
            else if (f === "tp") v = a.tp;
            else if (f.indexOf("effective:") === 0) v = a.param(Number(f.split(":")[1]));
            else if (f.indexOf("bonus:") === 0)
              v = a._paramPlus ? Number(a._paramPlus[Number(f.split(":")[1])] || 0) : 0;
          }
        }
        if (p[0] === "variable") {
          const cur = $gameVariables.value(Number(p[1]));
          const sv = typeof cur === "number" ? String(cur) : safeName(cur);
          if (input.value !== sv) input.value = sv;
          return;
        }
        if (v == null) return;
        const nv = String(int(v, -2147483647, 2147483647, 0));
        if (input.value !== nv) input.value = nv;
        if (max != null) input.max = String(max);
        if (label) {
          const span = input.closest("label") && input.closest("label").querySelector("span");
          if (span && span.textContent !== label) span.textContent = label;
        }
      });
      const g = this.root.querySelector("#rle-gold-total");
      if (g) g.textContent = String(Reader.gold());
    },
    bind() {
      this.root.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{
        this.tab=b.dataset.tab; this.render();
      }));
      this.root.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>{
        const action=b.dataset.action;
        if(action==="close") this.close();
        if(action==="refresh") this.render();
        if(action==="capture" && confirm("Remplacer le snapshot actuel par l'état actuel du jeu ?")) {
          Snapshot.capture(); this.render();
        }
        if(action==="restore" && confirm("Restaurer l'état capturé dans le snapshot ?")) {
          Snapshot.restore(); this.render();
        }
      }));
      this.bindWrites(this.root);
      const varBox=this.root.querySelector("#rle-var-results");
      if(varBox) {
        // Seule la liste est remplacée : le champ de recherche garde focus et curseur.
        const refreshVars=()=>{ varBox.innerHTML=this.renderVariablesResults(); this.bindWrites(varBox); };
        const varSearch=this.root.querySelector("#rle-var-search");
        if(varSearch) varSearch.addEventListener("input",()=>{ this.varSearch=varSearch.value; refreshVars(); });
        const named=this.root.querySelector("#rle-var-named");
        if(named) named.addEventListener("change",()=>{ this.varNamedOnly=named.checked; refreshVars(); });
        const nonZero=this.root.querySelector("#rle-var-nonzero");
        if(nonZero) nonZero.addEventListener("change",()=>{ this.varNonZero=nonZero.checked; refreshVars(); });
      }
      const search=this.root.querySelector("#rle-search");
      if(search) search.addEventListener("input",()=>{
        // Seule la liste de résultats est remplacée : le champ garde focus et curseur.
        this.search=search.value;
        const box=this.root.querySelector("#rle-inv-results");
        box.innerHTML=this.renderInventoryResults();
        this.bindWrites(box);
      });
    }
  };

  function detectConflicts() {
    const plugins = Array.isArray(window.$plugins) ? $plugins.filter(p=>p && p.status) : [];
    const suspects = plugins.filter(p => p.name && p.name !== PLUGIN_NAME &&
      /input|key|touch|overlay|cheat|debug/i.test(p.name));
    if (suspects.length) console.warn("[RPGLiveEditor] Plugins susceptibles d'intercepter les entrées :", suspects.map(p=>p.name));
    if (window.Input && Input.keyMapper && Input.keyMapper[117]) {
      console.info("[RPGLiveEditor] F6 peut être remappée par Input.keyMapper[117]. Le gestionnaire DOM intercepte F6 en priorité.");
    }
  }

  // Capture-phase interception so F6 does not reach the engine's Input handler.
  document.addEventListener("keydown", event => {
    const key=String(event.key||"").toUpperCase();
    const toggle=key===cfg.toggleKey || (cfg.toggleKey==="F6" && event.keyCode===117);
    if(toggle) {
      event.preventDefault(); event.stopPropagation();
      if(event.stopImmediatePropagation) event.stopImmediatePropagation();
      if(activeGame()) UI.toggle();
      return;
    }
    if(UI.opened && key==="ESCAPE" && !textField(document.activeElement)) {
      event.preventDefault(); event.stopPropagation();
      if(event.stopImmediatePropagation) event.stopImmediatePropagation();
      UI.close();
    }
  }, true);

  ["keyup","keypress"].forEach(type=>document.addEventListener(type,event=>{
    if(UI.opened && (textField(event.target) || String(event.key||"").toUpperCase()==="F6")) {
      event.stopPropagation();
      if(event.stopImmediatePropagation) event.stopImmediatePropagation();
    }
  },true));

  window.RPGLiveEditor = {
    version:"1.4.1",
    open:()=>UI.open(),
    close:()=>UI.close(),
    refresh:()=>UI.render(),
    captureSnapshot:()=>{if(activeGame())Snapshot.capture();},
    restoreSnapshot:()=>Snapshot.restore(),
    getSnapshotDiff:()=>Snapshot.diff(),
    getEngine:engineName
  };
  detectConflicts();
  console.info("[RPGLiveEditor] v1.4.1 loaded. Press F6 during an active game.");
})();
