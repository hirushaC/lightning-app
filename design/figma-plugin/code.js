"use strict";
(() => {
  // src/illustrations.ts
  var ILLUSTRATIONS = {
    "Arrival": {
      "file": "arrival.svg",
      "use": "Sign-in, check-in opens.",
      "alt": "A runner bursting through a finish arch marked with a lightning bolt.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A runner bursting through a finish arch marked with a lightning bolt."><title>A runner bursting through a finish arch marked with a lightning bolt.</title><ellipse cx="180" cy="236" rx="150" ry="22" stroke="#FDFCF8" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="6 8"/><ellipse cx="180" cy="236" rx="90" ry="13" stroke="#FDFCF8" stroke-opacity="0.75" stroke-width="2" stroke-dasharray="6 8"/><ellipse cx="180" cy="236" rx="40" ry="6" fill="#1B46C2"/><rect x="54" y="50" width="12" height="190" rx="6" fill="#FDFCF8"/><rect x="294" y="50" width="12" height="190" rx="6" fill="#FDFCF8"/><rect x="40" y="40" width="280" height="40" rx="6" fill="#1B46C2" stroke="#FDFCF8" stroke-width="3"/><path transform="translate(170 46) scale(0.28)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#FDFCF8"/><path d="M78 150h40M70 170h32M84 190h28" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round" opacity="0.7"/><g transform="translate(124.44 77.36) scale(0.92 0.92)" opacity="0.55"><g stroke="#091843" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#091843"/></g><g transform="translate(118 70) scale(0.92 0.92)"><g stroke="#FDFCF8" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#FDFCF8"/></g></svg>'
    },
    "Location ping": {
      "file": "location-ping.svg",
      "use": "Location permission primer, proximity screen.",
      "alt": "A phone showing a map pin with a bolt, surrounded by dashed location rings.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A phone showing a map pin with a bolt, surrounded by dashed location rings."><title>A phone showing a map pin with a bolt, surrounded by dashed location rings.</title><circle cx="180" cy="140" r="118" stroke="#FDFCF8" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 8"/><circle cx="180" cy="140" r="84" stroke="#FDFCF8" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="6 8"/><rect x="134" y="47" width="104" height="200" rx="22" fill="#091843" opacity="0.55"/><rect x="128" y="40" width="104" height="200" rx="22" fill="#091843" stroke="#FDFCF8" stroke-width="4"/><rect x="138" y="58" width="84" height="160" rx="12" fill="#1B46C2"/><path d="M180 178s28-24 28-46a28 28 0 0 0-56 0c0 22 28 46 28 46z" fill="#FDFCF8"/><path transform="translate(171 116) scale(0.2)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#1B46C2"/><circle cx="180" cy="196" r="5" fill="#F2B705"/></svg>'
    },
    "Clan flags": {
      "file": "clan-flags.svg",
      "use": "Clan pages, clan setup.",
      "alt": "Three clan flags in blue, cream and yellow, each with a lightning bolt.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Three clan flags in blue, cream and yellow, each with a lightning bolt."><title>Three clan flags in blue, cream and yellow, each with a lightning bolt.</title><path d="M40 244h280" stroke="#FDFCF8" stroke-width="4" stroke-linecap="round"/><rect x="75" y="40" width="10" height="204" rx="5" fill="#FDFCF8"/><path d="M91 55h74l-16 28 16 28h-74z" fill="#091843" opacity="0.55"/><path d="M85 48h74l-16 28 16 28h-74z" fill="#1B46C2" stroke="#FDFCF8" stroke-width="3" stroke-linejoin="round"/><path transform="translate(108 58) scale(0.24)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#FDFCF8"/><rect x="175" y="20" width="10" height="224" rx="5" fill="#FDFCF8"/><path d="M191 35h74l-16 28 16 28h-74z" fill="#091843" opacity="0.55"/><path d="M185 28h74l-16 28 16 28h-74z" fill="#FDFCF8" stroke="#FDFCF8" stroke-width="3" stroke-linejoin="round"/><path transform="translate(208 38) scale(0.24)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#1B46C2"/><rect x="275" y="54" width="10" height="190" rx="5" fill="#FDFCF8"/><path d="M291 69h74l-16 28 16 28h-74z" fill="#091843" opacity="0.55"/><path d="M285 62h74l-16 28 16 28h-74z" fill="#F2B705" stroke="#FDFCF8" stroke-width="3" stroke-linejoin="round"/><path transform="translate(308 72) scale(0.24)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#091843"/></svg>'
    },
    "Group run": {
      "file": "group-run.svg",
      "use": "Runner home, clan totals.",
      "alt": "Three runners in yellow, cream and blue running side by side.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Three runners in yellow, cream and blue running side by side."><title>Three runners in yellow, cream and blue running side by side.</title><path d="M24 238h312" stroke="#FDFCF8" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 14"/><g transform="translate(15.600000000000001 78.4) scale(0.8 0.8)" opacity="0.55"><g stroke="#091843" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#091843"/></g><g transform="translate(10 72) scale(0.8 0.8)"><g stroke="#F2B705" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#F2B705"/></g><g transform="translate(102.3 63.2) scale(0.9 0.9)" opacity="0.55"><g stroke="#091843" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#091843"/></g><g transform="translate(96 56) scale(0.9 0.9)"><g stroke="#FDFCF8" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#FDFCF8"/></g><g transform="translate(195.6 78.4) scale(0.8 0.8)" opacity="0.55"><g stroke="#091843" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#091843"/></g><g transform="translate(190 72) scale(0.8 0.8)"><g stroke="#1B46C2" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M110 60 92 112"/><path d="M106 70 78 82 62 66"/><path d="M106 70 128 94 152 84"/><path d="M92 112 124 132 118 172"/><path d="M92 112 72 148 40 150"/></g><circle cx="120" cy="36" r="17" fill="#1B46C2"/></g><path d="M300 110h36M308 130h28M296 150h40" stroke="#FDFCF8" stroke-width="5" stroke-linecap="round" opacity="0.6"/></svg>'
    },
    "No runs yet": {
      "file": "no-runs-yet.svg",
      "use": "Empty state: no registered runs.",
      "alt": "An empty calendar with a dotted route leading to a yellow flag.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="An empty calendar with a dotted route leading to a yellow flag."><title>An empty calendar with a dotted route leading to a yellow flag.</title><rect x="92" y="61" width="188" height="176" rx="18" fill="#091843" opacity="0.55"/><rect x="86" y="54" width="188" height="176" rx="18" fill="#8E1B1B" stroke="#FDFCF8" stroke-width="4"/><path d="M86 98h188" stroke="#FDFCF8" stroke-width="4"/><rect x="120" y="38" width="12" height="34" rx="6" fill="#FDFCF8"/><rect x="228" y="38" width="12" height="34" rx="6" fill="#FDFCF8"/><path d="M118 196c24-40 44-12 64-42s34-20 52-38" stroke="#FDFCF8" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 12"/><circle cx="118" cy="196" r="9" fill="#FDFCF8"/><path d="M236 92v34M236 92h26l-6 9 6 9h-26" stroke="#F2B705" stroke-width="4" stroke-linejoin="round" fill="#F2B705"/></svg>'
    },
    "No signal": {
      "file": "no-signal.svg",
      "use": "GPS off or weak, offline. Always pair with a fallback action.",
      "alt": "A map pin with a yellow line through it, meaning no location signal.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A map pin with a yellow line through it, meaning no location signal."><title>A map pin with a yellow line through it, meaning no location signal.</title><path d="M186 221s50-44 50-84a50 50 0 0 0-100 0c0 40 50 84 50 84z" fill="#091843" opacity="0.55"/><path d="M180 214s50-44 50-84a50 50 0 0 0-100 0c0 40 50 84 50 84z" fill="#FDFCF8"/><circle cx="180" cy="128" r="18" fill="#1B46C2"/><path d="M96 84a120 120 0 0 1 28-30M264 84a120 120 0 0 0-28-30M74 110a150 150 0 0 1 10-20M286 110a150 150 0 0 0-10-20" stroke="#FDFCF8" stroke-width="5" stroke-linecap="round" opacity="0.6"/><path d="M70 46 290 240" stroke="#F2B705" stroke-width="10" stroke-linecap="round"/><ellipse cx="180" cy="240" rx="60" ry="8" fill="#091843" opacity="0.35"/></svg>'
    },
    "QR fallback": {
      "file": "qr-fallback.svg",
      "use": "Door fallback when GPS fails.",
      "alt": "A phone showing a QR code inside yellow scan corners, with a check mark.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A phone showing a QR code inside yellow scan corners, with a check mark."><title>A phone showing a QR code inside yellow scan corners, with a check mark.</title><rect x="120" y="41" width="132" height="214" rx="24" fill="#091843" opacity="0.55"/><rect x="114" y="34" width="132" height="214" rx="24" fill="#091843" stroke="#FDFCF8" stroke-width="4"/><rect x="132" y="70" width="96" height="96" rx="8" fill="#FDFCF8"/><rect x="140" y="78" width="24" height="24" rx="3" fill="#091843"/><rect x="146" y="84" width="12" height="12" rx="2" fill="#FDFCF8"/><rect x="196" y="78" width="24" height="24" rx="3" fill="#091843"/><rect x="202" y="84" width="12" height="12" rx="2" fill="#FDFCF8"/><rect x="140" y="134" width="24" height="24" rx="3" fill="#091843"/><rect x="146" y="140" width="12" height="12" rx="2" fill="#FDFCF8"/><path d="M196 140h8v8h-8zM212 140h8v8h-8zM204 148h8v8h-8zM196 156h8v8h-8zM212 156h8v8h-8z" fill="#091843"/><path d="M120 64v-14h14M240 64v-14h-14M120 172v14h14M240 172v14h-14" stroke="#F2B705" stroke-width="5" stroke-linecap="round"/><rect x="140" y="190" width="80" height="34" rx="17" fill="#1B46C2" stroke="#FDFCF8" stroke-width="2"/><path d="M164 207l8 8 16-16" stroke="#FDFCF8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    "Celebration": {
      "file": "celebration.svg",
      "use": "Check-in success, clan reveal. Animate gently, never strobe.",
      "alt": "A large cream lightning bolt in a blue circle with radiating lines and confetti.",
      "svg": '<svg width="360" height="280" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A large cream lightning bolt in a blue circle with radiating lines and confetti."><title>A large cream lightning bolt in a blue circle with radiating lines and confetti.</title><path d="M258.0 140.0L292.0 140.0" stroke="#F2B705" stroke-width="6" stroke-linecap="round"/><path d="M247.5 179.0L277.0 196.0" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round"/><path d="M219.0 207.5L236.0 237.0" stroke="#F2B705" stroke-width="6" stroke-linecap="round"/><path d="M180.0 218.0L180.0 252.0" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round"/><path d="M141.0 207.5L124.0 237.0" stroke="#F2B705" stroke-width="6" stroke-linecap="round"/><path d="M112.5 179.0L83.0 196.0" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round"/><path d="M102.0 140.0L68.0 140.0" stroke="#F2B705" stroke-width="6" stroke-linecap="round"/><path d="M112.5 101.0L83.0 84.0" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round"/><path d="M141.0 72.5L124.0 43.0" stroke="#F2B705" stroke-width="6" stroke-linecap="round"/><path d="M180.0 62.0L180.0 28.0" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round"/><path d="M219.0 72.5L236.0 43.0" stroke="#F2B705" stroke-width="6" stroke-linecap="round"/><path d="M247.5 101.0L277.0 84.0" stroke="#FDFCF8" stroke-width="6" stroke-linecap="round"/><circle cx="180" cy="140" r="64" fill="#1B46C2" stroke="#FDFCF8" stroke-width="4"/><path transform="translate(156.9 97.88) scale(0.98)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#091843" opacity="0.55"/><path transform="translate(152 92) scale(0.98)" d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill="#FDFCF8"/><rect x="56" y="52" width="12" height="12" rx="3" fill="#F2B705" transform="rotate(20 56 52)"/><rect x="300" y="60" width="12" height="12" rx="3" fill="#FDFCF8" transform="rotate(20 300 60)"/><rect x="44" y="210" width="12" height="12" rx="3" fill="#FDFCF8" transform="rotate(20 44 210)"/><rect x="316" y="214" width="12" height="12" rx="3" fill="#F2B705" transform="rotate(20 316 214)"/><rect x="96" y="30" width="12" height="12" rx="3" fill="#1B46C2" transform="rotate(20 96 30)"/><rect x="264" y="250" width="12" height="12" rx="3" fill="#1B46C2" transform="rotate(20 264 250)"/></svg>'
    }
  };

  // src/code.ts
  var FALLBACK = {
    "bg/canvas": hex("#C62E2E"),
    "bg/raised": hex("#B02222"),
    "bg/inverse": hex("#FDFCF8"),
    "bg/accent": hex("#1B46C2"),
    "bg/deep": hex("#091843"),
    "bg/scrim": hex("#091843"),
    "bg/tint": hex("#FDFCF8"),
    "text/primary": hex("#FDFCF8"),
    "text/secondary": hex("#FDFCF8"),
    "text/on-inverse": hex("#C62E2E"),
    "text/on-deep": hex("#FDFCF8"),
    "text/ink": hex("#091843"),
    "border/strong": hex("#FDFCF8"),
    "border/edge": hex("#FDFCF8"),
    "border/divider": hex("#FDFCF8"),
    "status/warning": hex("#F2B705"),
    "status/success": hex("#2FBF71")
  };
  var RUNNER_SECTION = "Runner app (mobile)";
  var WEB_SECTION = "Organiser dashboard (web)";
  var ILLUSTRATION_SECTION = "Illustrations";
  var REPORT_NAME = "Build report";
  var PHONE_W = 390;
  var PHONE_H = 844;
  var WEB_W = 1440;
  var WEB_H = 900;
  function hex(h) {
    const n = parseInt(h.slice(1), 16);
    return { r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255 };
  }
  function paint(ctx, name) {
    const v = ctx.vars.get(name);
    const base = { type: "SOLID", color: FALLBACK[name] };
    if (!v) return [base];
    return [figma.variables.setBoundVariableForPaint(base, "color", v)];
  }
  async function text(ctx, chars, style, color, opts = {}) {
    const t = figma.createText();
    const st = ctx.styles.get(style);
    if (st) await t.setTextStyleIdAsync(st.id);
    else t.fontName = { family: "Fredoka", style: "Regular" };
    t.characters = chars;
    t.fills = paint(ctx, color);
    if (opts.width) {
      t.resize(opts.width, Math.max(t.height, 1));
      t.textAutoResize = "HEIGHT";
    }
    if (opts.align) t.textAlignHorizontal = opts.align;
    if (opts.name) t.name = opts.name;
    return t;
  }
  function stack(dir, opts = {}) {
    var _a, _b, _c;
    const f = figma.createFrame();
    f.name = (_a = opts.name) != null ? _a : dir === "VERTICAL" ? "Stack" : "Row";
    f.layoutMode = dir;
    f.primaryAxisSizingMode = "AUTO";
    f.counterAxisSizingMode = "AUTO";
    f.fills = [];
    f.clipsContent = false;
    f.itemSpacing = (_b = opts.gap) != null ? _b : 0;
    const [t, r, b, l] = (_c = opts.pad) != null ? _c : [0, 0, 0, 0];
    f.paddingTop = t;
    f.paddingRight = r;
    f.paddingBottom = b;
    f.paddingLeft = l;
    if (opts.align) f.counterAxisAlignItems = opts.align;
    if (opts.justify) f.primaryAxisAlignItems = opts.justify;
    return f;
  }
  function fillWidth(child) {
    const parent = child.parent;
    if (!parent || !("layoutMode" in parent) || parent.layoutMode === "NONE") return;
    if (parent.layoutMode === "HORIZONTAL") parent.primaryAxisSizingMode = "FIXED";
    else parent.counterAxisSizingMode = "FIXED";
    if ("layoutSizingHorizontal" in child) child.layoutSizingHorizontal = "FILL";
  }
  function add(parent, child, fill = false) {
    parent.appendChild(child);
    if (fill) fillWidth(child);
    return child;
  }
  function rect(ctx, w, h, color, radius = 0) {
    const r = figma.createRectangle();
    r.resize(w, h);
    r.cornerRadius = radius;
    r.fills = paint(ctx, color);
    return r;
  }
  function variant(ctx, setName, variantName) {
    const node = ctx.comps.get(setName);
    if (!node) throw new Error(`Component "${setName}" not found on the Design System page`);
    if (node.type === "COMPONENT") return node.createInstance();
    const match = variantName ? node.children.find((c) => c.name === variantName) : void 0;
    if (variantName && !match) ctx.errors.push(`"${setName}" has no variant "${variantName}"; used the default`);
    return (match != null ? match : node.defaultVariant).createInstance();
  }
  function props(inst, values) {
    const out = {};
    for (const key of Object.keys(inst.componentProperties)) {
      const base = key.split("#")[0];
      if (base in values) out[key] = values[base];
    }
    if (Object.keys(out).length) inst.setProperties(out);
  }
  function setText(inst, layerName, chars) {
    const t = inst.findOne((n) => n.type === "TEXT" && n.name === layerName);
    if (t) t.characters = chars;
  }
  function iconId(ctx, name) {
    var _a;
    return (_a = ctx.comps.get(`icon/${name}`)) == null ? void 0 : _a.id;
  }
  function icon(ctx, name, color = "text/primary", size = 24) {
    const c = ctx.comps.get(`icon/${name}`);
    if (!c || c.type !== "COMPONENT") {
      ctx.errors.push(`icon/${name} missing`);
      const f = figma.createFrame();
      f.resize(size, size);
      f.fills = [];
      return f;
    }
    const i = c.createInstance();
    for (const n of i.findAll(() => true)) {
      if ("strokes" in n && n.strokes.length) n.strokes = paint(ctx, color);
      if (n.type !== "INSTANCE" && "fills" in n && Array.isArray(n.fills) && n.fills.length) {
        n.fills = paint(ctx, color);
      }
    }
    if (size !== 24) i.rescale(size / 24);
    return i;
  }
  function illustration(ctx, name, scale = 1) {
    const c = ctx.ills.get(name);
    if (!c) {
      ctx.errors.push(`Illustration/${name} missing`);
      const f = figma.createFrame();
      f.resize(360 * scale, 280 * scale);
      f.fills = [];
      return f;
    }
    const i = c.createInstance();
    if (scale !== 1) i.rescale(scale);
    return i;
  }
  function phone(ctx, name) {
    const f = figma.createFrame();
    f.name = name;
    f.resize(PHONE_W, PHONE_H);
    f.fills = paint(ctx, "bg/canvas");
    f.cornerRadius = 32;
    f.clipsContent = true;
    f.layoutMode = "VERTICAL";
    f.primaryAxisSizingMode = "FIXED";
    f.counterAxisSizingMode = "FIXED";
    f.paddingLeft = 24;
    f.paddingRight = 24;
    f.paddingTop = 0;
    f.paddingBottom = 0;
    f.itemSpacing = 0;
    return f;
  }
  async function statusBar(ctx, parent) {
    const bar = stack("HORIZONTAL", { name: "Status bar", justify: "SPACE_BETWEEN", align: "CENTER", pad: [16, 4, 8, 4] });
    add(bar, await text(ctx, "9:41", "Body/Strong", "text/primary"));
    const right = stack("HORIZONTAL", { gap: 6, align: "CENTER" });
    for (const w of [4, 4, 4]) add(right, rect(ctx, w, 10, "text/primary", 1));
    add(right, rect(ctx, 22, 11, "text/primary", 3));
    add(bar, right);
    add(parent, bar, true);
  }
  async function brandBar(ctx, parent, right) {
    const bar = stack("HORIZONTAL", { name: "App bar", justify: "SPACE_BETWEEN", align: "CENTER", pad: [8, 0, 16, 0] });
    const mark = stack("HORIZONTAL", { gap: 10, align: "CENTER" });
    add(mark, icon(ctx, "bolt", "text/primary", 22));
    add(mark, await text(ctx, "lightning", "Heading/Tracked", "text/primary"));
    add(bar, mark);
    if (right) add(bar, await text(ctx, right, "Label/Tracked", "text/secondary"));
    add(parent, bar, true);
  }
  async function backBar(ctx, parent, label) {
    const bar = stack("HORIZONTAL", { name: "Back bar", gap: 8, align: "CENTER", pad: [8, 0, 8, 0] });
    add(bar, icon(ctx, "chevron-left", "text/primary"));
    add(bar, await text(ctx, label, "Button/Outline", "text/primary"));
    add(parent, bar, true);
  }
  function navBar(ctx, parent, active) {
    const bar = variant(ctx, "Nav bar");
    const itemSet = ctx.comps.get("Nav item");
    if (itemSet && itemSet.type === "COMPONENT_SET") {
      const labels = ["runs", "check in", "clan", "me"];
      bar.children.forEach((child, idx) => {
        if (child.type !== "INSTANCE") return;
        const label = labels[idx];
        const target = itemSet.children.find((c) => c.name === `Item=${label}, State=${label === active ? "Active" : "Inactive"}`);
        if (target) child.swapComponent(target);
      });
    }
    parent.appendChild(bar);
    bar.layoutPositioning = "ABSOLUTE";
    bar.x = 0;
    bar.y = PHONE_H - bar.height;
    bar.resize(PHONE_W, bar.height);
  }
  async function homeIndicator(ctx, parent) {
    const r = rect(ctx, 134, 5, "text/primary", 3);
    r.name = "Home indicator";
    parent.appendChild(r);
    r.layoutPositioning = "ABSOLUTE";
    r.x = (PHONE_W - 134) / 2;
    r.y = PHONE_H - 13;
  }
  async function posterWord(ctx, chars, size) {
    const t = await text(ctx, chars, "Display/Poster", "text/primary");
    t.fontSize = size;
    const fx = ctx.effects.get("Effect/Poster shadow");
    if (fx) await t.setEffectStyleIdAsync(fx.id);
    return t;
  }
  async function display(ctx, chars, style, width, align = "LEFT") {
    const t = await text(ctx, chars, style, "text/primary", { width, align });
    const fx = ctx.effects.get("Effect/Poster shadow");
    if (fx) await t.setEffectStyleIdAsync(fx.id);
    return t;
  }
  function button(ctx, variantName, label, opts = {}) {
    var _a;
    const b = variant(ctx, "Button", `Variant=${variantName}, Size=${(_a = opts.size) != null ? _a : "Large"}, State=Default`);
    const values = { Label: label, "Show icon": !!opts.icon };
    props(b, values);
    if (opts.icon) {
      const id = iconId(ctx, opts.icon);
      if (id) {
        const key = Object.keys(b.componentProperties).find((k) => k.startsWith("Icon#"));
        if (key) b.setProperties({ [key]: id });
      }
    }
    return b;
  }
  async function screenSignIn(ctx) {
    const f = phone(ctx, "R1 \xB7 Sign in");
    await statusBar(ctx, f);
    await brandBar(ctx, f);
    const body = stack("VERTICAL", { name: "Body", gap: 20, align: "CENTER", pad: [8, 0, 0, 0] });
    add(f, body, true);
    add(body, illustration(ctx, "Arrival", 0.82));
    add(body, await display(ctx, "check in", "Display/L", 342, "CENTER"), true);
    add(body, await text(ctx, "use the email you registered with on the google form. we'll send you a 6-digit code.", "Body/Default", "text/secondary", { width: 342, align: "CENTER" }), true);
    const input = variant(ctx, "Input", "State=Focused");
    props(input, { Label: "email", Value: "amal@lightning.run", Helper: "the email you used on the google form" });
    add(body, input, true);
    add(body, button(ctx, "Primary", "send my code", { icon: "bolt" }), true);
    add(body, button(ctx, "Ghost", "organiser? sign in on the web", { size: "Small" }));
    const word = await posterWord(ctx, "run", 150);
    f.appendChild(word);
    word.layoutPositioning = "ABSOLUTE";
    word.x = (PHONE_W - word.width) / 2;
    word.y = PHONE_H - word.height + 30;
    word.opacity = 0.9;
    await homeIndicator(ctx, f);
    return f;
  }
  async function screenHome(ctx) {
    const f = phone(ctx, "R2 \xB7 Home (your runs)");
    await statusBar(ctx, f);
    await brandBar(ctx, f, "hey amal");
    const body = stack("VERTICAL", { name: "Body", gap: 16, pad: [0, 0, 110, 0] });
    add(f, body, true);
    add(body, await display(ctx, "your runs", "Display/L", 342), true);
    const open = variant(ctx, "Event card", "Status=Open");
    props(open, { "Event name": "Sunday Run & Coffee Rave" });
    add(body, open, true);
    const next = variant(ctx, "Event card", "Status=Upcoming");
    props(next, { "Event name": "Weligama Run & Rave" });
    setText(next, "When", "fri 14 nov \xB7 5:30 pm");
    add(body, next, true);
    const stats = stack("HORIZONTAL", { name: "My stats", gap: 16 });
    for (const [label, value, sub] of [["runs this season", "12", "4 more than last"], ["week streak", "4", "keep it alive sunday"]]) {
      const s = variant(ctx, "Stat");
      props(s, { Label: label, Value: value, Sub: sub });
      add(stats, s);
      fillWidth(s);
    }
    add(body, stats, true);
    const clan = variant(ctx, "Clan card", "Size=Compact");
    props(clan, { "Clan name": "Titans" });
    add(body, clan, true);
    navBar(ctx, f, "runs");
    return f;
  }
  async function screenPermission(ctx) {
    const f = phone(ctx, "R3 \xB7 Location permission primer");
    await statusBar(ctx, f);
    await backBar(ctx, f, "Sunday Run & Coffee Rave");
    const body = stack("VERTICAL", { name: "Body", gap: 20, pad: [0, 0, 32, 0] });
    add(f, body, true);
    const art = stack("VERTICAL", { align: "CENTER" });
    add(art, illustration(ctx, "Location ping", 0.7));
    add(body, art, true);
    add(body, await display(ctx, "let lightning find you at the start line", "Display/M", 342), true);
    const list = stack("VERTICAL", { name: "Why location", gap: 14 });
    for (const [ic, line] of [
      ["clock", "only while check-in is open (6:00 to 7:30 am)"],
      ["map-pin", "only to see if you are within 10 m of the start"],
      ["check-circle", "we keep your check-in time, not your route"]
    ]) {
      const row = stack("HORIZONTAL", { gap: 12, align: "CENTER" });
      add(row, icon(ctx, ic));
      add(row, await text(ctx, line, "Body/Default", "text/primary", { width: 300 }));
      add(list, row, true);
    }
    add(body, list, true);
    add(body, button(ctx, "Primary", "allow while check-in is open", { icon: "locate" }), true);
    add(body, button(ctx, "Ghost", "not now \xB7 use the QR code at the door", { size: "Small" }), true);
    await homeIndicator(ctx, f);
    return f;
  }
  async function screenCheckIn(ctx) {
    const f = phone(ctx, "R4 \xB7 Check in (near)");
    await statusBar(ctx, f);
    await backBar(ctx, f, "your runs");
    const body = stack("VERTICAL", { name: "Body", gap: 18, align: "CENTER", pad: [0, 0, 110, 0] });
    add(f, body, true);
    add(body, await display(ctx, "Sunday Run & Coffee Rave", "Display/M", 342), true);
    add(body, await text(ctx, "havelock park \xB7 check-in 6:00 to 7:30 am", "Body/Small", "text/secondary", { width: 342 }), true);
    const meter = variant(ctx, "Proximity meter", "State=Near");
    add(body, meter);
    const notice = variant(ctx, "Notice", "Tone=Info");
    props(notice, { Message: "walk to the blue flag by the pavilion. we'll check you in when you're within 10 m." });
    add(body, notice, true);
    const cta = variant(ctx, "Check-in button", "State=Ready");
    add(body, cta, true);
    add(body, button(ctx, "Quiet", "gps not working? show my QR", { icon: "qr", size: "Small" }));
    navBar(ctx, f, "check in");
    return f;
  }
  async function screenYoureIn(ctx) {
    const f = phone(ctx, "R5 \xB7 You're in (clan reveal)");
    await statusBar(ctx, f);
    await brandBar(ctx, f, "7:42 am");
    const body = stack("VERTICAL", { name: "Body", gap: 20, align: "CENTER", pad: [0, 0, 110, 0] });
    add(f, body, true);
    add(body, illustration(ctx, "Celebration", 0.5));
    add(body, await display(ctx, "you're in", "Display/XL", 342, "CENTER"), true);
    add(body, await text(ctx, "checked in at 7:42 am \xB7 3.2 m from the flag", "Body/Small", "text/secondary", { width: 342, align: "CENTER" }), true);
    const clan = variant(ctx, "Clan card", "Size=Reveal");
    props(clan, { "Clan name": "Titans" });
    add(body, clan, true);
    add(body, button(ctx, "Secondary", "share my clan", { icon: "share" }), true);
    navBar(ctx, f, "check in");
    return f;
  }
  async function screenQr(ctx) {
    const f = phone(ctx, "R6 \xB7 QR fallback");
    await statusBar(ctx, f);
    await backBar(ctx, f, "check in");
    const body = stack("VERTICAL", { name: "Body", gap: 20, align: "CENTER", pad: [0, 0, 110, 0] });
    add(f, body, true);
    add(body, await display(ctx, "show this at the door", "Display/M", 342, "CENTER"), true);
    const card = stack("VERTICAL", { name: "QR card", gap: 14, align: "CENTER", pad: [24, 24, 24, 24] });
    card.fills = paint(ctx, "bg/inverse");
    card.cornerRadius = 22;
    const grid = figma.createFrame();
    grid.name = "QR code (placeholder pattern)";
    grid.resize(220, 220);
    grid.fills = [];
    const cells = 11;
    const cell = 220 / cells;
    for (let r = 0; r < cells; r++) for (let c = 0; c < cells; c++) {
      const finder = r < 3 && c < 3 || r < 3 && c > 7 || r > 7 && c < 3;
      const on = finder ? !(r % 10 === 1 && c % 10 === 1) && !(r === 1 && c === 9 || r === 9 && c === 1) : (r * 7 + c * 3 + r * c) % 3 === 0;
      if (!on) continue;
      const sq = rect(ctx, cell, cell, "text/ink", 2);
      sq.x = c * cell;
      sq.y = r * cell;
      grid.appendChild(sq);
    }
    add(card, grid);
    add(card, await text(ctx, "AMAL PERERA \xB7 TITANS \xB7 SUNDAY RUN", "Label/Tracked", "text/ink"));
    add(body, card);
    const notice = variant(ctx, "Notice", "Tone=Info");
    props(notice, { Message: "a marshal scans this to check you in. the code refreshes every 30 seconds." });
    add(body, notice, true);
    add(body, button(ctx, "Secondary", "try gps check-in again", { icon: "locate" }), true);
    navBar(ctx, f, "check in");
    return f;
  }
  async function screenClan(ctx) {
    const f = phone(ctx, "R7 \xB7 Clan (together)");
    await statusBar(ctx, f);
    await brandBar(ctx, f, "season 3");
    const body = stack("VERTICAL", { name: "Body", gap: 18, pad: [0, 0, 110, 0] });
    add(f, body, true);
    const clan = variant(ctx, "Clan card", "Size=Compact");
    props(clan, { "Clan name": "Titans" });
    add(body, clan, true);
    const goal = stack("VERTICAL", { name: "Together goal", gap: 10, pad: [20, 20, 20, 20] });
    goal.strokes = paint(ctx, "border/strong");
    goal.strokeWeight = 1;
    goal.cornerRadius = 4;
    add(goal, await text(ctx, "together this month", "Label/Tracked", "text/secondary"));
    const nums = stack("HORIZONTAL", { gap: 6, align: "BASELINE" });
    add(nums, await text(ctx, "312", "Number/Stat", "text/primary"));
    add(nums, await text(ctx, "/ 400 km", "Number/Small", "text/secondary"));
    add(goal, nums);
    const track = figma.createFrame();
    track.name = "Progress";
    track.resize(302, 10);
    track.cornerRadius = 5;
    track.fills = paint(ctx, "bg/tint");
    const fill = rect(ctx, 302 * 0.78, 10, "bg/inverse", 5);
    track.appendChild(fill);
    add(goal, track, true);
    add(goal, await text(ctx, "88 km to go: every titan's run counts. no ranks, just the total.", "Body/Small", "text/secondary", { width: 300 }), true);
    add(body, goal, true);
    add(body, await text(ctx, "running sunday", "Label/Tracked", "text/secondary"));
    for (const [name, meta] of [["Nimal Silva", "12 runs \xB7 first to arrive twice"], ["Dilani Jayasinghe", "new this month \xB7 say hi"], ["Kasun Fernando", "8 runs \xB7 pacer, 6:00 /km"]]) {
      const row = variant(ctx, "Runner row", "Status=Checked in");
      props(row, { Name: name, Meta: meta });
      const initials = row.findOne((n) => {
        var _a;
        return n.type === "TEXT" && ((_a = n.parent) == null ? void 0 : _a.name) === "Avatar";
      });
      if (initials) initials.characters = name.split(" ").map((p) => p[0]).join("");
      const pill = row.findOne((n) => n.type === "INSTANCE" && n.name === "Status pill");
      if (pill) props(pill, { Label: "titans" });
      add(body, row, true);
    }
    navBar(ctx, f, "clan");
    return f;
  }
  async function screenNoSignal(ctx) {
    const f = phone(ctx, "R8 \xB7 No signal (fallback)");
    await statusBar(ctx, f);
    await backBar(ctx, f, "check in");
    const body = stack("VERTICAL", { name: "Body", gap: 18, align: "CENTER", pad: [0, 0, 110, 0] });
    add(f, body, true);
    add(body, illustration(ctx, "No signal", 0.72));
    add(body, await display(ctx, "we can't find you yet", "Display/M", 342, "CENTER"), true);
    add(body, await text(ctx, "you might be indoors or under trees. no stress: there are two other ways in.", "Body/Default", "text/secondary", { width: 342, align: "CENTER" }), true);
    const warn = variant(ctx, "Notice", "Tone=Warning");
    props(warn, { Message: "gps is weak (\xB142 m). step outside or near a window." });
    add(body, warn, true);
    add(body, button(ctx, "Primary", "try again", { icon: "locate" }), true);
    add(body, button(ctx, "Secondary", "show my QR at the door", { icon: "qr" }), true);
    navBar(ctx, f, "check in");
    return f;
  }
  function webFrame(ctx, name) {
    const f = figma.createFrame();
    f.name = name;
    f.resize(WEB_W, WEB_H);
    f.fills = paint(ctx, "bg/canvas");
    f.clipsContent = true;
    f.layoutMode = "VERTICAL";
    f.primaryAxisSizingMode = "FIXED";
    f.counterAxisSizingMode = "FIXED";
    f.paddingLeft = 96;
    f.paddingRight = 96;
    f.paddingTop = 0;
    f.paddingBottom = 48;
    f.itemSpacing = 28;
    return f;
  }
  async function webHeader(ctx, parent) {
    const bar = stack("HORIZONTAL", { name: "Header", justify: "SPACE_BETWEEN", align: "CENTER", pad: [24, 0, 8, 0] });
    const mark = stack("HORIZONTAL", { gap: 10, align: "CENTER" });
    add(mark, icon(ctx, "bolt", "text/primary", 22));
    add(mark, await text(ctx, "lightning", "Heading/Tracked", "text/primary"));
    add(bar, mark);
    const nav = stack("HORIZONTAL", { gap: 4, align: "CENTER" });
    for (const l of ["runner view", "organisers", "account"]) add(nav, button(ctx, "Ghost", l, { size: "Small" }));
    add(nav, button(ctx, "Quiet", "sign out", { size: "Small" }));
    add(bar, nav);
    add(parent, bar, true);
  }
  async function webEventHead(ctx, parent, activeTab) {
    const head = stack("VERTICAL", { name: "Event head", gap: 12 });
    const top = stack("HORIZONTAL", { justify: "SPACE_BETWEEN", align: "CENTER" });
    add(top, await text(ctx, "back to events", "Button/Outline", "text/secondary"));
    const live = variant(ctx, "Pill", "Style=Accent");
    props(live, { Label: "live \xB7 128 in" });
    add(top, live);
    add(head, top, true);
    add(head, await display(ctx, "Sunday Run & Coffee Rave", "Display/XL", 1248), true);
    add(head, await text(ctx, "havelock park, colombo 5 \xB7 check-in 6:00 to 7:30 am \xB7 radius 25 m", "Body/Default", "text/secondary"));
    const tabs = stack("HORIZONTAL", { name: "Tabs", gap: 4 });
    tabs.strokes = paint(ctx, "border/divider");
    tabs.strokeTopWeight = 0;
    tabs.strokeLeftWeight = 0;
    tabs.strokeRightWeight = 0;
    tabs.strokeBottomWeight = 1;
    for (const t of ["attendance", "participants", "clans", "door qr", "sheets", "settings"]) {
      const tab = variant(ctx, "Tab", `State=${t === activeTab ? "Active" : "Inactive"}`);
      props(tab, { Label: t });
      add(tabs, tab);
    }
    add(head, tabs, true);
    add(parent, head, true);
  }
  async function screenAttendance(ctx) {
    const f = webFrame(ctx, "W1 \xB7 Attendance (live)");
    await webHeader(ctx, f);
    await webEventHead(ctx, f, "attendance");
    const stats = stack("HORIZONTAL", { name: "Stats", gap: 32 });
    for (const [l, v, s] of [["registered", "200", "from the google form"], ["checked in", "128", "64% of registered"], ["not here yet", "72", "check-in closes 7:30 am"], ["needs review", "3", "web check-ins flagged"]]) {
      const st = variant(ctx, "Stat");
      props(st, { Label: l, Value: v, Sub: s });
      add(stats, st);
      fillWidth(st);
    }
    add(f, stats, true);
    const cols = stack("HORIZONTAL", { name: "Columns", gap: 32 });
    const clans = variant(ctx, "Panel");
    props(clans, { Legend: "clans \xB7 together 128" });
    add(cols, clans);
    fillWidth(clans);
    const clanBody = stack("VERTICAL", { name: "Clan bars", gap: 18, pad: [44, 24, 24, 24] });
    clanBody.resize(560, 300);
    for (const [name, n, color] of [["Titans", 44, "#1B46C2"], ["Pacers", 43, "#FDFCF8"], ["Ravers", 41, "#F2B705"]]) {
      const row = stack("VERTICAL", { gap: 8 });
      const line = stack("HORIZONTAL", { justify: "SPACE_BETWEEN", align: "CENTER" });
      const nm = stack("HORIZONTAL", { gap: 10, align: "CENTER" });
      const dot = figma.createEllipse();
      dot.resize(12, 12);
      dot.fills = [{ type: "SOLID", color: hex(color) }];
      dot.strokes = paint(ctx, "border/strong");
      dot.strokeWeight = 1.5;
      add(nm, dot);
      add(nm, await text(ctx, name, "Body/Strong", "text/primary"));
      add(line, nm);
      add(line, await text(ctx, `${n}`, "Number/Small", "text/primary"));
      add(row, line, true);
      const track = figma.createFrame();
      track.resize(500, 4);
      track.fills = paint(ctx, "border/divider");
      track.appendChild(rect(ctx, 500 * (n / 50), 4, "bg/inverse"));
      add(row, track, true);
      add(clanBody, row, true);
    }
    const arrivals = stack("VERTICAL", { name: "Latest arrivals", gap: 0, pad: [28, 20, 12, 20] });
    arrivals.strokes = paint(ctx, "border/strong");
    arrivals.strokeWeight = 1;
    arrivals.cornerRadius = 4;
    const legend = stack("HORIZONTAL", { name: "Legend", pad: [0, 8, 0, 8] });
    legend.fills = paint(ctx, "bg/canvas");
    add(legend, await text(ctx, "latest arrivals", "Label/Tracked", "text/primary"));
    arrivals.appendChild(legend);
    legend.layoutPositioning = "ABSOLUTE";
    legend.x = 14;
    legend.y = -9;
    for (const [status, name, meta] of [["New arrival", "Sachini Wickramasinghe", "7:42 am \xB7 6.1 m \xB7 proximity"], ["Checked in", "Kasun Fernando", "7:40 am \xB7 4.5 m \xB7 proximity"], ["Checked in", "Nimal Silva", "7:38 am \xB7 qr at the door"], ["Checked in", "Amal Perera", "7:35 am \xB7 3.2 m \xB7 proximity"]]) {
      const row = variant(ctx, "Runner row", `Status=${status}`);
      props(row, { Name: name, Meta: meta });
      const initials = row.findOne((n) => {
        var _a;
        return n.type === "TEXT" && ((_a = n.parent) == null ? void 0 : _a.name) === "Avatar";
      });
      if (initials) initials.characters = name.split(" ").map((p) => p[0]).join("");
      add(arrivals, row, true);
    }
    add(cols, arrivals);
    fillWidth(arrivals);
    add(f, cols, true);
    f.appendChild(clanBody);
    clanBody.layoutPositioning = "ABSOLUTE";
    clanBody.x = clans.absoluteTransform[0][2] - f.absoluteTransform[0][2];
    clanBody.y = clans.absoluteTransform[1][2] - f.absoluteTransform[1][2];
    clanBody.resize(clans.width, clanBody.height);
    const panelText = clans.findOne((n) => n.type === "TEXT" && n.parent === clans);
    if (panelText) panelText.visible = false;
    clans.resize(clans.width, Math.max(clans.height, clanBody.height));
    return f;
  }
  async function screenRoster(ctx) {
    const f = webFrame(ctx, "W2 \xB7 Door roster (marshal)");
    await webHeader(ctx, f);
    await webEventHead(ctx, f, "participants");
    const tools = stack("HORIZONTAL", { name: "Tools", gap: 24, align: "MAX" });
    const search = variant(ctx, "Input", "State=Focused");
    props(search, { Label: "find a runner", Value: "dil", Helper: "name, email or phone" });
    add(tools, search);
    fillWidth(search);
    for (const [style, l] of [["Filled", "everyone 200"], ["Outline", "not here 72"], ["Warning", "needs review 3"]]) {
      const p = variant(ctx, "Pill", `Style=${style}`);
      props(p, { Label: l, "Show dot": false });
      add(tools, p);
    }
    add(tools, button(ctx, "Secondary", "export csv", { icon: "sheet", size: "Small" }));
    add(f, tools, true);
    const list = stack("VERTICAL", { name: "Roster", gap: 0 });
    for (const [status, name, meta, action] of [
      ["Not here", "Dilani Jayasinghe", "registered \xB7 10k group \xB7 first run", "check in"],
      ["Not here", "Dilshan Mendis", "registered \xB7 5k group", "check in"],
      ["Checked in", "Dilini Perera", "7:21 am \xB7 qr at the door", "undo"]
    ]) {
      const line = stack("HORIZONTAL", { gap: 24, align: "CENTER" });
      const row = variant(ctx, "Runner row", `Status=${status}`);
      props(row, { Name: name, Meta: meta });
      const initials = row.findOne((n) => {
        var _a;
        return n.type === "TEXT" && ((_a = n.parent) == null ? void 0 : _a.name) === "Avatar";
      });
      if (initials) initials.characters = name.split(" ").map((p) => p[0]).join("");
      add(line, row);
      fillWidth(row);
      add(line, button(ctx, action === "undo" ? "Quiet" : "Primary", action, { size: "Small", icon: action === "undo" ? void 0 : "check" }));
      add(list, line, true);
    }
    add(f, list, true);
    const tip = variant(ctx, "Notice", "Tone=Info");
    props(tip, { Message: 'marshal tip: first-timers are tagged "first run". give them a wave and point them to their clan flag.' });
    add(f, tip);
    tip.resize(700, tip.height);
    return f;
  }
  async function buildIllustrations(ctx, page) {
    await figma.setCurrentPageAsync(page);
    const existing = page.findChild((n) => n.type === "SECTION" && n.name === ILLUSTRATION_SECTION);
    if (existing) {
      for (const c of existing.findAllWithCriteria({ types: ["COMPONENT"] })) {
        if (c.name.startsWith("Illustration/")) ctx.ills.set(c.name.replace("Illustration/", ""), c);
      }
      if (ctx.ills.size === Object.keys(ILLUSTRATIONS).length) return;
      existing.remove();
      ctx.ills.clear();
    }
    const section = figma.createSection();
    section.name = ILLUSTRATION_SECTION;
    section.x = 0;
    section.y = 0;
    section.fills = paint(ctx, "bg/canvas");
    const col = stack("VERTICAL", { name: "Content", gap: 40, pad: [80, 96, 96, 96] });
    section.appendChild(col);
    col.resize(1600, 100);
    col.primaryAxisSizingMode = "AUTO";
    add(col, await display(ctx, "Illustrations", "Display/L", 1408));
    add(col, await text(ctx, "Flat, chunky, three-colour (cream, pacer blue, navy shadow) with yellow as a rare accent, lifted from the Instagram poster style. Each is a component (Illustration/*) on a 360 x 280 artboard for the red canvas. Always provide the alt text, or mark it decorative when the text beside it says the same thing.", "Body/Large", "text/secondary", { width: 1250 }));
    const grid = stack("HORIZONTAL", { name: "Illustration grid", gap: 32 });
    grid.layoutWrap = "WRAP";
    grid.counterAxisSpacing = 40;
    add(col, grid, true);
    grid.counterAxisSizingMode = "AUTO";
    for (const [name, cfg] of Object.entries(ILLUSTRATIONS)) {
      const card = stack("VERTICAL", { name: `Card/${name}`, gap: 12 });
      card.resize(680, 100);
      card.primaryAxisSizingMode = "AUTO";
      const comp = figma.createComponent();
      comp.name = `Illustration/${name}`;
      comp.resize(360, 280);
      comp.fills = [];
      comp.clipsContent = false;
      const svg = figma.createNodeFromSvg(cfg.svg);
      for (const child of [...svg.children]) {
        comp.appendChild(child);
        if ("constraints" in child) child.constraints = { horizontal: "SCALE", vertical: "SCALE" };
      }
      svg.remove();
      comp.description = `${cfg.use} Alt text: "${cfg.alt}"`;
      const board = figma.createFrame();
      board.name = "Artboard";
      board.resize(680, 360);
      board.cornerRadius = 4;
      board.fills = [];
      board.strokes = paint(ctx, "border/divider");
      board.dashPattern = [6, 6];
      board.appendChild(comp);
      comp.x = 160;
      comp.y = 40;
      add(card, board);
      add(card, await text(ctx, name, "Display/M", "text/primary"));
      add(card, await text(ctx, `Use: ${cfg.use}`, "Body/Small", "text/primary", { width: 680 }));
      add(card, await text(ctx, `Alt text: "${cfg.alt}"`, "Body/Small", "text/secondary", { width: 680 }));
      add(grid, card);
      ctx.ills.set(name, comp);
    }
    section.resizeWithoutConstraints(1600, col.height);
  }
  async function buildSection(ctx, page, name, y, intro, builders, frameW, frameH, perRow) {
    const old = page.findChild((n) => n.type === "SECTION" && n.name === name);
    if (old) old.remove();
    const section = figma.createSection();
    section.name = name;
    section.x = 0;
    section.y = y;
    section.fills = [{ type: "SOLID", color: hex("#2B0F12") }];
    const head = stack("VERTICAL", { name: "Section header", gap: 10 });
    section.appendChild(head);
    head.x = 80;
    head.y = 64;
    add(head, await display(ctx, name, "Display/L", 1400));
    add(head, await text(ctx, intro, "Body/Large", "text/secondary", { width: 1300 }));
    const gap = 80;
    const top = 64 + head.height + 56;
    let built = 0;
    for (let i = 0; i < builders.length; i++) {
      const [label, fn] = builders[i];
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const x = 80 + col * (frameW + gap);
      const yy = top + row * (frameH + 120);
      try {
        const frame = await fn(ctx);
        section.appendChild(frame);
        frame.x = x;
        frame.y = yy;
        const caption = await text(ctx, label, "Label/Tracked", "text/secondary", { width: frameW });
        section.appendChild(caption);
        caption.x = x;
        caption.y = yy + frameH + 16;
        built++;
      } catch (e) {
        ctx.errors.push(`${label}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const rows = Math.ceil(builders.length / perRow);
    section.resizeWithoutConstraints(80 * 2 + perRow * frameW + (perRow - 1) * gap, top + rows * (frameH + 120) + 40);
    figma.notify(`${name}: ${built}/${builders.length} screens`);
    return section;
  }
  async function buildAppViews(ctx, page) {
    await figma.setCurrentPageAsync(page);
    const runner = await buildSection(
      ctx,
      page,
      RUNNER_SECTION,
      0,
      "Reference views for the participant app (390 x 844). One hero action per screen, in the thumb zone; every GPS path has a fallback; clans are framed cooperatively. Built from Design System components, so edits to components flow through.",
      [
        ["R1 \xB7 Sign in", screenSignIn],
        ["R2 \xB7 Home (your runs)", screenHome],
        ["R3 \xB7 Location permission primer", screenPermission],
        ["R4 \xB7 Check in (near)", screenCheckIn],
        ["R5 \xB7 You're in (clan reveal)", screenYoureIn],
        ["R6 \xB7 QR fallback", screenQr],
        ["R7 \xB7 Clan (together)", screenClan],
        ["R8 \xB7 No signal (fallback)", screenNoSignal]
      ],
      PHONE_W,
      PHONE_H,
      4
    );
    await buildSection(
      ctx,
      page,
      WEB_SECTION,
      runner.y + runner.height + 160,
      "Reference views for the organiser dashboard (1440 x 900): live attendance with cooperative clan totals, and the door roster marshals use for one-tap fallback check-in.",
      [
        ["W1 \xB7 Attendance (live)", screenAttendance],
        ["W2 \xB7 Door roster (marshal)", screenRoster]
      ],
      WEB_W,
      WEB_H,
      2
    );
    const oldReport = page.findChild((n) => n.name === REPORT_NAME);
    if (oldReport) oldReport.remove();
    if (ctx.errors.length) {
      const report = stack("VERTICAL", { name: REPORT_NAME, gap: 8, pad: [24, 24, 24, 24] });
      report.fills = [{ type: "SOLID", color: hex("#091843") }];
      add(report, await text(ctx, "Build report: items to check", "Display/M", "text/primary"));
      for (const e of ctx.errors) add(report, await text(ctx, `\xB7 ${e}`, "Body/Small", "text/primary", { width: 800 }));
      report.x = -1e3;
      report.y = 0;
      page.appendChild(report);
    }
  }
  async function loadContext(designPage) {
    var _a;
    for (const style of ["Regular", "Medium", "SemiBold", "Bold"]) {
      await figma.loadFontAsync({ family: "Fredoka", style });
    }
    const vars = /* @__PURE__ */ new Map();
    for (const v of await figma.variables.getLocalVariablesAsync("COLOR")) vars.set(v.name, v);
    const styles = /* @__PURE__ */ new Map();
    for (const s of await figma.getLocalTextStylesAsync()) styles.set(s.name, s);
    const effects = /* @__PURE__ */ new Map();
    for (const s of await figma.getLocalEffectStylesAsync()) effects.set(s.name, s);
    await designPage.loadAsync();
    const comps = /* @__PURE__ */ new Map();
    for (const n of designPage.findAllWithCriteria({ types: ["COMPONENT_SET", "COMPONENT"] })) {
      if (n.type === "COMPONENT" && ((_a = n.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") continue;
      comps.set(n.name, n);
    }
    return { vars, styles, effects, comps, ills: /* @__PURE__ */ new Map(), errors: [] };
  }
  async function main() {
    var _a, _b;
    const pageByName = (name) => figma.root.children.find((p) => p.name === name);
    const designPage = pageByName("Design System");
    if (!designPage) {
      figma.closePlugin('Open the "Lightning Run Club: Design System" file first (no "Design System" page found).');
      return;
    }
    const illPage = (_a = pageByName("Illustrations")) != null ? _a : (() => {
      const p = figma.createPage();
      p.name = "Illustrations";
      return p;
    })();
    const viewsPage = (_b = pageByName("App Views")) != null ? _b : (() => {
      const p = figma.createPage();
      p.name = "App Views";
      return p;
    })();
    figma.notify("Lightning: loading design system\u2026");
    const ctx = await loadContext(designPage);
    const missing = ["Button", "Pill", "Tab", "Input", "Check-in button", "Proximity meter", "Stat", "Runner row", "Clan card", "Notice", "Event card", "Panel", "Nav item", "Nav bar"].filter((n) => !ctx.comps.has(n));
    if (missing.length) ctx.errors.push(`Missing components: ${missing.join(", ")}`);
    figma.notify("Lightning: building illustrations\u2026");
    await illPage.loadAsync();
    await buildIllustrations(ctx, illPage);
    figma.notify("Lightning: building app views\u2026");
    await viewsPage.loadAsync();
    await buildAppViews(ctx, viewsPage);
    figma.viewport.scrollAndZoomIntoView(viewsPage.children);
    figma.closePlugin(
      ctx.errors.length ? `Built with ${ctx.errors.length} issue(s): see the "${REPORT_NAME}" frame on App Views.` : "Lightning: illustrations and 10 app views built."
    );
  }
  main().catch((e) => {
    figma.closePlugin(`Lightning builder failed: ${e instanceof Error ? e.message : String(e)}`);
  });
})();
