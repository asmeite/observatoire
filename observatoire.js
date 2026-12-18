/*! observatoire.js 1.0.0 - graphiques partages pour les modeles Handlebars de Superset.
 *  Chaque graphique appelle : OBS.<type>("g", d, { options }) ou d = lignes du jeu de donnees.
 *  Aucune dependance, sauf OBS.carte qui demande Leaflet (charge par le modele). */
(function (w) {
  "use strict";

  var COUL = ["#000091", "#e1000f", "#169b62", "#fc5d00", "#6a6af4", "#c9a000", "#009081", "#a558a0"];

  var CSS = [
    "html,body{margin:0;height:100%;background:transparent;color:#161616;font:14px/1.4 Marianne,Arial,sans-serif}",
    ".obs{position:absolute;top:0;right:0;bottom:0;left:0;box-sizing:border-box;padding:6px 10px;display:flex;flex-direction:column;min-height:0}",
    ".obs *{box-sizing:border-box}",
    ".obs-titre{font-weight:700;font-size:15px;margin:0 0 6px}",
    /* KPI */
    ".obs-kpi{justify-content:center;align-items:center;text-align:center}",
    ".obs-kpi b{display:block;color:#000091;font-size:clamp(1.8rem,9vw,3.4rem);line-height:1.1;font-weight:800}",
    ".obs-kpi span{display:block;color:#3a3a3a;margin-top:4px}",
    ".obs-kpi small{color:#666}",
    /* barres */
    ".obs-liste{overflow:auto;flex:1;min-height:0}",
    ".obs-ligne{display:grid;grid-template-columns:minmax(70px,30%) 1fr auto;gap:8px;align-items:center;margin:5px 0}",
    ".obs-ligne i{display:block;height:16px;background:#000091;min-width:2px}",
    ".obs-ligne em{font-style:normal;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".obs-ligne u{text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    /* graphiques SVG */
    ".obs-legende{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;margin-bottom:4px}",
    ".obs-legende s{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;text-decoration:none}",
    ".obs-zone{position:relative;flex:1;min-height:0}",
    ".obs-zone svg{display:block;font:11px Arial,sans-serif}",
    ".obs-tip{position:absolute;pointer-events:none;background:#fff;border:1px solid #000091;padding:4px 8px;font-size:12px;line-height:1.35;display:none;white-space:nowrap;z-index:3}",
    /* tableau */
    ".obs-tab{overflow:auto;flex:1;min-height:0}",
    ".obs-tab table{border-collapse:collapse;width:100%;font-size:13px}",
    ".obs-tab th{background:#000091;color:#fff;text-align:right;padding:6px 8px;position:sticky;top:0;white-space:nowrap}",
    ".obs-tab td{padding:6px 8px;text-align:right;border-bottom:1px solid #ddd;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".obs-tab th:first-child,.obs-tab td:first-child{text-align:left;position:sticky;left:0;background:#fff}",
    ".obs-tab th:first-child{background:#000091}",
    /* empile */
    ".obs-pile{display:grid;grid-template-columns:minmax(70px,26%) 1fr;gap:8px;align-items:center;margin:6px 0}",
    ".obs-pile div{display:flex;height:20px}",
    ".obs-pile div i{display:block;height:100%}",
    /* anneau */
    ".obs-anneau{flex-direction:row;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;overflow:auto}",
    ".obs-anneau ul{list-style:none;margin:0;padding:0;font-size:13px}",
    ".obs-anneau li{margin:3px 0}",
    ".obs-anneau li s{display:inline-block;width:10px;height:10px;margin-right:6px;text-decoration:none}",
    /* carte */
    ".obs-carte{padding:0}",
    ".obs-carte .lbl{background:#fff;border:1px solid #000091;border-radius:0;padding:2px 6px;font:12px/1.3 Arial,sans-serif;color:#161616;box-shadow:none}",
    ".obs-carte .lbl:before{display:none}",
    "@media (max-width:500px){.obs-carte .leaflet-top.leaflet-left{top:auto;bottom:20px;display:flex}.obs-carte .leaflet-control{margin:0 0 0 6px}.obs-carte .leaflet-touch .leaflet-bar a{width:24px;height:24px;line-height:24px;font-size:13px!important}}"
  ].join("\n");

  function css() {
    if (document.getElementById("obs-css")) { return; }
    var s = document.createElement("style");
    s.id = "obs-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- utilitaires ---------- */
  function fr(v, dec) {
    return Number(v).toLocaleString("fr-FR", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function an(ms) { return new Date(Number(ms)).getUTCFullYear(); }
  function esc(t) {
    return String(t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function prep(id, classe, o) {
    css();
    var root = document.getElementById(id);
    root.className = "obs " + (classe || "");
    root.innerHTML = o && o.titre ? '<p class="obs-titre">' + esc(o.titre) + "</p>" : "";
    return root;
  }
  function sans(d, o) {
    var ex = (o && o.exclure) || [];
    return d.filter(function (r) { return ex.indexOf(r.territoire) < 0; });
  }
  function dernier(d, champ) {
    champ = champ || "annee";
    if (!d.length) { return d; }
    var m = Math.max.apply(null, d.map(function (r) { return Number(r[champ]); }));
    return d.filter(function (r) { return Number(r[champ]) === m; });
  }
  function surTaille(noeud, f) {
    var raf;
    f();
    if (w.ResizeObserver) {
      new ResizeObserver(function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(f); }).observe(noeud);
    }
  }
  function joli(x) {
    var p = Math.pow(10, Math.floor(Math.log(x) / Math.LN10));
    var f = x / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }
  function couleurs(noms) {
    var c = {};
    noms.forEach(function (n, i) { c[n] = COUL[i % COUL.length]; });
    return c;
  }
  function legende(noms, coul) {
    return '<div class="obs-legende">' + noms.map(function (n) {
      return '<span><s style="background:' + coul[n] + '"></s>' + esc(n) + "</span>";
    }).join("") + "</div>";
  }

  /* ---------- KPI ---------- */
  function kpi(id, d, o) {
    var root = prep(id, "obs-kpi", {});
    var l = dernier(sans(d, o));
    var vals = l.map(function (r) { return Number(r[o.champ]); }).filter(function (v) { return !isNaN(v); });
    var tot = vals.reduce(function (a, b) { return a + b; }, 0);
    var v = o.agregat === "moyenne" ? tot / (vals.length || 1) : tot;
    root.innerHTML = "<b>" + fr(v, o.dec) + (o.unite || "") + "</b><span>" + esc(o.titre || "") + "</span>" +
      (l.length ? "<small>en " + an(l[0].annee) + "</small>" : "");
  }

  /* ---------- barres horizontales ---------- */
  function barres(id, d, o) {
    var root = prep(id, "", o);
    var l = dernier(sans(d, o)).sort(function (a, b) { return Number(b[o.valeur]) - Number(a[o.valeur]); });
    var max = Math.max.apply(null, l.map(function (r) { return Number(r[o.valeur]); })) || 1;
    var liste = document.createElement("div");
    liste.className = "obs-liste";
    liste.innerHTML = l.map(function (r) {
      var v = Number(r[o.valeur]);
      return '<div class="obs-ligne"><u title="' + esc(r.territoire) + '">' + esc(r.territoire) + '</u><div><i style="width:' +
        Math.max(v / max * 100, 0.5) + '%"></i></div><em>' + fr(v, o.dec) + (o.unite || "") + "</em></div>";
    }).join("");
    root.appendChild(liste);
  }

  /* ---------- courbes ---------- */
  function courbes(id, d, o) {
    var root = prep(id, "", o);
    d = sans(d, o);
    var cx = o.x || "annee", cs = o.serie || "territoire";
    var xs = {}, ser = {};
    d.forEach(function (r) {
      xs[r[cx]] = 1;
      (ser[r[cs]] = ser[r[cs]] || {})[r[cx]] = Number(r[o.valeur]);
    });
    var X = Object.keys(xs).map(Number).sort(function (a, b) { return a - b; });
    var noms = Object.keys(ser);
    var coul = couleurs(noms);
    var vmax = 0;
    d.forEach(function (r) { vmax = Math.max(vmax, Number(r[o.valeur]) || 0); });
    var pas = joli((vmax || 1) / 4), ymax = Math.ceil(vmax / pas) * pas || pas;
    root.insertAdjacentHTML("beforeend", legende(noms, coul));
    var zone = document.createElement("div");
    zone.className = "obs-zone";
    root.appendChild(zone);
    var tip = document.createElement("div");
    tip.className = "obs-tip";

    function dessiner() {
      var W = zone.clientWidth, H = zone.clientHeight;
      if (W < 40 || H < 40) { return; }
      var g = { l: 38, r: 22, t: 8, b: 22 };
      var pw = W - g.l - g.r, ph = H - g.t - g.b;
      function px(x) { return g.l + (X.length < 2 ? pw / 2 : (X.indexOf(x) / (X.length - 1)) * pw); }
      function py(v) { return g.t + ph - (v / ymax) * ph; }
      var s = '<svg width="' + W + '" height="' + H + '">';
      for (var v = 0; v <= ymax + 1e-9; v += pas) {
        s += '<line x1="' + g.l + '" x2="' + (W - g.r) + '" y1="' + py(v) + '" y2="' + py(v) + '" stroke="#ddd"/>' +
          '<text x="' + (g.l - 5) + '" y="' + (py(v) + 4) + '" text-anchor="end" fill="#666">' + fr(v, pas < 1 ? 1 : 0) + "</text>";
      }
      var salto = Math.ceil(X.length / Math.max(2, Math.floor(pw / 46)));
      X.forEach(function (x, i) {
        if (i % salto === 0) {
          s += '<text x="' + px(x) + '" y="' + (H - 6) + '" text-anchor="middle" fill="#666">' + an(x) + "</text>";
        }
      });
      noms.forEach(function (n) {
        var pts = X.filter(function (x) { return ser[n][x] !== undefined && !isNaN(ser[n][x]); })
          .map(function (x) { return px(x) + "," + py(ser[n][x]); });
        s += '<polyline fill="none" stroke="' + coul[n] + '" stroke-width="2" points="' + pts.join(" ") + '"/>';
      });
      s += '<line id="obs-cur" y1="' + g.t + '" y2="' + (g.t + ph) + '" stroke="#999" style="display:none"/></svg>';
      zone.innerHTML = s;
      zone.appendChild(tip);
      function survol(e) {
        var t = e.touches ? e.touches[0] : e;
        var rect = zone.getBoundingClientRect();
        var x = t.clientX - rect.left;
        var i = Math.round((x - g.l) / (pw || 1) * (X.length - 1));
        i = Math.max(0, Math.min(X.length - 1, i));
        var xv = X[i];
        var lignes = noms.filter(function (n) { return ser[n][xv] !== undefined; })
          .sort(function (a, b) { return ser[b][xv] - ser[a][xv]; });
        tip.innerHTML = "<b>" + an(xv) + "</b><br>" + lignes.map(function (n) {
          return '<span style="color:' + coul[n] + '">&#9679;</span> ' + esc(n) + " : " + fr(ser[n][xv], o.dec) + (o.unite || "");
        }).join("<br>");
        tip.style.display = "block";
        var gauche = px(xv) + 12;
        if (gauche + tip.offsetWidth > W) { gauche = px(xv) - tip.offsetWidth - 12; }
        tip.style.left = Math.max(0, gauche) + "px";
        tip.style.top = "4px";
        var cur = zone.querySelector("#obs-cur");
        cur.setAttribute("x1", px(xv)); cur.setAttribute("x2", px(xv)); cur.style.display = "";
      }
      function fin() {
        tip.style.display = "none";
        var cur = zone.querySelector("#obs-cur");
        if (cur) { cur.style.display = "none"; }
      }
      zone.onmousemove = survol; zone.ontouchstart = survol; zone.ontouchmove = survol;
      zone.onmouseleave = fin; zone.ontouchend = fin;
    }
    surTaille(zone, dessiner);
  }

  /* ---------- tableau ---------- */
  function tableau(id, d, o) {
    var root = prep(id, "", o);
    var l = dernier(sans(d, o));
    if (o.tri) { l.sort(function (a, b) { return Number(b[o.tri]) - Number(a[o.tri]); }); }
    var h = "<table><thead><tr>" + o.colonnes.map(function (c) { return "<th>" + esc(c.t) + "</th>"; }).join("") +
      "</tr></thead><tbody>";
    l.forEach(function (r) {
      h += "<tr>" + o.colonnes.map(function (c) {
        var v = r[c.c];
        return "<td>" + (c.dec === undefined ? esc(v) : fr(v, c.dec) + (c.u || "")) + "</td>";
      }).join("") + "</tr>";
    });
    var div = document.createElement("div");
    div.className = "obs-tab";
    div.innerHTML = h + "</tbody></table>";
    root.appendChild(div);
  }

  /* ---------- barres empilees a 100 % ---------- */
  function empile(id, d, o) {
    var root = prep(id, "", o);
    var cs = o.serie;
    var l = dernier(sans(d, o));
    var noms = [];
    l.forEach(function (r) { if (noms.indexOf(r[cs]) < 0) { noms.push(r[cs]); } });
    noms.sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });
    var coul = couleurs(noms);
    root.insertAdjacentHTML("beforeend", legende(noms, coul));
    var terr = [];
    l.forEach(function (r) { if (terr.indexOf(r.territoire) < 0) { terr.push(r.territoire); } });
    var liste = document.createElement("div");
    liste.className = "obs-liste";
    liste.innerHTML = terr.map(function (t) {
      var rows = l.filter(function (r) { return r.territoire === t; });
      var tot = rows.reduce(function (a, r) { return a + Number(r[o.valeur]); }, 0) || 1;
      return '<div class="obs-pile"><u style="text-decoration:none">' + esc(t) + "</u><div>" + noms.map(function (n) {
        var r = rows.filter(function (x) { return x[cs] === n; })[0];
        var v = r ? Number(r[o.valeur]) : 0;
        return '<i style="width:' + (v / tot * 100) + "%;background:" + coul[n] + '" title="' + esc(t + " - " + n + " : " +
          fr(v / tot * 100, 1) + " % (" + fr(v) + ")") + '"></i>';
      }).join("") + "</div></div>";
    }).join("");
    root.appendChild(liste);
  }

  /* ---------- anneau ---------- */
  function anneau(id, d, o) {
    var root = prep(id, "obs-anneau", {});
    var l = dernier(sans(d, o));
    var somme = {}, tot = 0;
    l.forEach(function (r) {
      somme[r[o.serie]] = (somme[r[o.serie]] || 0) + Number(r[o.valeur]);
      tot += Number(r[o.valeur]);
    });
    var noms = Object.keys(somme).sort(function (a, b) { return somme[b] - somme[a]; });
    var coul = couleurs(noms);
    var R = 70, C = 2 * Math.PI * R, off = 0, s = '<svg width="180" height="180" viewBox="0 0 180 180">';
    noms.forEach(function (n) {
      var part = somme[n] / (tot || 1) * C;
      s += '<circle cx="90" cy="90" r="' + R + '" fill="none" stroke="' + coul[n] + '" stroke-width="28" stroke-dasharray="' +
        part + " " + (C - part) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 90 90)"><title>' + esc(n) + "</title></circle>";
      off += part;
    });
    s += '<text x="90" y="88" text-anchor="middle" font-size="18" font-weight="700" fill="#000091">' + fr(tot) + "</text>" +
      '<text x="90" y="106" text-anchor="middle" font-size="11" fill="#666">' + (l.length ? an(l[0].annee) : "") + "</text></svg>";
    root.insertAdjacentHTML("beforeend", (o.titre ? '<p class="obs-titre" style="width:100%">' + esc(o.titre) + "</p>" : "") + s +
      "<ul>" + noms.map(function (n) {
        return '<li><s style="background:' + coul[n] + '"></s>' + esc(n) + " : <b>" + fr(somme[n] / (tot || 1) * 100, 1) + " %</b></li>";
      }).join("") + "</ul>");
  }

  /* ---------- carte Leaflet : cercles proportionnels, un seul planisphere ---------- */
  function carte(id, d, o) {
    css();
    var L = w.L;
    var root = document.getElementById(id);
    root.className = "obs obs-carte";
    var MODE = o.mode || "absolu", UNITE = o.unite || "", DEC = o.dec || 0, FACTEUR = o.facteur || 1,
      PUISS = o.puissance || 0.4, TMAX = o.tailleMax || 200;
    var cv = o.valeur || "valeur", cc = o.couleur || "couleur", cd = o.direction || "direction";
    var m = L.map(id, { zoomSnap: 0, minZoom: -2, maxZoom: 6, worldCopyJump: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { noWrap: true, minZoom: -2, minNativeZoom: 0 }).addTo(m);
    var SENS = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
    var pos = d.map(function (r) { return Number(r[cv]); }).filter(function (v) { return v > 0; });
    var vmin = pos.length ? Math.min.apply(null, pos) : 1;
    function diametre(v) {
      var ratio = v / vmin;
      var t = MODE === "absolu" ? Math.min(Math.pow(ratio, PUISS) * 15 * FACTEUR, TMAX) : ratio * 40 * FACTEUR;
      return t - 5;
    }
    function fmt(v) { return fr(v, DEC) + UNITE; }
    var marques = [];
    d.slice().sort(function (a, b) { return Number(b[cv]) - Number(a[cv]); }).forEach(function (r) {
      if (!(Number(r[cv]) > 0)) { return; }
      var c = L.circleMarker([r.latitude, r.longitude], { radius: 2, color: r[cc], fillColor: r[cc], fillOpacity: 0.8, weight: 1 });
      marques.push({ r: r, c: c });
    });
    var TOUR = 40075016.7;
    var ys = marques.map(function (x) { return L.Projection.SphericalMercator.project(L.latLng(Number(x.r.latitude), 0)).y; });
    var yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys);
    function fit() {
      m.invalidateSize();
      var s = m.getSize();
      if (!s.x || !s.y || !marques.length) { return; }
      var k = Math.max(0.25, Math.min(s.x / 1200, 1.1));
      var etiquettes = s.x >= 700 && s.y >= 300;
      var rmax = 0;
      marques.forEach(function (x) {
        x.rad = Math.max(diametre(Number(x.r[cv])) * k / 2, 2.5);
        rmax = Math.max(rmax, x.rad);
      });
      var marge = Math.min(rmax + (etiquettes ? 45 : 6), s.y * 0.25);
      var zL = Math.log(s.x / 256) / Math.LN2;
      var zH = Math.log((s.y - 2 * marge) / ((yMax - yMin) / TOUR * 256)) / Math.LN2;
      var z = Math.min(zL, zH);
      var centre = L.Projection.SphericalMercator.unproject(L.point(0, (yMin + yMax) / 2));
      m.options.minZoom = -2;
      var lngs = marques.map(function (x) { return Number(x.r.longitude); });
      var lng = (Math.min.apply(null, lngs) + Math.max.apply(null, lngs)) / 2;
      m.setView([centre.lat, lng], z, { animate: false });
      m.setMinZoom(z);
      marques.forEach(function (x) {
        var r = x.r;
        var dir = SENS[r[cd]] ? r[cd] : "right";
        if (r.territoire === "La Réunion") { dir = "bottom"; }
        if (!etiquettes) { dir = "top"; }
        var gap = x.rad + 4;
        x.c.setRadius(x.rad);
        x.c.unbindTooltip();
        x.c.bindTooltip(r.territoire + "<br><b>" + fmt(r[cv]) + "</b>" + (r.annee ? " (" + r.annee + ")" : ""),
          { permanent: etiquettes, direction: dir, offset: [SENS[dir][0] * gap, SENS[dir][1] * gap], className: "lbl" });
      });
    }
    m.setView([0, 0], 1);
    marques.forEach(function (x) { x.c.addTo(m); });
    surTaille(root, fit);
  }

  w.OBS = {
    version: "1.0.0",
    bonjour: function () { return "Package observatoire charge depuis GitHub Pages (asmeite)"; },
    kpi: kpi, barres: barres, courbes: courbes, tableau: tableau, empile: empile, anneau: anneau, carte: carte
  };
})(window);
