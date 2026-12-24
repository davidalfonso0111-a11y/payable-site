/* Payable: 3D tafel (hero), bestelreis (Zo werkt het) en live bestellingen.
   Soepel en licht: één animatielus, rendert alleen wat in beeld is, lagere resolutie
   op telefoons, geen echte schaduwen, statisch bij "minder beweging". */
(function () {
  "use strict";

  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  var small = Math.min(screen.width, screen.height) < 700;

  /* ---------------- live bestellingen (DOM, alleen transform/opacity) ---------------- */
  var I = window.PI18N || { t: function (k) { return k; }, items: function () { return ["2× Gin & tonic"]; }, onChange: function () {} };
  var tr = function (k) { return I.t(k); };
  var rowsEl = document.getElementById("liveRows");
  var ROW = 58, GAP = 8, MAX = 3, seed = 7;
  function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  var rows = [];
  function makeRow(fresh) {
    var el = document.createElement("div");
    var cash = rnd() < 0.25;
    el.className = "order" + (fresh ? " fresh" : "");
    el.innerHTML = '<span class="tbl">' + (1 + Math.floor(rnd() * 24)) + '</span><span>' + pick(I.items()) +
      '<small>' + (fresh ? tr("t_now") : tr("t_minpre") + (2 + Math.floor(rnd() * 8)) + " " + tr("t_minago")) + '</small></span><span class="pill ' +
      (fresh ? "nieuw" : cash ? "cash" : "paid") + '">' + (fresh ? tr("t_new") : cash ? tr("t_cash") : tr("t_paid")) + "</span>";
    el.dataset.final = cash ? "cash" : "paid";
    return el;
  }
  function layout() {
    rows.forEach(function (r, i) {
      r.style.transform = "translateY(" + (i * (ROW + GAP)) + "px)";
      r.style.opacity = i < MAX ? "1" : "0";
    });
  }
  function fillRows() {
    rows.forEach(function (r) { r.remove(); }); rows = [];
    for (var i = 0; i < MAX; i++) { var r0 = makeRow(false); rowsEl.appendChild(r0); rows.push(r0); }
    layout();
  }
  if (rowsEl) { fillRows(); I.onChange(fillRows); }
  var liveTimer = 0, liveVisible = true;
  function addOrder() {
    var el = makeRow(true);
    el.style.transform = "translateY(-" + (ROW + GAP) + "px)";
    el.style.opacity = "0";
    rowsEl.insertBefore(el, rowsEl.firstChild);
    rows.unshift(el);
    rows.forEach(function (r, i) { if (i > 0) r.classList.remove("fresh"); });
    requestAnimationFrame(function () { requestAnimationFrame(layout); });
    setTimeout(function () {
      var pill = el.querySelector(".pill"), fin = el.dataset.final;
      pill.className = "pill " + fin; pill.textContent = fin === "cash" ? tr("t_cash") : tr("t_paid");
    }, 1400);
    while (rows.length > MAX + 1) { var old = rows.pop(); old.remove(); }
  }

  /* ---------------- WebGL beschikbaar? ---------------- */
  var hasGL = false;
  try { var c = document.createElement("canvas"); hasGL = !!(window.THREE && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) {}
  if (!hasGL) {
    document.documentElement.classList.add("no3d");
    if (rowsEl && !reduced) setInterval(function () { if (!document.hidden) addOrder(); }, 3400);
    return;
  }
  var T = THREE;

  /* ---------------- helpers ---------------- */
  var C = { ink: 0x131826, panel: 0x1a2133, raised: 0x222b40, line: 0x2c3650, text: 0xe9ecf4, accent: 0xa9b4ff, ok: 0x5ed3a0, warn: 0xe9b866 };
  var FONT = '"Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function canvasTex(w, h, draw) {
    var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    var g = cv.getContext("2d"); draw(g, w, h);
    var tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4; return tx;
  }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function shapeRR(w, h, r) {
    var s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  function planeRR(w, h, r) {
    var g = new T.ShapeGeometry(shapeRR(w, h, r), 6), uv = g.attributes.uv, p = g.attributes.position;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  }
  var std = function (color, o) { return new T.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.6, metalness: 0 }, o || {})); };
  var basic = function (o) { return new T.MeshBasicMaterial(o); };
  var phys = function (color, o) { return new T.MeshPhysicalMaterial(Object.assign({ color: color, roughness: 0.4, metalness: 0 }, o || {})); };
  var glassMat = function () { return phys(0xeef3ff, { roughness: 0.02, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.5, specularIntensity: 1, envMapIntensity: 2.2, side: T.DoubleSide, depthWrite: false }); };
  var porcelain = function () { return phys(0xf6f4ee, { roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 1.1 }); };
  var steel = function (o) { return std(0xc9ced8, Object.assign({ metalness: 0.95, roughness: 0.22, envMapIntensity: 1.3 }, o || {})); };

  /* studio-omgeving voor echte reflecties (eenmalig, per renderer) */
  function envMap(renderer) {
    var es = new T.Scene();
    var room = new T.Mesh(new T.BoxGeometry(20, 10, 20), new T.MeshStandardMaterial({ color: 0x4a5270, side: T.BackSide, emissive: 0x1c2236 })); room.position.y = 4; es.add(room);
    function panel(w, h, x, y, z, ry, rx, col, k) { var m = new T.Mesh(new T.PlaneGeometry(w, h), basic({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); es.add(m); }
    panel(10, 5, 0, 8.9, 0, 0, Math.PI / 2, 0xfff1dd, 4);      // warm plafondlicht
    panel(6, 6, -9.9, 4, -2, Math.PI / 2, 0, 0xffd9a8, 3);    // raam links, warm
    panel(6, 5, 9.9, 3.5, 3, -Math.PI / 2, 0, 0xb8c2ff, 2.2);   // koel accent rechts
    panel(12, 2, 0, 2.5, -9.9, 0, 0, 0xffffff, 2);
    panel(12, 2, 0, 2.5, 9.9, Math.PI, 0, 0xfff4e6, 1.6);           // lichtstrook achter
    var pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(es, 0.035).texture; pm.dispose();
    return tex;
  }
  function woodTex() {
    return canvasTex(1024, 1024, function (g, w, h) {
      g.fillStyle = "#6e4a31"; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 2) {
        var v = Math.sin(y * 0.045 + Math.sin(y * 0.011) * 3) * 0.5 + Math.sin(y * 0.19) * 0.18 + Math.sin(y * 0.6) * 0.06;
        var l = Math.round(16 * v);
        g.fillStyle = "rgba(" + (v > 0 ? "255,214,170," + (0.06 + 0.05 * v) : "40,20,8," + (0.12 - 0.08 * v)) + ")";
        g.fillRect(0, y, w, 2 + (l > 8 ? 1 : 0));
      }
      for (var k = 0; k < 9; k++) { var cx = (k * 397) % w, cy = (k * 613) % h; var gr = g.createRadialGradient(cx, cy, 2, cx, cy, 26); gr.addColorStop(0, "rgba(30,14,5,.45)"); gr.addColorStop(1, "rgba(30,14,5,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, 34, 12, 0, 0, 7); g.fill(); }
      for (var n = 0; n < 2600; n++) { g.fillStyle = "rgba(20,10,4," + (Math.random() * 0.08) + ")"; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 60 + 10, 1); }
    });
  }
  function brushedTex() {
    return canvasTex(512, 512, function (g, w, h) {
      g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
      for (var n = 0; n < 5000; n++) { var c = 110 + Math.random() * 60 | 0; g.fillStyle = "rgba(" + c + "," + c + "," + c + ",.35)"; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 160 + 40, 1); }
    });
  }
  function linenTex() {
    return canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = "#d9d3c7"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < w; i += 2) { g.fillStyle = "rgba(0,0,0," + (0.03 + Math.random() * 0.04) + ")"; g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
    });
  }

  /* ---------------- textures (one time) ---------------- */
  function qrTex() {
    return canvasTex(160, 210, function (g, w, h) {
      g.fillStyle = "#f4f5f9"; rrect(g, 0, 0, w, h, 14); g.fill();
      var n = 21, m = 6, s = (w - 2 * m * 2) / n, ox = m * 2, oy = m * 2, sd = 11;
      g.fillStyle = "#131826";
      function finder(x, y) { g.fillRect(ox + x * s, oy + y * s, 7 * s, 7 * s); g.fillStyle = "#f4f5f9"; g.fillRect(ox + (x + 1) * s, oy + (y + 1) * s, 5 * s, 5 * s); g.fillStyle = "#131826"; g.fillRect(ox + (x + 2) * s, oy + (y + 2) * s, 3 * s, 3 * s); }
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        if ((x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)) continue;
        sd = (sd * 16807) % 2147483647; if (sd % 100 < 46) g.fillRect(ox + x * s, oy + y * s, s + 0.4, s + 0.4);
      }
      finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
      g.fillStyle = "#131826"; g.font = "700 19px " + FONT; g.textAlign = "center"; g.fillText(tr("t_scan"), w / 2, h - 20);
    });
  }
  function screenTex(kind) {
    return canvasTex(256, 520, function (g, w, h) {
      g.fillStyle = "#1a2133"; g.fillRect(0, 0, w, h);
      g.textAlign = "left";
      if (kind === "camera") {
        var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#202a40"); gr.addColorStop(1, "#141a2a"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#a9b4ff"; g.lineWidth = 6; var a = 60, b = 150, L = 34;
        [[a, b, 1, 1], [w - a, b, -1, 1], [a, b + 140, 1, -1], [w - a, b + 140, -1, -1]].forEach(function (k) {
          g.beginPath(); g.moveTo(k[0], k[1] + L * k[3]); g.lineTo(k[0], k[1]); g.lineTo(k[0] + L * k[2], k[1]); g.stroke(); });
        g.fillStyle = "#e9ecf4"; g.font = "600 22px " + FONT; g.textAlign = "center"; g.fillText(tr("t_aim"), w / 2, 360);
        g.fillStyle = "#8e97ae"; g.font = "16px " + FONT; g.fillText(tr("t_table_found"), w / 2, 390);
      } else if (kind === "menu") {
        g.fillStyle = "#a9b4ff"; g.font = "700 15px " + FONT; g.fillText(tr("t_table7"), 22, 46);
        g.fillStyle = "#e9ecf4"; g.font = "700 30px " + FONT; g.fillText(tr("t_menu"), 22, 86);
        var it = [[tr("gin"), "×2"], ["Pasta carbonara", "×1"], ["Tiramisu", "×1"], ["Cappuccino", ""]];
        it.forEach(function (r, i) {
          var y = 112 + i * 70; g.fillStyle = "#222b40"; rrect(g, 18, y, w - 36, 58, 12); g.fill();
          g.fillStyle = "#e9ecf4"; g.font = "600 19px " + FONT; g.fillText(r[0], 34, y + 36);
          if (r[1]) { g.fillStyle = "#a9b4ff"; rrect(g, w - 72, y + 17, 40, 24, 12); g.fill(); g.fillStyle = "#141a33"; g.font = "700 14px " + FONT; g.fillText(r[1], w - 62, y + 34); }
        });
        g.fillStyle = "#a9b4ff"; rrect(g, 18, h - 96, w - 36, 60, 14); g.fill();
        g.fillStyle = "#141a33"; g.font = "700 20px " + FONT; g.textAlign = "center"; g.fillText(tr("t_order_pay"), w / 2, h - 58);
      } else if (kind === "paid") {
        g.fillStyle = "rgba(94,211,160,.16)"; g.beginPath(); g.arc(w / 2, 200, 74, 0, 7); g.fill();
        g.strokeStyle = "#5ed3a0"; g.lineWidth = 12; g.lineCap = "round"; g.beginPath(); g.moveTo(w / 2 - 32, 202); g.lineTo(w / 2 - 6, 228); g.lineTo(w / 2 + 36, 176); g.stroke();
        g.textAlign = "center"; g.fillStyle = "#e9ecf4"; g.font = "700 28px " + FONT; g.fillText(tr("t_paid"), w / 2, 330);
        g.fillStyle = "#8e97ae"; g.font = "17px " + FONT; g.fillText(tr("t_via"), w / 2, 362);
        g.fillStyle = "#222b40"; rrect(g, 30, 410, w - 60, 54, 12); g.fill(); g.fillStyle = "#5ed3a0"; g.font = "600 17px " + FONT; g.fillText(tr("t_preparing"), w / 2, 444);
      }
    });
  }
  function cardTex(name, note) {
    return canvasTex(300, 92, function (g, w, h) {
      g.fillStyle = "#222b40"; rrect(g, 2, 2, w - 4, h - 4, 18); g.fill();
      g.strokeStyle = "rgba(169,180,255,.55)"; g.lineWidth = 2; rrect(g, 2, 2, w - 4, h - 4, 18); g.stroke();
      g.fillStyle = "#e9ecf4"; g.font = "600 26px " + FONT; g.fillText(name, 22, 44);
      g.fillStyle = "#8e97ae"; g.font = "18px " + FONT; g.fillText(note, 22, 72);
      g.fillStyle = "#5ed3a0"; g.beginPath(); g.arc(w - 36, h / 2, 16, 0, 7); g.fill();
      g.strokeStyle = "#131826"; g.lineWidth = 4; g.beginPath(); g.moveTo(w - 44, h / 2); g.lineTo(w - 38, h / 2 + 6); g.lineTo(w - 28, h / 2 - 6); g.stroke();
    });
  }
  function kitchenTex() {
    return canvasTex(512, 300, function (g, w, h) {
      g.fillStyle = "#131826"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#e9ecf4"; g.font = "700 26px " + FONT; g.fillText(tr("t_orders"), 24, 44);
      g.fillStyle = "#a9b4ff"; g.font = "700 15px " + FONT; g.fillText("● LIVE", w - 90, 42);
      [["7", tr("k_row1"), tr("t_paid"), "#5ed3a0", 1], ["3", tr("k_row2"), tr("t_cash"), "#e9b866", 0], ["12", tr("k_row3"), tr("t_paid"), "#5ed3a0", 0]].forEach(function (r, i) {
        var y = 68 + i * 74; g.fillStyle = "#222b40"; rrect(g, 18, y, w - 36, 62, 12); g.fill();
        if (r[4]) { g.strokeStyle = "#a9b4ff"; g.lineWidth = 3; rrect(g, 18, y, w - 36, 62, 12); g.stroke(); }
        g.fillStyle = "#e9ecf4"; g.font = "700 28px " + FONT; g.fillText(r[0], 36, y + 41);
        g.font = "18px " + FONT; g.fillText(r[1], 86, y + 38);
        g.fillStyle = r[3]; g.font = "700 15px " + FONT; g.textAlign = "right"; g.fillText(r[2], w - 34, y + 38); g.textAlign = "left";
      });
    });
  }
  function floorTex(grid) {
    return canvasTex(512, 512, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "rgba(169,180,255,.20)"); gr.addColorStop(0.45, "rgba(60,70,110,.12)"); gr.addColorStop(1, "rgba(19,24,38,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (grid) {
        g.strokeStyle = "rgba(169,180,255,.10)"; g.lineWidth = 1.5;
        for (var i = 0; i <= 16; i++) { var p = i * w / 16; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
        g.globalCompositeOperation = "destination-in"; var m = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w / 2);
        m.addColorStop(0, "#000"); m.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h);
      }
    });
  }
  function glowTex() {
    return canvasTex(64, 64, function (g, w) { var gr = g.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  }
  function shadowTex() {
    return canvasTex(128, 128, function (g, w) {
      var gr = g.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
      gr.addColorStop(0, "rgba(0,0,0,.55)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
  }

  /* ---------------- shared models ---------------- */
  var SHADOW = null, SHADOW_GLOW = null, WOOD = null, BRUSHED = null, LINEN = null;
  function blob(r, opacity) {
    var m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), basic({ map: SHADOW, transparent: true, depthWrite: false, opacity: opacity || 1 }));
    m.rotation.x = -Math.PI / 2; return m;
  }
  function lights(scene) {
    scene.add(new T.HemisphereLight(0xdfe4ff, 0x1a1420, 0.45));
    var key = new T.DirectionalLight(0xffe2bf, 2.6); key.position.set(3, 6, 4); scene.add(key);
    var rim = new T.DirectionalLight(C.accent, 1.8); rim.position.set(-5, 3, -4); scene.add(rim);
  }
  function table() {
    var g = new T.Group();
    var wood = phys(0xffffff, { map: WOOD, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.9 });
    var top = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 0.08, 64), wood);
    top.position.y = 0.76; g.add(top);
    var edge = new T.Mesh(new T.TorusGeometry(1.6, 0.04, 10, 64), phys(0x5a3a26, { roughness: 0.4, clearcoat: 0.5 })); edge.rotation.x = Math.PI / 2; edge.position.y = 0.76; g.add(edge);
    var leg = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 0.72, 12), std(0x1c2029, { metalness: 0.9, roughness: 0.28 })); leg.position.y = 0.36; g.add(leg);
    var base = new T.Mesh(new T.CylinderGeometry(0.55, 0.6, 0.04, 32), std(0x1c2029, { metalness: 0.9, roughness: 0.28 })); base.position.y = 0.02; g.add(base);
    var sh = blob(1.9, 0.9); sh.position.y = 0.005; g.add(sh);
    return g;
  }
  function qrStand(tex) {
    var g = new T.Group();
    var foot = new T.Mesh(new T.BoxGeometry(0.34, 0.03, 0.16), std(0x2a3044, { roughness: 0.4 })); foot.position.y = 0.015; g.add(foot);
    var card = new T.Mesh(new T.BoxGeometry(0.3, 0.4, 0.012), std(0xf4f5f9)); card.position.set(0, 0.23, 0); card.rotation.x = -0.12; g.add(card);
    var face = new T.Mesh(new T.PlaneGeometry(0.28, 0.368), basic({ map: tex, toneMapped: false })); face.position.set(0, 0.23, 0.007); face.rotation.x = -0.12; g.add(face);
    var glow = new T.Mesh(new T.PlaneGeometry(0.46, 0.56), basic({ color: C.accent, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    glow.position.set(0, 0.23, 0.02); glow.rotation.x = -0.12; g.add(glow); g.userData.glow = glow;
    return g;
  }
  function wineGlass(liquid) {
    var g = new T.Group(), pts = [];
    [[0.0, 0], [0.11, 0.005], [0.11, 0.012], [0.012, 0.02], [0.01, 0.17], [0.05, 0.2], [0.085, 0.26], [0.09, 0.33], [0.08, 0.38]].forEach(function (p) { pts.push(new T.Vector2(p[0], p[1])); });
    var glass = new T.Mesh(new T.LatheGeometry(pts, 32), glassMat());
    g.add(glass);
    if (liquid) {
      var lp = []; [[0, 0.205], [0.05, 0.208], [0.078, 0.25], [0.082, 0.275], [0, 0.275]].forEach(function (p) { lp.push(new T.Vector2(p[0], p[1])); });
      g.add(new T.Mesh(new T.LatheGeometry(lp, 32), phys(liquid, { roughness: 0.05, transparent: true, opacity: 0.88, clearcoat: 1, envMapIntensity: 1.5 })));
    }
    return g;
  }
  function tumbler(liquid) {
    var g = new T.Group();
    var shell = new T.Mesh(new T.CylinderGeometry(0.085, 0.075, 0.2, 32, 1, true), glassMat());
    var bottom = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.018, 32), glassMat()); bottom.position.y = 0.009; g.add(bottom);
    shell.position.y = 0.1; g.add(shell);
    var liq = new T.Mesh(new T.CylinderGeometry(0.078, 0.072, 0.15, 20), phys(liquid, { transparent: true, opacity: 0.7, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.4 })); liq.position.y = 0.08; g.add(liq);
    for (var i = 0; i < 3; i++) { var ice = new T.Mesh(new T.BoxGeometry(0.045, 0.045, 0.045), phys(0xffffff, { transparent: true, opacity: 0.5, roughness: 0.08, clearcoat: 1, envMapIntensity: 2 })); ice.position.set(Math.cos(i * 2.1) * 0.03, 0.14 + i * 0.012, Math.sin(i * 2.1) * 0.03); ice.rotation.set(i, i * 2, 0); g.add(ice); }
    var lime = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.008, 14, 1, false, 0, Math.PI), std(0x8bc34a)); lime.position.set(0.06, 0.2, 0); lime.rotation.z = 1.2; g.add(lime);
    return g;
  }
  function plate(kind) {
    var g = new T.Group();
    var p = new T.Mesh(new T.CylinderGeometry(0.3, 0.24, 0.03, 48), porcelain()); p.position.y = 0.015; g.add(p);
    var rim2 = new T.Mesh(new T.TorusGeometry(0.29, 0.008, 6, 48), porcelain()); rim2.rotation.x = Math.PI / 2; rim2.position.y = 0.03; g.add(rim2);
    var nap = new T.Mesh(new T.BoxGeometry(0.16, 0.008, 0.34), std(0xffffff, { map: LINEN, roughness: 0.95 })); nap.position.set(0.42, 0.004, 0); g.add(nap);
    var knife = new T.Mesh(new T.BoxGeometry(0.022, 0.006, 0.3), steel()); knife.position.set(0.45, 0.012, 0); g.add(knife);
    var fork = new T.Group();
    var fh = new T.Mesh(new T.BoxGeometry(0.018, 0.006, 0.2), steel()); fh.position.z = 0.04; fork.add(fh);
    for (var ti = 0; ti < 4; ti++) { var tine = new T.Mesh(new T.BoxGeometry(0.005, 0.005, 0.07), steel()); tine.position.set(-0.012 + ti * 0.008, 0, -0.095); fork.add(tine); }
    fork.position.set(0.39, 0.012, 0); g.add(fork);
    var sh = blob(0.36, 0.55); sh.position.y = 0.001; g.add(sh);
    if (kind === "pasta") {
      var mat = phys(0xe8b04b, { roughness: 0.45, clearcoat: 0.3 });
      for (var i = 0; i < 7; i++) { var t = new T.Mesh(new T.TorusGeometry(0.07 - i * 0.004, 0.012, 6, 18), mat); t.rotation.set(Math.PI / 2 + (i % 3) * 0.3, i * 0.7, 0); t.position.set(Math.cos(i) * 0.03, 0.045 + i * 0.008, Math.sin(i) * 0.03); g.add(t); }
      for (var j = 0; j < 5; j++) { var b = new T.Mesh(new T.SphereGeometry(0.014, 8, 6), phys(0xb8452a, { roughness: 0.35, clearcoat: 0.4 })); b.position.set(Math.cos(j * 1.3) * 0.08, 0.06, Math.sin(j * 1.3) * 0.08); g.add(b); }
    } else {
      var greens = [0x6aa84f, 0x8bc34a, 0x4e8a3a];
      for (var k = 0; k < 11; k++) { var l = new T.Mesh(new T.IcosahedronGeometry(0.045, 0), std(greens[k % 3], { roughness: 0.7, flatShading: true })); l.position.set(Math.cos(k * 1.7) * 0.11 * (k % 2 ? 0.5 : 1), 0.05 + (k % 3) * 0.015, Math.sin(k * 1.7) * 0.11 * (k % 2 ? 0.5 : 1)); l.scale.y = 0.6; g.add(l); }
      for (var q = 0; q < 4; q++) { var tm = new T.Mesh(new T.SphereGeometry(0.025, 10, 8), phys(0xd9452f, { roughness: 0.15, clearcoat: 1 })); tm.position.set(Math.cos(q * 1.6) * 0.07, 0.09, Math.sin(q * 1.6) * 0.07); g.add(tm); }
    }
    return g;
  }
  function candle(scene) {
    var g = new T.Group();
    var holder = new T.Mesh(new T.CylinderGeometry(0.075, 0.08, 0.09, 32, 1, true), glassMat()); holder.position.y = 0.045; g.add(holder);
    var wax = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.06, 24), phys(0xf3ead6, { roughness: 0.55, sheen: 0.5, emissive: 0x4a2a08, emissiveIntensity: 0.6 })); wax.position.y = 0.03; g.add(wax);
    var flame = new T.Mesh(new T.SphereGeometry(0.014, 12, 10), basic({ color: 0xffc56b, toneMapped: false })); flame.scale.set(1, 2.1, 1); flame.position.y = 0.085; g.add(flame);
    var halo = new T.Mesh(new T.PlaneGeometry(0.15, 0.15), basic({ map: SHADOW_GLOW, color: 0xffb04a, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); halo.position.y = 0.085; g.add(halo);
    var light = new T.PointLight(0xffa64d, 1.6, 2.6, 2); light.position.y = 0.12; g.add(light);
    g.userData = { flame: flame, light: light, halo: halo };
    return g;
  }
  function flicker(c, t) {
    var f = 0.85 + Math.sin(t * 9.1) * 0.06 + Math.sin(t * 23.7) * 0.04 + Math.sin(t * 4.3) * 0.05;
    c.userData.light.intensity = 1.6 * f; c.userData.flame.scale.set(1, 2.1 * f, 1); c.userData.halo.material.opacity = 0.32 * f;
  }
  function phone(screens) {
    var g = new T.Group(), W = 0.7, H = 1.42;
    var body = new T.Mesh(new T.ExtrudeGeometry(shapeRR(W, H, 0.12), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 }), std(0x1b1f2a, { metalness: 0.95, roughness: 0.2, envMapIntensity: 1.6 }));
    body.position.z = -0.03; g.add(body);
    var scr = new T.Mesh(planeRR(W - 0.06, H - 0.06, 0.09), basic({ map: screens.camera, toneMapped: false })); scr.position.z = 0.052; g.add(scr);
    var cam = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.02, 16), std(0x05070c, { metalness: 0.8, roughness: 0.2 })); cam.rotation.x = Math.PI / 2; cam.position.set(-0.2, 0.55, -0.06); g.add(cam);
    var scan = new T.Mesh(new T.PlaneGeometry(W - 0.14, 0.012), basic({ color: C.accent, transparent: true, opacity: 0, toneMapped: false, blending: T.AdditiveBlending }));
    scan.position.z = 0.055; g.add(scan);
    var gloss = new T.Mesh(planeRR(W - 0.06, H - 0.06, 0.09), phys(0x000000, { transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.5, depthWrite: false }));
    gloss.position.z = 0.054; g.add(gloss);
    g.userData = { screen: scr, scan: scan, screens: screens };
    return g;
  }
  function setScreen(ph, k) { var m = ph.userData.screen.material; if (m.map !== ph.userData.screens[k]) { m.map = ph.userData.screens[k]; m.needsUpdate = true; } }

  /* ---------------- renderer per view ---------------- */
  var DPR = Math.min(window.devicePixelRatio || 1, small ? 1.35 : 1.75);
  function makeView(holder, fov) {
    var r = new T.WebGLRenderer({ antialias: DPR < 1.6, alpha: true, powerPreference: "high-performance" });
    r.setPixelRatio(DPR); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    holder.appendChild(r.domElement);
    var cam = new T.PerspectiveCamera(fov, 1, 0.1, 80), scene = new T.Scene();
    scene.environment = envMap(r);
    var v = { holder: holder, r: r, cam: cam, scene: scene, w: 0, h: 0, visible: true, dirty: true };
    function size() {
      var w = holder.clientWidth, h = holder.clientHeight;
      // negeer kleine hoogteveranderingen (adresbalk op telefoons) om haperen te voorkomen
      if (w === v.w && Math.abs(h - v.h) < 120 && v.h) return;
      v.w = w; v.h = h; r.setSize(w, h, false); cam.aspect = w / Math.max(h, 1); cam.updateProjectionMatrix(); v.dirty = true;
    }
    size(); v.size = size;
    if (window.ResizeObserver) new ResizeObserver(size).observe(holder); else addEventListener("resize", size);
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { v.visible = es[0].isIntersecting; }, { rootMargin: "100px" }).observe(holder);
    return v;
  }

  function CARDS() { return [[tr("gin"), tr("t_pcs2")], ["Pasta carbonara", tr("t_pcs1")], ["Tiramisu", tr("t_pcs1")]]; }
  function init() {
    SHADOW = shadowTex(); SHADOW_GLOW = glowTex(); WOOD = woodTex(); WOOD.wrapS = WOOD.wrapT = T.RepeatWrapping; BRUSHED = brushedTex(); LINEN = linenTex();
    var QR = qrTex(), SCREENS = { camera: screenTex("camera"), menu: screenTex("menu"), paid: screenTex("paid") };

    /* ===== HERO: de tafel die tot leven komt ===== */
    var hero = null, H = {};
    var heroEl = document.getElementById("hero3d");
    if (heroEl) {
      hero = makeView(heroEl, 31); lights(hero.scene);
      var s = hero.scene;
      var floor = new T.Mesh(new T.PlaneGeometry(9, 9), basic({ map: floorTex(false), transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; s.add(floor);
      s.add(table());
      var stand = qrStand(QR); stand.position.set(0, 0.8, -0.1); s.add(stand); H.stand = stand;
      var gl1 = tumbler(0xf3e7c4); gl1.position.set(-0.75, 0.8, -0.35); s.add(gl1);
      var gl2 = wineGlass(0x7a1f2b); gl2.position.set(0.8, 0.8, -0.5); s.add(gl2);
      var p1 = plate("pasta"); p1.position.set(-0.55, 0.8, 0.55); s.add(p1);
      var p2 = plate("salad"); p2.position.set(0.75, 0.8, 0.45); p2.rotation.y = 1; s.add(p2);
      p1.rotation.y = -0.4;
      var cd = candle(s); cd.position.set(-0.35, 0.8, -0.55); s.add(cd); H.candle = cd;
      var ph = phone(SCREENS); ph.scale.setScalar(0.48); s.add(ph); H.phone = ph;
      var phShadow = blob(0.35, 0.6); s.add(phShadow); H.phShadow = phShadow;
      H.cards = CARDS().map(function (c, i) {
        var m = new T.Mesh(new T.PlaneGeometry(0.5, 0.153), basic({ map: cardTex(c[0], c[1]), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        s.add(m); return m;
      });
      var sparkG = new T.BufferGeometry(), N = 40, sp = new Float32Array(N * 3);
      for (var i = 0; i < N; i++) { sp[i * 3] = (Math.random() - 0.5) * 4; sp[i * 3 + 1] = 0.9 + Math.random() * 1.8; sp[i * 3 + 2] = (Math.random() - 0.5) * 3; }
      sparkG.setAttribute("position", new T.BufferAttribute(sp, 3));
      H.sparks = new T.Points(sparkG, new T.PointsMaterial({ color: C.accent, size: 0.025, transparent: true, opacity: 0.6, depthWrite: false }));
      s.add(H.sparks);
      H.camBase = new T.Vector3(3.25, 2.55, 4.35); H.look = new T.Vector3(0, 0.98, 0.1);
    }
    var REST = new T.Vector3(0.75, 1.32, 1.05), SCAN = new T.Vector3(0.02, 1.08, 0.36), tmp = new T.Vector3();
    var heroCycle = 10;
    function heroUpdate(t) {
      var c = t % heroCycle, ph = H.phone;
      // 0-1.6 naar QR, 1.6-3.2 scannen, 3.2-7.6 menu + kaartjes, 7.6-10 terug
      var go = ease(seg(c, 0.2, 1.6)), back = ease(seg(c, 7.6, 9.4)), k = go * (1 - back);
      tmp.copy(REST).lerp(SCAN, k);
      tmp.y += Math.sin(t * 1.6) * 0.012 * (1 - k * 0.6);
      ph.position.copy(tmp);
      ph.rotation.set(-0.18 * (1 - k) - 0.06, 0.55 * (1 - k) + 0.12 * k, 0.08 * (1 - k));
      H.phShadow.position.set(ph.position.x, 0.805, ph.position.z + 0.05); H.phShadow.material.opacity = 0.25 + 0.35 * k;
      var scanning = c > 1.6 && c < 3.2;
      setScreen(ph, c < 3.2 || c > 9.4 ? "camera" : "menu");
      var sc = ph.userData.scan; sc.material.opacity = scanning ? 0.9 : 0;
      if (scanning) sc.position.y = 0.45 - ((c - 1.6) * 0.9 % 0.9);
      H.stand.userData.glow.material.opacity = scanning ? 0.18 + 0.12 * Math.sin(c * 12) : Math.max(0, 0.35 * (1 - seg(c, 3.2, 3.8)));
      H.cards.forEach(function (m, i) {
        var a = 3.6 + i * 0.75, u = ease(seg(c, a, a + 1.1)), out = seg(c, 7.3, 7.9);
        m.material.opacity = u * (1 - out);
        m.position.set(ph.position.x + 0.32 + i * 0.03, ph.position.y + 0.08 + u * (0.22 + i * 0.2), ph.position.z + 0.18 + u * 0.12);
        m.lookAt(hero.cam.position); m.visible = m.material.opacity > 0.01;
      });
      flicker(H.candle, t); H.candle.userData.halo.lookAt(hero.cam.position);
      var pos = H.sparks.geometry.attributes.position;
      for (var i = 0; i < pos.count; i++) { var y = pos.getY(i) + 0.0025; pos.setY(i, y > 2.8 ? 0.9 : y); }
      pos.needsUpdate = true;
      var sway = Math.sin(t * 0.25) * 0.22;
      hero.cam.position.set(H.camBase.x * Math.cos(sway) - H.camBase.z * Math.sin(sway) * 0.4 + pointer.x * 0.25, H.camBase.y + pointer.y * 0.12, H.camBase.z + H.camBase.x * Math.sin(sway) * 0.4);
      if (hero.cam.aspect < 1) hero.cam.position.multiplyScalar(1.28);
      hero.cam.lookAt(H.look);
      var hw = innerWidth > 900;
      if (hw !== H.wide || hero.w !== H.vw) { H.wide = hw; H.vw = hero.w; if (hw) hero.cam.setViewOffset(hero.w, hero.h, 0, hero.h * 0.13, hero.w, hero.h); else hero.cam.clearViewOffset(); }
    }

    /* ===== JOURNEY: de reis van een bestelling ===== */
    var jv = null, J = {};
    var jEl = document.getElementById("journey3d"), jSec = document.getElementById("hoe");
    if (jEl && jSec) {
      jv = makeView(jEl, 38); lights(jv.scene);
      var js = jv.scene, X = [0, 5, 10, 15];
      var jf = new T.Mesh(new T.PlaneGeometry(34, 14), basic({ map: floorTex(true), transparent: true, depthWrite: false })); jf.rotation.x = -Math.PI / 2; jf.position.x = 7.5; js.add(jf);
      // 1 scan: tafel met QR en telefoon
      var t1 = table(); t1.position.x = X[0]; js.add(t1);
      var st1 = qrStand(QR); st1.position.set(X[0], 0.8, -0.1); st1.userData.glow.material.opacity = 0.25; js.add(st1); J.glow = st1.userData.glow;
      var jp1 = phone(SCREENS); jp1.scale.setScalar(0.42); jp1.position.set(X[0] + 0.02, 1.08, 0.36); js.add(jp1); J.scanPhone = jp1;
      var jg = tumbler(0xf3e7c4); jg.position.set(X[0] - 0.7, 0.8, -0.3); js.add(jg);
      var jpl = plate("salad"); jpl.position.set(X[0] + 0.7, 0.8, 0.4); js.add(jpl);
      var jc = candle(js); jc.position.set(X[0] - 0.3, 0.8, -0.6); js.add(jc); J.candle = jc;
      // 2 bestel: grote telefoon met menu
      var jp2 = phone(SCREENS); jp2.scale.setScalar(1); jp2.position.set(X[1], 1.35, 0); setScreen(jp2, "menu"); js.add(jp2); J.menuPhone = jp2;
      var sh2 = blob(0.9, 0.7); sh2.position.set(X[1], 0.01, 0.1); js.add(sh2);
      J.cards = CARDS().map(function (c, i) {
        var m = new T.Mesh(new T.PlaneGeometry(0.9, 0.276), basic({ map: cardTex(c[0], c[1]), transparent: true, depthWrite: false, toneMapped: false }));
        m.position.set(X[1] + 0.85, 1.75 - i * 0.38, 0.35); m.rotation.y = -0.25; js.add(m); return m;
      });
      // 3 betaal: telefoon "Betaald" met ring en munten
      var jp3 = phone(SCREENS); jp3.position.set(X[2], 1.35, 0); setScreen(jp3, "paid"); js.add(jp3); J.payPhone = jp3;
      var sh3 = blob(0.9, 0.7); sh3.position.set(X[2], 0.01, 0.1); js.add(sh3);
      var ring = new T.Mesh(new T.TorusGeometry(1.05, 0.018, 8, 80), basic({ color: C.ok, transparent: true, opacity: 0.8, toneMapped: false })); ring.position.set(X[2], 1.35, 0); js.add(ring); J.ring = ring;
      var ring2 = new T.Mesh(new T.TorusGeometry(1.25, 0.008, 6, 80), basic({ color: C.accent, transparent: true, opacity: 0.5, toneMapped: false })); ring2.position.set(X[2], 1.35, 0); js.add(ring2); J.ring2 = ring2;
      J.coins = [];
      for (var ci = 0; ci < 5; ci++) { var coin = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 0.025, 28), std(0xf0c25a, { metalness: 1, roughness: 0.18, envMapIntensity: 1.6 })); coin.rotation.x = Math.PI / 2; js.add(coin); J.coins.push(coin); }
      // 4 team: toonbank met scherm
      var counter = new T.Mesh(new T.BoxGeometry(3.4, 0.95, 0.9), std(0xb4bac6, { map: BRUSHED, metalness: 0.7, roughness: 0.4, envMapIntensity: 1.2 })); counter.position.set(X[3], 0.475, 0); js.add(counter);
      var ctop = new T.Mesh(new T.BoxGeometry(3.5, 0.05, 1.0), std(0xd7dce6, { map: BRUSHED, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.4 })); ctop.position.set(X[3], 0.97, 0); js.add(ctop);
      var sh4 = blob(2.3, 0.8); sh4.position.set(X[3], 0.01, 0); js.add(sh4);
      var post = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.9, 10), std(0x22262f, { metalness: 0.7, roughness: 0.3 })); post.position.set(X[3] + 0.6, 1.4, -0.3); js.add(post);
      var bezel = new T.Mesh(new T.BoxGeometry(1.7, 1.0, 0.05), std(0x0b0e17, { metalness: 0.5, roughness: 0.3 })); bezel.position.set(X[3] + 0.6, 2.25, -0.3); bezel.rotation.x = -0.08; js.add(bezel);
      var kscr = new T.Mesh(new T.PlaneGeometry(1.62, 0.92), basic({ map: kitchenTex(), toneMapped: false })); J.kscr = kscr; kscr.position.set(X[3] + 0.6, 2.25, -0.27); kscr.rotation.x = -0.08; js.add(kscr);
      var hl = new T.Mesh(new T.PlaneGeometry(1.6, 0.24), basic({ color: C.accent, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
      hl.position.set(X[3] + 0.6, 2.25 + 0.92 * (0.5 - 99 / 300), -0.26); hl.rotation.x = -0.08; js.add(hl); J.hl = hl;
      var bell = new T.Mesh(new T.SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0xe8d090, { metalness: 1, roughness: 0.15, envMapIntensity: 1.5 })); bell.position.set(X[3] - 1.1, 1.0, 0.15); js.add(bell); J.bell = bell;
      var kp = plate("pasta"); kp.position.set(X[3] - 0.5, 0.995, 0.15); js.add(kp);
      var kp2 = plate("salad"); kp2.position.set(X[3] - 0.05, 0.995, 0.25); js.add(kp2);
      var kg = wineGlass(0x7a1f2b); kg.position.set(X[3] - 0.75, 0.995, -0.2); js.add(kg);
      // lichtspoor tussen de stations
      var path = new T.CatmullRomCurve3([new T.Vector3(X[0], 0.02, 1.4), new T.Vector3(2.5, 0.02, 1.9), new T.Vector3(X[1], 0.02, 1.2), new T.Vector3(7.5, 0.02, 1.9), new T.Vector3(X[2], 0.02, 1.2), new T.Vector3(12.5, 0.02, 1.9), new T.Vector3(X[3] - 1, 0.02, 1.0)]);
      js.add(new T.Mesh(new T.TubeGeometry(path, 160, 0.012, 5, false), basic({ color: C.accent, transparent: true, opacity: 0.45, toneMapped: false })));
      J.path = path; J.dots = [];
      var dg = new T.SphereGeometry(0.035, 10, 8), dm = basic({ color: 0xdfe4ff, toneMapped: false });
      for (var di = 0; di < 14; di++) { var d = new T.Mesh(dg, dm); js.add(d); J.dots.push(d); }
      // camera langs de stations
      var off = [[-1.5, 1.9, 3.4], [1.6, 1.7, 3.6], [-1.4, 1.8, 3.8], [-1.2, 2.3, 4.6]];
      J.camPts = X.map(function (x, i) { return new T.Vector3(x + off[i][0], off[i][1], off[i][2]); });
      J.lookPts = X.map(function (x, i) { return new T.Vector3(x + (i === 3 ? 0 : 0), i === 0 ? 0.95 : i === 3 ? 1.5 : 1.3, 0); });
      J.camCurve = new T.CatmullRomCurve3(J.camPts, false, "centripetal");
      J.lookCurve = new T.CatmullRomCurve3(J.lookPts, false, "centripetal");
      J.cur = 0; J.target = 0; J.step = 0;
      J.steps = Array.prototype.slice.call(document.querySelectorAll("#jSteps .j-step"));
      J.rail = Array.prototype.slice.call(document.querySelectorAll(".j-rail i"));
      J.sec = jSec;
    }
    var secTop = 0, secLen = 1;
    function measure() {
      if (!J.sec) return;
      var r = J.sec.getBoundingClientRect(); secTop = r.top + window.scrollY; secLen = Math.max(1, J.sec.offsetHeight - window.innerHeight);
    }
    function onScroll() { if (J.sec) J.target = clamp((window.scrollY - secTop) / secLen, 0, 1); }
    measure(); onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    var lastW = innerWidth;
    addEventListener("resize", function () { if (innerWidth !== lastW || !coarse) { lastW = innerWidth; measure(); onScroll(); } });
    addEventListener("load", function () { measure(); onScroll(); });

    var lookTmp = new T.Vector3(), camTmp = new T.Vector3();
    function journeyUpdate(t, dt) {
      J.cur += (J.target - J.cur) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
      if (Math.abs(J.target - J.cur) < 0.0002) J.cur = J.target;
      // houd elk station even stil in beeld: zachte "plateaus" rond 0, 1/3, 2/3, 1
      var q = J.cur * 3, base = Math.floor(Math.min(q, 2.9999)), f = q - base, sm = f < 0.2 ? 0 : f > 0.8 ? 1 : ease((f - 0.2) / 0.6);
      var u = (base + sm) / 3;
      J.camCurve.getPoint(u, camTmp); J.lookCurve.getPoint(u, lookTmp);
      if (jv.cam.aspect < 0.9) { camTmp.sub(lookTmp).multiplyScalar(1.55).add(lookTmp); camTmp.y += 0.4; }
      jv.cam.position.copy(camTmp); jv.cam.lookAt(lookTmp);
      var wide = jv.cam.aspect > 1.25;
      if (wide !== J.wide || jv.w !== J.vw) { J.wide = wide; J.vw = jv.w; if (wide) jv.cam.setViewOffset(jv.w, jv.h, -jv.w * 0.17, -jv.h * 0.04, jv.w, jv.h); else jv.cam.clearViewOffset(); }
      var step = clamp(Math.round(J.cur * 3), 0, 3);
      if (step !== J.step) {
        J.steps[J.step] && J.steps[J.step].classList.remove("active"); J.rail[J.step] && J.rail[J.step].classList.remove("on");
        J.step = step; J.steps[step] && J.steps[step].classList.add("active"); J.rail[step] && J.rail[step].classList.add("on");
      }
      // doorlopende details
      var sc = J.scanPhone.userData.scan; sc.material.opacity = 0.85; sc.position.y = 0.45 - (t * 0.6 % 0.9);
      J.glow.material.opacity = 0.18 + 0.1 * Math.sin(t * 4);
      J.menuPhone.position.y = 1.35 + Math.sin(t * 1.2) * 0.04; J.menuPhone.rotation.y = Math.sin(t * 0.5) * 0.12;
      J.cards.forEach(function (m, i) { m.position.y = 1.75 - i * 0.38 + Math.sin(t * 1.4 + i) * 0.03; });
      J.payPhone.rotation.y = Math.sin(t * 0.6) * 0.15;
      J.ring.rotation.set(Math.PI / 2 + Math.sin(t * 0.7) * 0.25, t * 0.4, 0); J.ring2.rotation.set(Math.PI / 2 - 0.3, -t * 0.25, Math.sin(t * 0.5) * 0.2);
      J.coins.forEach(function (c, i) { var a = t * 0.8 + i * 1.256; c.position.set(10 + Math.cos(a) * 1.25, 1.35 + Math.sin(a * 2) * 0.15, Math.sin(a) * 1.25); c.rotation.z = t * 2 + i; });
      J.hl.material.opacity = 0.1 + 0.08 * Math.sin(t * 3);
      flicker(J.candle, t); J.candle.userData.halo.lookAt(jv.cam.position);
      J.bell.position.y = 1.0 + Math.max(0, Math.sin(t * 3)) * 0.015;
      for (var i = 0; i < J.dots.length; i++) { J.path.getPointAt((t * 0.06 + i / J.dots.length) % 1, J.dots[i].position); J.dots[i].position.y = 0.04; }
    }

    /* ===== pointer-parallax (alleen muis) ===== */
    var pointer = { x: 0, y: 0 }, ptr = { x: 0, y: 0 };
    if (!coarse && !reduced && heroEl) heroEl.addEventListener("pointermove", function (e) { var b = heroEl.getBoundingClientRect(); ptr.x = (e.clientX - b.left) / b.width - 0.5; ptr.y = (e.clientY - b.top) / b.height - 0.5; });

    /* ===== één lus voor alles ===== */
    var clock = 0, last = performance.now(), liveAcc = 0, heroStill = false, jStill = false;
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (document.hidden) return;
      clock += dt;
      pointer.x += (ptr.x - pointer.x) * Math.min(1, dt * 3); pointer.y += (ptr.y - pointer.y) * Math.min(1, dt * 3);
      if (hero && hero.visible) {
        if (!reduced) { heroUpdate(clock); hero.r.render(hero.scene, hero.cam); }
        else if (!heroStill || hero.dirty) { heroUpdate(5.6); hero.r.render(hero.scene, hero.cam); heroStill = true; hero.dirty = false; }
      }
      if (jv && jv.visible) {
        if (!reduced) { journeyUpdate(clock, dt); jv.r.render(jv.scene, jv.cam); }
        else { var before = J.cur; journeyUpdate(2, dt); if (!jStill || before !== J.cur || jv.dirty) { jv.r.render(jv.scene, jv.cam); jStill = true; jv.dirty = false; } }
      }
      if (rowsEl && !reduced && liveVisible) { liveAcc += dt; if (liveAcc > 3.4) { liveAcc = 0; addOrder(); } }
    }
    if (rowsEl && window.IntersectionObserver) new IntersectionObserver(function (es) { liveVisible = es[0].isIntersecting; }, {}).observe(rowsEl);
    document.addEventListener("visibilitychange", function () { last = performance.now(); });
    // eerste beeld meteen tekenen, daarna de lus
    if (hero) { heroUpdate(reduced ? 5.6 : 0.01); hero.r.render(hero.scene, hero.cam); }
    if (jv) { journeyUpdate(0, 1); jv.r.render(jv.scene, jv.cam); }
    (hero || jv).r.setAnimationLoop(frame);
    I.onChange(function () {
      var swap = {}, nq = qrTex();
      ["camera", "menu", "paid"].forEach(function (k) { swap[SCREENS[k].uuid] = SCREENS[k] = screenTex(k); });
      swap[QR.uuid] = nq; QR = nq;
      var cards = CARDS();
      [H.cards, J.cards].forEach(function (list) { (list || []).forEach(function (m, i) { swap[m.material.map.uuid] = cardTex(cards[i][0], cards[i][1]); }); });
      if (J.kscr) swap[J.kscr.material.map.uuid] = kitchenTex();
      [hero, jv].forEach(function (v) {
        if (!v) return;
        v.scene.traverse(function (o) {
          var m = o.material; if (!m || !m.map || !swap[m.map.uuid]) return;
          var old = m.map; m.map = swap[old.uuid]; m.needsUpdate = true; old.dispose && old.dispose();
        });
        v.dirty = true; heroStill = false; jStill = false;
      });
    });
    window.__payable3d = { hero: hero, journey: jv, heroUpdate: heroUpdate, journeyUpdate: journeyUpdate, J: J, stop: function () { (hero || jv).r.setAnimationLoop(null); } };
  }

  var started = false;
  function go() { if (started) return; started = true; try { init(); } catch (e) { console.error(e); document.documentElement.classList.add("no3d"); } }
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(go); setTimeout(go, 1500); } else go();
})();
