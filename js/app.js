/*
 * Nuestro Súper
 *
 * Evento → Receta (opcional) → Productos, compartido entre los dos en tiempo real.
 * - Con Firebase (js/config.js) se comparte con palabra secreta; si FIREBASE es null, todo
 *   queda solo en este teléfono (modo local).
 * - data/recetas.json es el recetario: plantillas que se copian dentro de un evento.
 */
import { FIREBASE } from "./config.js";
import { PASILLOS, norm, pasilloDe, entender } from "./texto.js";

/* De aquí salen las claves de localStorage y la "sal" de la huella. Debe ser igual en clave.html. */
const APP = "nuestro-super";
const KEY = APP + "-datos", KEY_QUIEN = APP + "-quien", KEY_CLAVE = APP + "-clave", KEY_VISTA = APP + "-vista";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const PERSONAS = { ella: { nombre: "Ella", foto: "img/avatar/ella.jpg" }, yo: { nombre: "Yo", foto: "img/avatar/yo.jpg" } };
const COLORES = ["#c62828", "#2e7d4f", "#c98a10", "#2f6fb5", "#8e44ad", "#d3568c"];
const EMOJIS = ["🎄", "🛒", "🎂", "🍽️", "🏖️", "🥩", "🎉", "🏡"];
const COLS = ["eventos", "recetas", "items"];

let S = { eventos: {}, recetas: {}, items: {} };
let recetario = [], store = null, quien = null, salir = null, listo = false;
let arrastrando = false, pendiente = false, borrando = false;
/* La vista es de cada teléfono: qué evento se ve, pendientes/todo, y qué está contraído. */
let V = { filtro: "", ver: "pendientes", grupoTodos: "pasillo", grupoEvento: "receta", abierto: {} };
try { V = { ...V, ...JSON.parse(localStorage.getItem(KEY_VISTA) || "{}") }; } catch (e) { /* se usa la vista normal */ }
const guardarVista = () => localStorage.setItem(KEY_VISTA, JSON.stringify(V));

/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
function el(t, p, k) { const e = document.createElement(t); Object.assign(e, p || {}); (k || []).forEach(x => x && e.append(x)); return e; }
function boton(txt, title, fn, clase) { const b = el("button", { className: clase || "ic", textContent: txt, title, type: "button" }); b.setAttribute("aria-label", title); b.onclick = fn; return b; }
function pantalla(nodo) { $("fijo").hidden = $("barra").hidden = true; $("main").replaceChildren(nodo); }
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const cara = q => PERSONAS[q] ? el("img", { className: "cara", src: PERSONAS[q].foto, alt: PERSONAS[q].nombre, title: PERSONAS[q].nombre }) : null;
const plural = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
const aviso = e => alert("No se pudo guardar 😿\n" + (e && e.message || e));
let tToast = 0;
function toast(txt, deshacer) {
  const t = $("toast");
  t.replaceChildren(el("span", { textContent: txt }));
  if (deshacer) t.append(boton("Deshacer", "Deshacer", () => { t.hidden = true; deshacer(); }, "deshacer"));
  t.hidden = false; clearTimeout(tToast); tToast = setTimeout(() => { t.hidden = true; }, 5000);
}

/* ---------- datos ---------- */
const lista = col => Object.entries(S[col]).map(([id, x]) => ({ ...x, id })).filter(x => String(x.nombre || "").trim());
const porOrden = campo => (a, b) => (a[campo] ?? Infinity) - (b[campo] ?? Infinity) || (a.t || 0) - (b.t || 0);
const eventos = () => lista("eventos").filter(e => !e.archivado).sort(porOrden("orden"));
const recetasDe = ev => lista("recetas").filter(r => r.evento === ev).sort(porOrden("orden"));
const itemsDe = ev => lista("items").filter(i => i.evento === ev).map(i => ({ ...i, receta: S.recetas[i.receta] ? i.receta : "" }));
const cuenta = its => { const h = its.filter(i => i.hecho).length; return { total: its.length, hechos: h, faltan: its.length - h, completo: its.length > 0 && h === its.length }; };

function renderSoon() { if (arrastrando) { pendiente = true; return; } render(); }

/* ---------- almacenamiento: mismo contrato en los dos modos ----------
   poner(col,id,o) crea · cambiar(col,id,o) edita · borrar(col,id) · lote([[col,id,o|null]…]) todo o nada */
function storeLocal() {
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { /* datos dañados: se empieza vacío */ }
  const fin = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { aviso(e); } renderSoon(); };
  listo = true;
  return {
    poner: (c, id, o) => { S[c][id] = o; fin(); },
    cambiar: (c, id, o) => { if (S[c][id]) { S[c][id] = { ...S[c][id], ...o }; fin(); } },
    borrar: (c, id) => { delete S[c][id]; fin(); },
    lote: ops => { ops.forEach(([c, id, o]) => { if (o) S[c][id] = o; else delete S[c][id]; }); fin(); }
  };
}

async function huella(palabra) {
  const t = palabra.trim().toLowerCase().replace(/\s+/g, " ");
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(APP + ":" + t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function storeFirebase() {
  const { initializeApp } = await import(SDK + "firebase-app.js");
  const F = await import(SDK + "firebase-firestore.js");
  // Caché en el teléfono: sin señal se puede seguir tachando y se sincroniza al volver.
  const db = F.initializeFirestore(initializeApp(FIREBASE), { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  let clave = localStorage.getItem(KEY_CLAVE);
  if (!clave) {
    clave = await pedirPalabra(async h => {
      try { await F.getDocFromServer(F.doc(db, "espacios", h)); return ""; }
      catch (e) { return e.code === "permission-denied" ? "Esa no es la palabra 😿" : "No hay conexión. Intenta de nuevo."; }
    });
    localStorage.setItem(KEY_CLAVE, clave);
  }
  const doc = (c, id) => F.doc(db, "espacios", clave, c, id);
  const llegaron = new Set();
  COLS.forEach(c => F.onSnapshot(F.collection(db, "espacios", clave, c), s => {
    const o = {}; s.forEach(d => { o[d.id] = d.data(); }); S[c] = o;
    llegaron.add(c); listo = llegaron.size === COLS.length;
    if (listo) renderSoon();
  }, e => {
    if (e.code !== "permission-denied") return console.error(e);
    localStorage.removeItem(KEY_CLAVE); sessionStorage.setItem(KEY_CLAVE + "-mal", "1"); location.reload();
  }));
  return {
    // Lo nuevo se refleja en S al instante para poder abrirlo sin esperar a onSnapshot.
    poner: (c, id, o) => { S[c][id] = o; F.setDoc(doc(c, id), o).catch(aviso); renderSoon(); },
    // updateDoc no "revive" algo que la otra persona ya borró.
    cambiar: (c, id, o) => F.updateDoc(doc(c, id), o).catch(e => { if (e.code !== "not-found") aviso(e); }),
    borrar: (c, id) => F.deleteDoc(doc(c, id)).catch(aviso),
    lote: ops => {
      ops.forEach(([c, id, o]) => { if (o) S[c][id] = o; else delete S[c][id]; });
      renderSoon();
      for (let k = 0; k < ops.length; k += 400) {
        const b = F.writeBatch(db);
        ops.slice(k, k + 400).forEach(([c, id, o]) => o ? b.set(doc(c, id), o) : b.delete(doc(c, id)));
        b.commit().catch(aviso);
      }
    }
  };
}

/* ---------- entrada ---------- */
function pedirPalabra(validar) {
  return new Promise(ok => {
    const p = el("input", { type: "password", placeholder: "Palabra secreta", autocomplete: "current-password", required: true });
    const msg = el("p", { className: "mal", textContent: sessionStorage.getItem(KEY_CLAVE + "-mal") ? "Esa no es la palabra 😿" : "" });
    sessionStorage.removeItem(KEY_CLAVE + "-mal");
    const b = el("button", { className: "btn", textContent: "Entrar 🛒", type: "submit" });
    const f = el("form", { className: "login" }, [el("h2", { textContent: "¡Hola! 🎄" }), el("p", { textContent: "Escribe la palabra secreta de Nuestro Súper 🤫" }), p, msg, b]);
    f.onsubmit = async e => {
      e.preventDefault(); if (!p.value.trim()) return;
      b.disabled = true; msg.textContent = "";
      const h = await huella(p.value), error = await validar(h);
      b.disabled = false;
      if (error) { msg.textContent = error; p.select(); } else { pantalla(el("p", { className: "cargando", textContent: "Cargando…" })); ok(h); }
    };
    pantalla(f);
  });
}
function elegirQuien() {
  return new Promise(ok => pantalla(el("div", { className: "login" }, [
    el("h2", { textContent: "¿Quién eres?" }), el("p", { textContent: "Toca tu cara 👇" }),
    el("div", { className: "quien" }, Object.entries(PERSONAS).map(([id, p]) => {
      const b = el("button", { type: "button" }, [el("img", { src: p.foto, alt: "" }), el("span", { textContent: p.nombre })]);
      b.onclick = () => ok(id); return b;
    }))])));
}

/* ---------- acciones ---------- */
function tachar(i) {
  if (i.hecho) return store.cambiar("items", i.id, { hecho: false, por: "", voy: "" });
  store.cambiar("items", i.id, { hecho: true, por: quien, voy: "" });
  toast("✓ " + i.nombre, () => store.cambiar("items", i.id, { hecho: false, por: "", voy: i.voy || "" }));
}
function agregar(textos, evento, receta) {
  let nuevos = textos.map(entender).filter(Boolean);
  const hay = new Set(itemsDe(evento).filter(i => !i.hecho).map(i => norm(i.nombre)));
  const rep = nuevos.filter(n => hay.has(norm(n.nombre)));
  if (rep.length && !confirm("Ya está pendiente en " + S.eventos[evento].nombre + ": " + rep.map(r => r.nombre).join(", ") + ".\n¿Agregarlo otra vez?"))
    nuevos = nuevos.filter(n => !rep.includes(n));
  if (nuevos.length) ponerItems(nuevos, evento, receta);
  return nuevos.length;
}
function ponerItems(nuevos, evento, receta, antes) {
  const t = Date.now();
  store.lote((antes || []).concat(nuevos.map((n, k) => ["items", nuevoId() + k,
    { nombre: n.nombre, cant: n.cant || "", nota: n.nota || "", precio: n.precio || "", pasillo: n.pasillo || pasilloDe(n.nombre), evento, receta: receta || "", hecho: false, por: "", voy: "", t: t + k }])));
}
/* Quita varias cosas a la vez y ofrece recuperarlas tal como estaban. */
function quitar(pares, txt) {
  const copia = pares.filter(([c, id]) => S[c][id]).map(([c, id]) => [c, id, S[c][id]]);
  store.lote(copia.map(([c, id]) => [c, id, null]));
  toast(txt, () => store.lote(copia));
}
const detalle = its => { const h = its.filter(i => i.hecho).length; return plural(its.length, "producto", "productos") + (h ? " (" + h + " ya en el carrito)" : ""); };
function borrarSeccion(titulo, its, receta) {
  if (its.length && !confirm("¿Eliminar \"" + titulo + "\" con " + detalle(its) + " para los dos?")) return;
  quitar([...(receta ? [["recetas", receta]] : []), ...its.map(i => ["items", i.id])], "Eliminado: " + titulo);
}
function vaciar(evs) {
  const its = evs.flatMap(e => itemsDe(e.id)), rs = evs.flatMap(e => recetasDe(e.id));
  const donde = evs.length === 1 ? "\"" + evs[0].nombre + "\"" : "TODOS los eventos (" + evs.map(e => e.nombre).join(", ") + ")";
  if (!confirm("¿Eliminar todo lo de " + donde + " para los dos?\n" + detalle(its) + (rs.length ? " y " + plural(rs.length, "receta", "recetas") : "") + ".\n" + (evs.length === 1 ? "El evento se queda, pero vacío." : "Los eventos se quedan, pero vacíos."))) return;
  borrando = false;
  quitar([...rs.map(x => ["recetas", x.id]), ...its.map(i => ["items", i.id])], "Lista vacía");
}
function borrarReceta(r) {
  const its = itemsDe(r.evento).filter(i => i.receta === r.id);
  if (!confirm("¿Eliminar la receta \"" + r.nombre + "\"" + (its.length ? " y sus " + plural(its.length, "producto", "productos") : "") + " para los dos?")) return false;
  quitar([["recetas", r.id], ...its.map(i => ["items", i.id])], "Eliminado: " + r.nombre); return true;
}
function borrarEvento(e) {
  const its = lista("items").filter(i => i.evento === e.id);
  if (!confirm("¿Eliminar \"" + e.nombre + "\" con todo lo que tiene (" + plural(its.length, "producto", "productos") + ") para los dos?")) return false;
  store.lote([["eventos", e.id, null], ...recetasDe(e.id).map(r => ["recetas", r.id, null]), ...its.map(i => ["items", i.id, null])]); return true;
}
function duplicarEvento(e) {
  const { id: viejo, ...datos } = e, id = nuevoId(), t = Date.now(), mapa = {};
  const ops = [["eventos", id, { ...datos, nombre: e.nombre + " (copia)", archivado: false, t }]];
  recetasDe(viejo).forEach(({ id: r, ...o }, k) => { mapa[r] = id + "r" + k; ops.push(["recetas", mapa[r], { ...o, evento: id }]); });
  itemsDe(viejo).forEach(({ id: _, ...o }, k) => ops.push(["items", id + "i" + k, { ...o, evento: id, receta: mapa[o.receta] || "", hecho: false, por: "", voy: "" }]));
  store.lote(ops); filtrar(id); toast("Copia lista, con todo sin tachar");
}
function filtrar(id) { borrando = false; V.filtro = id; guardarVista(); render(); window.scrollTo(0, 0); }

/* ---------- diálogos ---------- */
function dialogo(titulo, construir, alGuardar, txtGuardar) {
  const d = el("dialog", { className: "dlg" }), f = el("form"), cerrar = () => d.close();
  const campo = (txt, nodo) => { f.append(el("label", {}, [el("span", { textContent: txt }), nodo])); return nodo; };
  const texto = (txt, valor, p) => campo(txt, el("input", { type: "text", value: valor || "", autocomplete: "off", ...p }));
  f.append(el("h2", { textContent: titulo }));
  construir({ f, campo, texto, cerrar });
  const acc = el("div", { className: "acciones" }, [boton(alGuardar ? "Cancelar" : "Cerrar", "Cerrar", cerrar, "btn sec")]);
  if (alGuardar) acc.append(el("button", { type: "submit", className: "btn", textContent: txtGuardar || "Guardar" }));
  f.append(acc);
  f.onsubmit = e => { e.preventDefault(); if (alGuardar && alGuardar() !== false) cerrar(); };
  d.onclick = e => { if (e.target === d) cerrar(); };
  d.onclose = () => d.remove();
  d.append(f); document.body.append(d); d.showModal();
}
/* Selector de una opción con botones; devuelve una función que da el valor elegido. */
function opciones(clase, valores, actual, pintar) {
  let v = actual;
  const caja = el("div", { className: clase });
  valores.forEach(x => {
    const b = el("button", { type: "button", className: x === v ? "on" : "" }); pintar(b, x); b.setAttribute("aria-pressed", x === v);
    b.onclick = () => { v = x; [...caja.children].forEach(o => { o.classList.toggle("on", o === b); o.setAttribute("aria-pressed", o === b); }); };
    caja.append(b);
  });
  return [caja, () => v];
}
function selector(ops, valor) {
  const s = el("select"); ops.forEach(([v, t]) => s.append(el("option", { value: v, textContent: t, selected: v === valor }))); return s;
}
const opcionesReceta = ev => [["", "🛒 Sueltos"], ...recetasDe(ev).map(r => [r.id, r.emoji + " " + r.nombre])];

function dlgEvento(e) {
  let nm, em, co; const n = eventos().length;
  dialogo(e ? "Editar evento" : "Nuevo evento", ({ f, texto }) => {
    nm = texto("Nombre", e && e.nombre, { required: true, placeholder: "Almuerzo, súper de la quincena…" });
    let caja; const emojis = e && !EMOJIS.includes(e.emoji) ? [e.emoji, ...EMOJIS] : EMOJIS;
    [caja, em] = opciones("emojis", emojis, e ? e.emoji : EMOJIS[n % EMOJIS.length], (b, x) => { b.textContent = x; }); f.append(caja);
    [caja, co] = opciones("colores", COLORES, e ? e.color : COLORES[n % COLORES.length], (b, x) => { b.style.background = x; b.setAttribute("aria-label", "Color"); }); f.append(caja);
  }, () => {
    const o = { nombre: nm.value.trim(), emoji: em(), color: co() };
    if (!o.nombre) return false;
    if (e) return store.cambiar("eventos", e.id, o), true;
    const id = nuevoId(); store.poner("eventos", id, { ...o, archivado: false, t: Date.now() }); filtrar(id);
  });
}
function dlgOpcionesEvento(e) {
  dialogo(e.emoji + " " + e.nombre, ({ f, cerrar }) => {
    const op = (t, fn) => f.append(boton(t, t, () => { if (fn() !== false) cerrar(); }, "opcion"));
    op("✏️ Editar nombre, emoji y color", () => { dlgEvento(e); });
    op("📄 Duplicar con todo sin tachar", () => { duplicarEvento(e); });
    op("🗄️ Archivar", () => { store.cambiar("eventos", e.id, { archivado: true }); filtrar(""); toast("Archivado", () => store.cambiar("eventos", e.id, { archivado: false })); });
    op("🗑️ Eliminar", () => { if (!borrarEvento(e)) return false; filtrar(""); });
  });
}
function dlgArchivados() {
  dialogo("🗄️ Archivados", ({ f, cerrar }) => lista("eventos").filter(e => e.archivado).sort((a, b) => b.t - a.t).forEach(e => {
    f.append(el("div", { className: "archivado" }, [el("strong", { textContent: e.emoji + " " + e.nombre }),
      boton("↩️", "Restaurar", () => { store.cambiar("eventos", e.id, { archivado: false }); cerrar(); }),
      boton("📄", "Duplicar sin tachar", () => { duplicarEvento(e); cerrar(); }),
      boton("🗑️", "Eliminar", () => { if (borrarEvento(e)) cerrar(); })]));
  }));
}
function dlgReceta(ev, r) {
  let nm, em, pl;
  dialogo(r ? "Editar receta" : "Agregar receta", ({ f, campo, texto, cerrar }) => {
    if (!r && recetario.length) {
      f.append(el("p", { className: "hint", textContent: "Del recetario:" }));
      recetario.forEach(x => f.append(boton(x.emoji + " " + x.nombre + " · " + plural(x.items.length, "producto", "productos"), x.nota || x.nombre, () => {
        const id = nuevoId();
        ponerItems(x.items, ev, id, [["recetas", id, { evento: ev, nombre: x.nombre, emoji: x.emoji, nota: x.nota || "", t: Date.now() }]]); cerrar();
      }, "opcion")));
      f.append(el("p", { className: "hint", textContent: "O crea una nueva:" }));
    }
    nm = texto("Nombre", r && r.nombre, { required: true, placeholder: "Ensalada" });
    em = texto("Emoji", r ? r.emoji : "🥗", { maxLength: 8 });
    if (!r) pl = campo("Ingredientes, uno por renglón (opcional)", el("textarea", { rows: 5, placeholder: "2 lechugas\n1 libra de tomate\nCrutones (con ajo)" }));
    else f.append(boton("🗑️ Eliminar receta", "Eliminar receta", () => { if (borrarReceta(r)) cerrar(); }, "opcion"));
  }, () => {
    const o = { nombre: nm.value.trim(), emoji: em.value.trim() || "🥗" };
    if (!o.nombre) return false;
    if (r) return store.cambiar("recetas", r.id, o), true;
    const id = nuevoId();
    ponerItems(pl.value.split("\n").map(entender).filter(Boolean), ev, id, [["recetas", id, { ...o, evento: ev, nota: "", t: Date.now() }]]);
  });
}
function dlgPegar(ev) {
  let rc, tx;
  dialogo("📋 Pegar lista", ({ f, campo }) => {
    f.append(el("p", { className: "hint", textContent: "Cada renglón se vuelve un producto. Entiende cantidades y notas entre paréntesis." }));
    tx = campo("Lista", el("textarea", { rows: 8, placeholder: "Pollo 2 libras\n3 limones\nQueso (rallado)" }));
    rc = campo("Agregar a", selector(opcionesReceta(ev), ""));
  }, () => { const n = agregar(tx.value.split("\n"), ev, rc.value); if (n) toast(plural(n, "producto agregado", "productos agregados")); }, "Agregar");
}
function dlgItem(i) {
  let nm, ca, no, pr, pa, rc;
  dialogo("Editar producto", ({ f, campo, texto, cerrar }) => {
    nm = texto("Producto", i.nombre, { required: true });
    ca = texto("Cantidad", i.cant, { placeholder: "2 libras" });
    no = texto("Comentario", i.nota, { placeholder: "Que esté maduro, marca…" });
    pr = texto("Precio (opcional)", i.precio, { inputMode: "decimal", placeholder: "$" });
    pa = campo("Pasillo", selector(PASILLOS.map(p => [p.id, p.icono + " " + p.nombre]), i.pasillo));
    rc = campo("Receta", selector(opcionesReceta(i.evento), i.receta));
    f.append(boton("🗑️ Eliminar producto", "Eliminar producto", () => {
      const { id, ...o } = i; store.borrar("items", id); cerrar(); toast("Eliminado: " + i.nombre, () => store.poner("items", id, o));
    }, "opcion"));
  }, () => {
    const o = { nombre: nm.value.trim(), cant: ca.value.trim(), nota: no.value.trim(), precio: pr.value.trim().replace(/^\$\s*/, ""), pasillo: pa.value, receta: rc.value };
    if (!o.nombre) return false;
    const cambios = Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== (i[k] || "")));
    if (Object.keys(cambios).length) store.cambiar("items", i.id, cambios);
  });
}

/* ---------- dibujar ---------- */
function filaItem(i, enPasillo) {
  const chk = boton(i.hecho ? "✓" : "", (i.hecho ? "Destachar " : "Tachar ") + i.nombre, () => tachar(i), "check" + (i.hecho ? " on" : ""));
  const info = el("button", { type: "button", className: "info", title: "Editar" }, [el("strong", { textContent: i.nombre })]);
  const sub = [i.cant, i.nota, i.precio && "$" + i.precio].filter(Boolean).join(" · ");
  if (sub) info.append(el("small", { textContent: sub }));
  if (enPasillo) {
    const e = S.eventos[i.evento], r = S.recetas[i.receta];
    const tag = el("span", { className: "tag", textContent: [!V.filtro && e.emoji + " " + e.nombre, r && r.emoji + " " + r.nombre].filter(Boolean).join(" · ") });
    tag.style.setProperty("--c", e.color); if (tag.textContent) info.append(tag);
  }
  info.onclick = () => dlgItem(i);
  const f = el("div", { className: "item" + (i.hecho ? " hecho" : "") }, [chk, info]);
  f.dataset.id = i.id;
  if (borrando) f.append(boton("🗑️", "Eliminar " + i.nombre, () => quitar([["items", i.id]], "Eliminado: " + i.nombre)));
  else if (i.hecho) f.append(cara(i.por) || "");
  else {
    const v = PERSONAS[i.voy] ? i.voy : "";
    const b = boton("", v === quien ? "Ya no voy por este" : v ? PERSONAS[v].nombre + " va por este. Toca para ir tú" : "Yo voy por este",
      () => store.cambiar("items", i.id, { voy: v === quien ? "" : quien }), "voy" + (v ? " on" : ""));
    b.append(v ? cara(v) : "🙋", el("small", { textContent: v ? "va" : "voy" }));
    f.append(b, el("span", { className: "asa", textContent: "☰", title: "Arrastrar para ordenar" }));
  }
  return f;
}
function filas(its, campo) {
  const caja = el("div"), pend = its.filter(i => !i.hecho), arr = el("div", { className: "filas" }, pend.map(i => filaItem(i, campo === "ordenP")));
  caja.append(arr);
  if (V.ver === "todo") its.filter(i => i.hecho).forEach(i => caja.append(filaItem(i, campo === "ordenP")));
  if (pend.length > 1 && !borrando) Sortable.create(arr, {
    handle: ".asa", animation: 160, forceFallback: true, fallbackTolerance: 3, ghostClass: "sortable-ghost", chosenClass: "sortable-chosen",
    onStart: () => { arrastrando = true; },
    onEnd: () => {
      arrastrando = false; pendiente = false;
      [...arr.children].map(f => f.dataset.id).forEach((id, k) => { if (S.items[id] && S.items[id][campo] !== k) store.cambiar("items", id, { [campo]: k }); });
      render();
    }
  });
  return caja;
}
/* Caja contraíble. Lo completado empieza contraído, salvo que se abra a mano. */
function grupo(clave, titulo, its, campo, extra, nota) {
  const c = cuenta(its), k = clave + (c.completo ? ":ok" : ""), abierto = V.abierto[k] ?? !c.completo;
  const cab = el("button", { type: "button", className: "cab" }, [el("span", { className: "flechita", textContent: abierto ? "▾" : "▸" }), el("strong", { textContent: titulo }),
    el("span", { className: "cta" + (c.completo ? " ok" : ""), textContent: c.completo ? "✅ " + (clave.startsWith("p:") ? "Completo" : "Completada") : c.hechos + "/" + c.total })]);
  cab.setAttribute("aria-expanded", abierto);
  cab.onclick = () => { V.abierto[k] = !abierto; guardarVista(); render(); };
  const caja = el("section", { className: "caja" + (c.completo ? " lista" : "") }, [el("div", { className: "cabeza" }, [cab, ...(borrando ? [boton("🗑️", "Eliminar sección " + titulo, () => borrarSeccion(titulo, its, clave.startsWith("r:") ? clave.slice(2) : ""))] : extra || [])])]);
  if (abierto) {
    if (nota) caja.append(el("p", { className: "nota", textContent: nota }));
    if (!its.length) caja.append(el("p", { className: "nota", textContent: "Todavía sin productos." }));
    // Si ya está completo y se abre, se muestran los tachados aunque la vista sea "Pendientes".
    if (c.completo && V.ver !== "todo") its.forEach(i => caja.append(filaItem(i, campo === "ordenP")));
    else caja.append(filas(its, campo));
  }
  return caja;
}
function dibujarPasillos(its, m) {
  const conocidos = new Set(PASILLOS.map(p => p.id));
  PASILLOS.forEach(p => {
    const g = its.filter(i => (conocidos.has(i.pasillo) ? i.pasillo : "otros") === p.id)
      .sort((a, b) => (a.ordenP ?? Infinity) - (b.ordenP ?? Infinity) || norm(a.nombre).localeCompare(norm(b.nombre), "es"));
    if (g.length && (V.ver === "todo" || g.some(i => !i.hecho))) m.append(grupo("p:" + p.id, p.icono + " " + p.nombre, g, "ordenP"));
  });
}
function dibujarEvento(e, its, m) {
  const mas = id => boton("＋", "Agregar producto aquí", () => { $("destino").value = e.id + "|" + id; $("nuevo").focus(); });
  recetasDe(e.id).forEach(r => m.append(grupo("r:" + r.id, r.emoji + " " + r.nombre, its.filter(i => i.receta === r.id).sort(porOrden("orden")), "orden",
    [mas(r.id), boton("✏️", "Editar receta", () => dlgReceta(e.id, r))], r.nota)));
  const su = its.filter(i => !i.receta).sort(porOrden("orden"));
  if (su.length) m.append(grupo("s:" + e.id, "🛒 Sueltos", su, "orden", [mas("")]));
}
function cabezaEvento(e, its) {
  const c = cuenta(its);
  const h = el("div", { className: "evento" }, [el("h2", { textContent: e.emoji + " " + e.nombre }),
    el("span", { className: "cta" + (c.completo ? " ok" : ""), textContent: c.completo ? "✅ Completado" : c.hechos + "/" + c.total }), boton("⋯", "Opciones del evento", () => dlgOpcionesEvento(e))]);
  h.style.setProperty("--c", e.color); return h;
}

let vigia = null;
function render() {
  if (!listo || !quien) return;
  const evs = eventos();
  if (V.filtro && !evs.some(e => e.id === V.filtro)) V.filtro = "";
  const vistos = V.filtro ? evs.filter(e => e.id === V.filtro) : evs;
  const its = vistos.flatMap(e => itemsDe(e.id)), c = cuenta(its), pct = c.total ? Math.floor(c.hechos * 100 / c.total) : 0;

  // Pestañas por evento
  const nav = $("nav"), x = nav.scrollLeft;
  const pill = (id, txt) => { const b = el("button", { type: "button", textContent: txt, className: id === V.filtro ? "on" : "" }); b.onclick = () => filtrar(id); return b; };
  nav.replaceChildren(pill("", "Todos"), ...evs.map(e => pill(e.id, e.emoji + " " + e.nombre)), boton("＋ Evento", "Nuevo evento", () => dlgEvento(), "mas"));
  nav.scrollLeft = x; $("fijo").hidden = false;
  $("mini").textContent = "Faltan " + c.faltan + " · " + pct + " %";

  const m = $("main"), frag = el("div");
  if (!evs.length) {
    frag.append(el("div", { className: "login" }, [el("h2", { textContent: "Empecemos 🎄" }), el("p", { textContent: "Crea un evento, como el almuerzo navideño o el súper de la semana, y agrégale recetas o productos sueltos." }),
      boton("＋ Crear evento", "Crear evento", () => dlgEvento(), "btn")]));
  } else {
    // Marcador
    const barra = el("div", { className: "avance" }, [el("i")]); barra.firstChild.style.width = pct + "%";
    const mar = el("div", { className: "marcador" }, [
      el("div", { className: "nums" }, [el("strong", { textContent: c.completo ? "🎉 ¡Todo listo!" : "Faltan " + c.faltan }), el("span", { textContent: pct + " %" })]), barra,
      el("small", { textContent: c.hechos + (c.hechos === 1 ? " recolectado de " : " recolectados de ") + c.total + (navigator.onLine ? "" : " · 📴 Sin señal: se sincroniza al volver") })]);
    const seg = el("div", { className: "seg" }, [["pendientes", "Pendientes " + c.faltan], ["todo", "Todo " + c.total]].map(([v, t]) => {
      const b = el("button", { type: "button", textContent: t, className: V.ver === v ? "on" : "" }); b.setAttribute("aria-pressed", V.ver === v);
      b.onclick = () => { V.ver = v; guardarVista(); render(); }; return b;
    }));
    const cual = V.filtro ? "grupoEvento" : "grupoTodos", pas = V[cual] === "pasillo";
    const tools = el("div", { className: "tools" }, [seg, boton(pas ? "🧭 Pasillo" : "📖 Receta", "Agrupado por " + (pas ? "pasillo" : "receta") + ". Toca para cambiar", () => { V[cual] = pas ? "receta" : "pasillo"; guardarVista(); render(); }, "chip")]);
    if ("wakeLock" in navigator) tools.append(boton(despierta ? "🔆" : "🔅", despierta ? "Pantalla siempre encendida: sí" : "Mantener la pantalla encendida", alternarPantalla, "chip" + (despierta ? " on" : "")));
    frag.append(mar, tools);
    if (V.filtro) {
      const e = vistos[0];
      frag.append(cabezaEvento(e, its));
    }
    const hayAlgo = c.total > 0 || vistos.some(e => recetasDe(e.id).length);
    if (!hayAlgo) borrando = false;
    const modo = v => () => { borrando = v; render(); };
    if (borrando) frag.append(el("div", { className: "agrega borrando" }, [el("span", { textContent: "Toca 🗑️ en lo que quieras quitar" }),
      boton("Eliminar todo", "Eliminar todo", () => vaciar(vistos), "chip peligro"), boton("Listo", "Terminar de eliminar", modo(false), "chip")]));
    else frag.append(el("div", { className: "agrega" }, [
      V.filtro && boton("＋ Receta", "Agregar receta", () => dlgReceta(V.filtro), "chip"), V.filtro && boton("📋 Pegar", "Pegar lista", () => dlgPegar(V.filtro), "chip"),
      hayAlgo && boton("🗑️ Eliminar", "Eliminar productos, secciones o todo", modo(true), "chip fin")]));
    if (pas) dibujarPasillos(its, frag);
    else vistos.forEach(e => { const suyos = itemsDe(e.id); if (!V.filtro) frag.append(cabezaEvento(e, suyos)); dibujarEvento(e, suyos, frag); });
    if (!c.total) frag.append(el("p", { className: "cargando", textContent: "Agrega el primer producto aquí abajo 👇" }));
    else if (c.completo && pas && V.ver !== "todo") frag.append(el("p", { className: "cargando", textContent: "Ya no falta nada. ¡Buen trabajo en equipo! 💚" }));
  }
  const arch = lista("eventos").filter(e => e.archivado).length;
  if (arch && !V.filtro) frag.append(boton("🗄️ Archivados (" + arch + ")", "Ver archivados", dlgArchivados, "enlace"));
  const y = window.scrollY; m.replaceChildren(frag); window.scrollTo(0, y);

  // Al bajar, el marcador se reduce a una línea bajo las pestañas
  if (vigia) vigia.disconnect();
  const mar = m.querySelector(".marcador");
  if (mar) { vigia = new IntersectionObserver(([e]) => $("fijo").classList.toggle("compacto", !e.isIntersecting), { rootMargin: "-60px 0px 0px 0px" }); vigia.observe(mar); }
  else $("fijo").classList.remove("compacto");
  dibujarDestinos(vistos);
}
let firmaDestinos = "";
function dibujarDestinos(evs) {
  $("barra").hidden = !evs.length;
  const s = $("destino"), datos = evs.map(e => [e, opcionesReceta(e.id)]), firma = JSON.stringify(datos.map(([e, o]) => [e.id, e.nombre, e.emoji, o]));
  if (firma === firmaDestinos) return;
  firmaDestinos = firma;
  const antes = s.value;
  s.replaceChildren(...datos.map(([e, ops]) => el("optgroup", { label: e.emoji + " " + e.nombre }, ops.map(([v, t]) => el("option", { value: e.id + "|" + v, textContent: (evs.length > 1 ? e.emoji + " " : "") + t })))));
  if ([...s.options].some(o => o.value === antes)) s.value = antes;
}
/* La barra vive fuera de <main>: los cambios que llegan del otro teléfono no borran lo que escribes. */
$("barra").onsubmit = e => {
  e.preventDefault();
  const n = $("nuevo"), [ev, rc] = $("destino").value.split("|");
  if (n.value.trim() && S.eventos[ev] && agregar([n.value], ev, rc)) { toast("Agregado: " + entender(n.value).nombre); n.value = ""; }
  n.focus();
};

/* ---------- pantalla encendida ---------- */
let despierta = null, quiereDespierta = false;
async function alternarPantalla() {
  quiereDespierta = !quiereDespierta;
  if (!quiereDespierta && despierta) await despierta.release();
  else await despertar();
  render();
}
async function despertar() {
  try { despierta = await navigator.wakeLock.request("screen"); despierta.addEventListener("release", () => { despierta = null; render(); }); }
  catch (e) { quiereDespierta = false; toast("Este teléfono no lo permitió (¿ahorro de batería?)"); }
}
document.addEventListener("visibilitychange", async () => { if (quiereDespierta && !document.hidden && !despierta) { await despertar(); render(); } });
addEventListener("online", renderSoon); addEventListener("offline", renderSoon);

/* ---------- arranque ---------- */
function nieve() {
  for (let k = 0; k < 14; k++) {
    const s = el("span", { className: "snow", textContent: "❄" });
    s.style.cssText = `left:${Math.random() * 100}vw;font-size:${5 + Math.random() * 9}px;animation-duration:${9 + Math.random() * 10}s;animation-delay:-${Math.random() * 18}s`;
    s.setAttribute("aria-hidden", "true"); document.body.append(s);
  }
}
function pie() {
  const b = boton("Cambiar", "Cambiar", () => salir(), "");
  $("pie").replaceChildren((FIREBASE ? "Compartido · " : "Solo en este teléfono · ") + "Entraste como " + PERSONAS[quien].nombre + " · ", b);
}
async function iniciar() {
  nieve();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(e => console.warn(e));
  fetch("data/recetas.json", { cache: "no-cache" }).then(r => r.json()).then(d => { recetario = d.recetas || []; }).catch(e => console.warn("Sin recetario", e));
  store = FIREBASE ? await storeFirebase() : storeLocal();
  salir = () => { if (FIREBASE) localStorage.removeItem(KEY_CLAVE); localStorage.removeItem(KEY_QUIEN); location.reload(); };
  const q = localStorage.getItem(KEY_QUIEN);
  if (PERSONAS[q]) quien = q;
  else { const e = await elegirQuien(); localStorage.setItem(KEY_QUIEN, e); quien = e; $("main").replaceChildren(el("p", { className: "cargando", textContent: "Cargando…" })); }
  pie(); render();
}
iniciar().catch(e => {
  console.error(e);
  pantalla(el("div", { className: "login" }, [el("h2", { textContent: "No se pudo abrir 😿" }), el("p", { textContent: "Revisa tu conexión e intenta de nuevo." }), boton("Reintentar", "Reintentar", () => location.reload(), "btn")]));
});
