// Oberfläche Wettbewerbs-Check (© 2027 Mlivo AI)
import * as K from './kern.js';

const $ = (i) => document.getElementById(i), pfad = (p) => new URL(p, document.baseURI).href;
const el = (n, a = {}, ...kinder) => { const e = document.createElement(n); for (const [k, v] of Object.entries(a)) { if (v === false || v == null) continue; if (k === 'on') e.onclick = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kinder.filter((x) => x != null && x !== false)); return e; };
const de = (iso) => iso.split('-').reverse().join('.'), mz = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const wt = (iso) => new Date(iso + 'T12:00').toLocaleDateString('de-AT', { weekday: 'short' }).replace('.', '');
const schlaf = (n) => new Promise((r) => setTimeout(r, n));

let st = null;            // { dateien:[{name,doc|bild}], seiten, such, ki:[], verworfen, kiStand, beispiel }
let lauf = 0, abbruch = null, sample = null, downloads = null, kiWeg = 'warten';
const erledigt = new Set();

/* ---------- Bausteine laden ---------- */
const skript = (p) => new Promise((ok, nein) => { const s = el('script', { src: p }); s.onload = ok; s.onerror = () => nein(new Error('Ein Baustein der App konnte nicht geladen werden. Bitte die Seite neu laden.')); document.head.append(s); });
let _pdf, _js, _ocr;
const pdfBib = () => (_pdf ??= (async () => {
  const [p, s] = await Promise.all([import('./vendor/pdf.js'), import('./vendor/schriften.js')]);
  p.GlobalWorkerOptions.workerSrc = pfad('vendor/pdf.worker.js');
  class Schrift { async fetch({ filename }) { const d = s.default[filename]; if (!d) throw new Error('Schrift fehlt: ' + filename); return Uint8Array.from(atob(d), (c) => c.charCodeAt(0)); } }
  return { p, Schrift };
})().catch((e) => { _pdf = null; throw e; }));
const jsPdf = () => (_js ??= skript('vendor/jspdf.js').then(() => window.jspdf.jsPDF).catch((e) => { _js = null; throw e; }));
const ocr = () => (_ocr ??= (async () => {
  await skript('vendor/tesseract.js'); const d = (await import('./vendor/deutsch.js')).default;
  const w = await Promise.race([new Promise((_, n) => setTimeout(() => n(new Error('Die Texterkennung startet auf diesem Gerät nicht. Bitte eine PDF-Datei mit Text verwenden.')), 60000)), Tesseract.createWorker([{ code: 'deu', data: Uint8Array.from(atob(d), (c) => c.charCodeAt(0)) }], 1, { workerPath: pfad('vendor/tesseract-worker.js'), corePath: pfad('vendor/tesseract-kern.js'), workerBlobURL: false, cacheMethod: 'none', gzip: false })]);
  await w.setParameters({ tessedit_pageseg_mode: '3', user_defined_dpi: '200' }); return w;
})().catch((e) => { _ocr = null; throw e; }));

/* ---------- Ansichten ---------- */
function zeige(a) { for (const n of ['start', 'arbeit', 'ergebnis']) $(n).hidden = n !== a; $('neu').hidden = a !== 'ergebnis'; }
function melde(t = '') { $('meldung').textContent = t; $('meldung').hidden = !t; }
function stand(t, a = 0, n = 0) { $('standtext').textContent = t; $('balken').max = n || 1; if (n) $('balken').value = a; else $('balken').removeAttribute('value'); }

/* ---------- Dateien lesen ---------- */
async function lies(dateien, beispiel = false, alt = null) {
  if (!dateien.length) return; const ich = ++lauf; melde(); zeige('arbeit'); stand('Dateien werden geöffnet'); scrollTo(0, 0);
  const neu = { dateien: [], seiten: [], ki: [], verworfen: 0, beispiel }, namen = new Set(), fehler = []; erledigt.clear();
  const bilder = dateien.filter((f) => !istPdf(f));
  try {
    for (const f of dateien.filter(istPdf)) {
      let name = f.name || 'Unterlage.pdf'; for (let n = 2; namen.has(name); n++) name = `${f.name} (${n})`; namen.add(name);
      try {
        const { p, Schrift } = await pdfBib(), bytes = new Uint8Array(await f.arrayBuffer());
        const doc = await p.getDocument({ data: bytes, StandardFontDataFactory: Schrift, standardFontDataUrl: 'intern/', useWorkerFetch: false, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise;
        const d = { name, doc }; neu.dateien.push(d);
        for (let i = 1; i <= doc.numPages; i++) {
          if (ich !== lauf) return; stand(`${name}: Seite ${i} von ${doc.numPages}`, i, doc.numPages);
          const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1 });
          // Ansicht berücksichtigt Drehung und Zuschnitt der Seite
          const inhalt = await pg.getTextContent(), m = v.transform;
          const items = inhalt.items.map((it) => ({ ...it, transform: dreh(m, it.transform, v.height) }));
          neu.seiten.push({ datei: name, nr: i, d, zeilen: K.zeilenAus(items, v.height), b: v.width, h: v.height }); pg.cleanup();
        }
      } catch (e) { if (ich !== lauf) return; console.error(e); fehler.push(e?.name === 'PasswordException' ? `„${name}“ ist mit einem Passwort geschützt. Bitte eine Fassung ohne Passwort verwenden.` : e?.name === 'InvalidPDFException' ? `„${name}“ lässt sich nicht als PDF lesen.` : `„${name}“: ${e?.message ?? 'Lesen nicht möglich'}`); }
    }
    if (bilder.length) {
      const name = bilder.length === 1 ? bilder[0].name || 'Foto' : `${bilder.length} Fotos`, d = { name, bilder }; neu.dateien.push(d);
      bilder.forEach((f, i) => neu.seiten.push({ datei: name, nr: i + 1, d, bild: f, zeilen: [], b: 1, h: 1 }));
    }
    if (!neu.seiten.length) throw new Error(fehler.join(' ') || 'Keine lesbare Datei gefunden.');
    st = neu; st.quellen = dateien;
    if (alt) { for (const o of alt.ocr) { const s = st.seiten.find((x) => x.datei === o.datei && x.nr === o.nr); if (s) Object.assign(s, o); } st.ki = alt.ki; st.verworfen = alt.verworfen; st.kiFertig = new Set(alt.kiFertig); alt.erledigt.forEach((x) => erledigt.add(x)); }
    const leer = leereSeiten();
    if (leer.length && (bilder.length || leer.length === neu.seiten.length)) await texterkennung(ich); else { auswerten(); }
    if (ich !== lauf) return; zeichne(); zeige('ergebnis'); merke(); if (fehler.length) melde(fehler.join(' '));
  } catch (e) { if (ich !== lauf) return; console.error(e); zeige('start'); melde(e.message || 'Die Dateien konnten nicht gelesen werden.'); }
}
const istPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name ?? '');
const dreh = (m, t, h) => { const [a, b, c, d, e, f] = m, x = a * t[4] + c * t[5] + e, y = b * t[4] + d * t[5] + f; return [a * t[0] + c * t[1], -(b * t[0] + d * t[1]), a * t[2] + c * t[3], -(b * t[2] + d * t[3]), x, h - y]; };
const leereSeiten = () => st.seiten.filter((s) => !s.ocr && s.zeilen.reduce((n, z) => n + z.t.length, 0) < 20);
function auswerten() { st.seiten.forEach((s) => { delete s._i; }); K.gliedere(st.seiten); st.such = K.suche(st.seiten); }

/* ---------- Scans und Fotos ---------- */
async function malbild(s, breite) {
  const c = el('canvas'); let g;
  if (s.bild) {
    const url = URL.createObjectURL(s.bild);
    try { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, breite * 1.35 / Math.max(i.naturalWidth, i.naturalHeight)); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height); }
    catch { throw new Error('Dieses Bildformat lässt sich hier nicht öffnen. Bitte als JPEG oder PNG auswählen.'); } finally { URL.revokeObjectURL(url); }
  } else {
    const pg = await s.d.doc.getPage(s.nr), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(breite / v1.width, breite * 1.5 / v1.height) });
    c.width = Math.round(v.width); c.height = Math.round(v.height); g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: g, viewport: v }).promise; pg.cleanup();
  }
  return c;
}
/** Schräg aufgenommene Seiten: Winkel suchen, bei dem die Textzeilen waagrecht liegen. */
function schraege(c) {
  const k = 900 / Math.max(c.width, c.height), b = Math.round(c.width * k), h = Math.round(c.height * k), q = el('canvas', { width: b, height: h }), g = q.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, b, h);
  const d = g.getImageData(0, 0, b, h).data, sum = new Float64Array((b + 1) * (h + 1)), l = (x, y) => d[(y * b + x) * 4 + 1];
  for (let y = 0; y < h; y++) for (let x = 0, z = 0; x < b; x++) { z += l(x, y); sum[(y + 1) * (b + 1) + x + 1] = sum[y * (b + 1) + x + 1] + z; }
  const px = [], r = 9; for (let y = r; y < h - r; y++) for (let x = r; x < b - r; x++) { const m = (sum[(y + r) * (b + 1) + x + r] - sum[(y - r) * (b + 1) + x + r] - sum[(y + r) * (b + 1) + x - r] + sum[(y - r) * (b + 1) + x - r]) / (4 * r * r); if (m > 90 && l(x, y) < m * 0.86) px.push(x - b / 2, y - h / 2); }
  if (px.length < 1500) return 0;
  const guete = (w) => { const s = Math.sin(w * Math.PI / 180), co = Math.cos(w * Math.PI / 180), z = new Float64Array(2600); for (let i = 0; i < px.length; i += 2) z[Math.round(px[i] * s + px[i + 1] * co) + 1300]++; let n = 0; for (let i = 1; i < 2600; i++) n += (z[i] - z[i - 1]) ** 2; return n; };
  let best = 0, max = guete(0) * 1.15; for (let w = -32; w <= 32; w += 1) { const n = guete(w); if (n > max) { max = n; best = w; } }
  if (best) for (let w = best - 0.8; w <= best + 0.8; w += 0.2) { const n = guete(w); if (n > max) { max = n; best = w; } }
  return Math.abs(best) < 1.5 ? 0 : best;
}
function drehe(c, w) {
  const a = w * Math.PI / 180, s = Math.abs(Math.sin(a)), co = Math.abs(Math.cos(a)), n = el('canvas', { width: Math.round(c.width * co + c.height * s), height: Math.round(c.height * co + c.width * s) }), g = n.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, n.width, n.height); g.translate(n.width / 2, n.height / 2); g.rotate(a); g.drawImage(c, -c.width / 2, -c.height / 2); c.width = 0; return n;
}
async function texterkennung(ich = ++lauf) {
  const ss = leereSeiten(); zeige('arbeit'); stand('Texterkennung wird geladen (rund 7 MB)'); let fehler = 0;
  const w = await ocr();
  for (const [n, s] of ss.entries()) {
    if (ich !== lauf) return; stand(`Texterkennung: Seite ${n + 1} von ${ss.length}`, n, ss.length);
    try {
      let c = await malbild(s, 1900); const w0 = s.bild ? schraege(c) : 0; if (w0) c = drehe(c, w0); s.schraeg = Math.abs(w0) > 10; const { data } = await w.recognize(c, { rotateAuto: true }, { text: true, blocks: true, imageColor: true });
      const zz = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
      s.zeilen = zz.filter((z) => z.confidence > 30 && /[\p{L}\p{N}]{2}/u.test(z.text)).map((z) => ({ t: K.putz(z.text), x: z.bbox.x0, y: z.bbox.y0, b: z.bbox.x1 - z.bbox.x0, h: (z.bbox.y1 - z.bbox.y0) * 1.05, g: z.rowAttributes?.rowHeight || (z.bbox.y1 - z.bbox.y0), f: 'ocr', sp: spalten(z) }));
      s.b = c.width; s.h = c.height; s.sicherheit = data.confidence; s.gerade = data.imageColor ? await (await fetch(data.imageColor)).blob().catch(() => null) : null; c.width = 0;
      s.ocr = true;
    } catch (e) { console.error(e); fehler++; s.ocr = true; s.fehler = e.message; if (ss.length === 1 && s.bild) throw e; }
  }
  if (ich !== lauf) return; auswerten(); if (fehler) melde(`${mz(fehler, 'Seite konnte', 'Seiten konnten')} nicht erkannt werden.`);
}
function spalten(z) { let n = 0; const w = z.words ?? []; for (let i = 1; i < w.length; i++) if (w[i].bbox.x0 - w[i - 1].bbox.x1 > (z.bbox.y1 - z.bbox.y0) * 1.8) n++; return n; }

/* ---------- KI ---------- */
(async () => {
  const c = window.claude; if (!c?.use) { kiWeg = 'nein'; return; }
  c.use('downloads').then((d) => { downloads = d; if (st && !$('ergebnis').hidden) zeichneAktionen(); }).catch(() => {});
  sample = await c.use('sample').catch(() => null); kiWeg = sample ? 'da' : 'nein'; if (st && !$('ergebnis').hidden) zeichneKi();
})();
const KI_TEXT = { rate_limited: 'Das Nutzungslimit deines Claude-Kontos ist erreicht. Bitte später weitermachen.', session_expired: 'Bitte neu bei Claude anmelden und noch einmal starten.', not_granted: 'Die KI wurde für diese App nicht erlaubt. Zum Erlauben die Seite neu laden.', sampling_disabled: 'Claude ist für dieses Konto nicht verfügbar.', refused: 'Claude hat diesen Teil nicht beantwortet.' };
async function kiLauf() {
  const pp = K.pakete(st.seiten).filter((p) => !st.kiFertig?.has(p.text)), ich = lauf, akt = st; abbruch = new AbortController(); const sig = abbruch.signal;
  akt.kiFertig ??= new Set(); akt.kiFehler = ''; let n = 0, halt = false; akt.kiStand = [0, pp.length]; zeichneKi();
  const einer = async () => {
    while (pp.length && !halt && ich === lauf) {
      const p = pp.shift();
      try {
        const r = await sample(K.frage(p), { signal: sig }), j = K.leseJson(r.text); if (!j) throw { code: 'invalid_json' };
        uebernimm(akt, j, p.datei); akt.kiFertig.add(p.text); if (r.truncated) akt.kiFehler = 'Eine Antwort war unvollständig. Die feste Suche zeigt diese Seiten trotzdem.';
      } catch (e) {
        if (e.code === 'cancelled') { halt = true; break; }
        akt.kiFehler = KI_TEXT[e.code] ?? 'Ein Teil konnte nicht ausgewertet werden. Noch einmal starten holt ihn nach.'; if (KI_TEXT[e.code] && e.code !== 'refused') { halt = true; abbruch?.abort(); break; } console.error(e);
      }
      if (ich !== lauf) return; akt.kiStand = [++n, akt.kiStand[1]]; zeichne();
    }
  };
  await Promise.all([einer(), einer()]); if (ich !== lauf) return; abbruch = null; akt.kiStand = null; zeichne();
}
function uebernimm(a, j, datei) { const r = K.pruefeAntwort(j, a.seiten, datei), da = new Set(a.ki.map((f) => f.k + f.seite + f.zitat + f.titel)); a.ki.push(...r.funde.filter((f) => !da.has(f.k + f.seite + f.zitat + f.titel))); a.verworfen += r.verworfen; return r; }

function zeichneKi() {
  const k = $('ki'); if (!st) return; const teile = K.pakete(st.seiten).length, offen = K.pakete(st.seiten).filter((p) => !st.kiFertig?.has(p.text)).length; k.replaceChildren();
  if (st.kiStand) { const [a, n] = st.kiStand; k.append(el('h2', {}, 'KI liest mit'), el('p', { role: 'status' }, `Teil ${Math.min(a + 1, n)} von ${n}. Das dauert meist ein bis drei Minuten.`), el('progress', { max: n, value: a }), el('div', { className: 'kn' }, el('button', { id: 'ki-stopp', on: () => abbruch?.abort() }, 'Anhalten'))); return; }
  const fertig = st.ki.length > 0 && !offen;
  k.append(el('h2', {}, fertig ? 'KI-Auswertung fertig' : 'Mit KI zusammenfassen'));
  if (st.kiFehler) k.append(el('p', { className: 'rot', role: 'alert' }, st.kiFehler));
  if (fertig) k.append(el('p', {}, `${mz(st.ki.length, 'Angabe', 'Angaben')} mit Beleg im Original${st.verworfen ? `, ${st.verworfen} ohne Beleg aussortiert` : ''}.`));
  else if (kiWeg === 'da') k.append(el('p', {}, `Claude fasst die Unterlagen in kurzen Aussagen zusammen. Jede wird mit dem Original verglichen, Erfundenes fliegt raus. Dafür geht der Text an Claude, über das eigene Konto (${mz(offen, 'Anfrage', 'Anfragen')}).`), el('div', { className: 'kn' }, el('button', { id: 'ki-start', className: 'haupt', on: kiLauf }, st.ki.length ? 'KI fortsetzen' : 'KI starten')));
  else k.append(el('p', {}, kiWeg === 'warten' ? 'Es wird geprüft, ob Claude hier verfügbar ist.' : frei() ? 'Fristen, Eignung, Unterlagen und Risiken unten wurden ohne KI gefunden, der Text bleibt auf diesem Gerät. Kurze Zusammenfassungen kann zusätzlich eine eigene KI liefern:' : 'Die direkte KI-Auswertung ist in dieser Ansicht nicht verfügbar. Sie braucht ein Claude-Konto und eine Einladung. Mit einer eigenen KI geht es so:'));
  if (!fertig) k.append(eigeneKi(teile));
}
let eigenNr = 0, eigenText = '';
function eigeneKi(teile) {
  const pp = K.pakete(st.seiten, 60000), nr = Math.min(eigenNr, pp.length - 1), feld = el('textarea', { id: 'ki-antwort', rows: 4, value: eigenText, placeholder: 'Antwort der KI hier einfügen' }), info = el('p', { role: 'status' });
  feld.oninput = () => { eigenText = feld.value; };
  const d = el('details', { id: 'eigen', open: kiWeg === 'nein' && (eigenNr > 0 || !!eigenText) }, el('summary', {}, 'Andere KI verwenden'),
    el('p', {}, `1. Auftrag kopieren und in ChatGPT, Claude, Copilot oder eine Büro-KI einfügen. Der Text der Unterlagen ist enthalten und geht an diesen Anbieter.${pp.length > 1 ? ` Die Unterlagen sind dafür in ${pp.length} Teile geteilt.` : ''}`),
    el('div', { className: 'kn' }, el('button', { id: 'eigen-kopie', on: (e) => kopiere(K.frage(pp[nr]), e.currentTarget) }, pp.length > 1 ? `Auftrag ${nr + 1} von ${pp.length} kopieren` : 'Auftrag kopieren')),
    el('label', { htmlFor: 'ki-antwort' }, '2. Antwort einfügen'), feld,
    el('div', { className: 'kn' }, el('button', { id: 'eigen-los', on: () => {
      const j = K.leseJson(feld.value); if (!j) { info.textContent = 'Darin ist keine lesbare Liste. Bitte die ganze Antwort kopieren.'; return; }
      const r = uebernimm(st, j, pp[nr].datei); if (!r.funde.length) { info.textContent = 'Keine Angabe davon steht so in den Unterlagen.'; return; }
      st.kiFertig ??= new Set(); const gel = (st.eigen ??= new Set()); for (const s of pp[nr].seiten) gel.add(s); for (const p of K.pakete(st.seiten)) if (p.seiten.every((s) => gel.has(s))) st.kiFertig.add(p.text); eigenText = ''; eigenNr = (nr + 1) % pp.length; zeichne(); melde(`${mz(r.funde.length, 'Angabe', 'Angaben')} übernommen${r.verworfen ? `, ${r.verworfen} ohne Beleg aussortiert` : ''}.`);
    } }, 'Prüfen und übernehmen')), info);
  return teile ? d : '';
}

/* ---------- Ergebnis ---------- */
const alleTermine = () => K.termine([...st.ki, ...st.such.funde]);
const beleg = (f) => el('button', { className: 'seite', title: 'Seite im Original öffnen', on: () => oeffne(f) }, `${st.dateien.length > 1 ? kurzname(f.datei) + ', ' : ''}S. ${f.seite}`);
const kurzname = (n) => n.length > 22 ? n.slice(0, 19) + '…' : n;
const passt = (f, q) => !q || `${f.titel} ${f.zitat ?? f.teile.map((t) => t.t).join(' ')}`.toLowerCase().includes(q);

function zeichne() {
  const tt = alleTermine(), mf = K.mehrfach(tt); st.tt = tt;
  $('titel').textContent = st.dateien.map((d) => d.name).join(', ');
  const ocrS = st.seiten.filter((s) => s.ocr && !s.fehler);
  $('kopfzeile').textContent = [mz(st.seiten.length, 'Seite', 'Seiten'), mz(tt.filter((t) => t.datum).length, 'Termin', 'Termine'), st.beispiel && 'erfundenes Beispiel', ocrS.length && `${ocrS.length} per Texterkennung`].filter(Boolean).join(' · ');
  // Nächste Frist
  const jetzt = K.heuteIso(), nf = tt.find((t) => t.datum >= jetzt && /^(?:Abgabe|Bewerbung|Rückfragen|Besichtigung|Kolloquium)/.test(t.name ?? '')) ?? tt.find((t) => t.datum >= jetzt), ab = tt.filter((t) => t.datum >= jetzt && t.name === 'Abgabe');
  const gross = (kopf, t) => el('div', {}, el('p', {}, kopf), el('b', {}, K.tageText(t.datum)[0]), el('p', {}, `${t.titel}, ${wt(t.datum)} ${de(t.datum)}${t.uhr ? `, ${t.uhr} Uhr` : ''}`));
  $('naechste').replaceChildren(...(nf ? [gross('Nächste Frist', nf), ab[0] && ab[0] !== nf && gross(ab.length > 1 ? 'Früheste Abgabe' : 'Abgabe', ab[0])].filter(Boolean) : [el('div', {}, el('b', {}, tt.some((t) => t.datum) ? 'Alle Fristen vorbei' : 'Kein Datum gefunden'), el('p', {}, tt.some((t) => t.datum) ? `Letzter Termin im Dokument: ${de(tt.filter((t) => t.datum).at(-1).datum)}` : 'In den Unterlagen steht kein vollständiges Datum.'))]));
  // Selbst nachsehen
  const pr = [];
  for (const m of mf) pr.push(el('li', {}, el('b', {}, `${m.tage.length} verschiedene Tage für „${m.name}“: `), ...m.tage.flatMap((t, i) => [i ? ', ' : '', de(t.datum) + ' ', beleg(t)]), '. Widerspruch oder mehrere Phasen?'));
  for (const t of tt.filter((x) => x.offen && x.quelle === 'suche')) pr.push(el('li', {}, el('b', {}, `${t.titel}: `), 'im Dokument steht noch kein Datum ', beleg(t)));
  for (const t of tt.filter((x) => x.datum && x.hinweis)) pr.push(el('li', {}, el('b', {}, `${t.titel}: `), t.hinweis + ' ', beleg(t)));
  const leer = leereSeiten(); if (leer.length) pr.push(el('li', {}, el('b', {}, `${mz(leer.length, 'Seite', 'Seiten')} ohne lesbaren Text`), ` (Scan, Plan oder Bild): Seite ${liste(leer.map((s) => s.nr))}. `, el('button', { id: 'ocr', on: async () => { try { await texterkennung(); } catch (e) { melde(e.message); } zeichne(); zeige('ergebnis'); } }, 'Text erkennen')));
  const schlecht = ocrS.filter((s) => s.sicherheit < 85 || s.schraeg || !s.zeilen.length); if (schlecht.length) pr.push(el('li', {}, el('b', {}, 'Schlecht lesbar: '), `Seite ${liste(schlecht.map((s) => s.nr))}. Hier kann Text fehlen. Ein Foto gerade von oben, das die Seite ganz ausfüllt, hilft.`));
  const fehlt = Object.keys(K.KATEGORIEN).filter((k) => !st.ki.some((f) => f.k === k) && !st.such.teile.some((f) => f.k === k) && !st.such.funde.some((f) => f.k === k)); if (fehlt.length) pr.push(el('li', {}, el('b', {}, 'Nichts gefunden zu: '), fehlt.map((k) => K.KATEGORIEN[k]).join(', ')));
  $('pruefen').hidden = !pr.length; $('prueflist').replaceChildren(...pr);
  zeichneKi(); zeichneListe(); zeichneAktionen(); merkeBald();
}
const liste = (nn) => { const a = []; for (const n of nn) { const l = a.at(-1); if (l && l[1] === n - 1) l[1] = n; else a.push([n, n]); } const t = a.slice(0, 12).map(([x, y]) => x === y ? x : `${x}–${y}`).join(', '); return a.length > 12 ? t + ' …' : t; };

function zeichneListe() {
  const q = $('suche').value.trim().toLowerCase(), ziel = $('listen'), nav = []; ziel.replaceChildren();
  for (const [k, name] of Object.entries(K.KATEGORIEN)) {
    const s = el('section', { id: 'k-' + k }); let n = 0;
    if (k === 'frist') {
      const tt = st.tt.filter((t) => passt(t, q)); n = tt.length;
      for (const t of tt) {
        const [rest, farbe] = t.datum ? K.tageText(t.datum) : [t.offen ? 'offen' : 'ohne Datum', 'gelb'];
        s.append(el('article', { className: 'termin' }, el('div', { className: 'tag' }, el('b', {}, t.datum ? de(t.datum) : t.uhr ? '' : '–'), t.uhr && el('span', {}, `${t.uhr} Uhr`), el('i', { className: farbe }, rest)),
          el('div', {}, el('h3', {}, t.titel), el('blockquote', {}, t.zitat), t.hinweis && el('p', { className: 'rot' }, t.hinweis), el('p', { className: 'belege' }, ...eindeutig(t.belege).map(beleg), t.datum && t.datum >= K.heuteIso() && el('a', { href: K.googleLink(t), target: '_blank', rel: 'noopener' }, 'Google Kalender')))));
      }
      const w = st.such.weitere.filter((f) => passt(f, q)); if (w.length) s.append(mehr(`${mz(w.length, 'weiteres Datum', 'weitere Daten')} ohne Frist`, w.map((f) => karte({ ...f, titel: de(f.datum) }))));
    } else {
      const ki = st.ki.filter((f) => f.k === k && passt(f, q)), kap = st.such.teile.filter((f) => f.k === k && passt(f, q)), lose = st.such.funde.filter((f) => f.k === k && passt(f, q)); n = ki.length + kap.length + lose.length;
      const box = k === 'unterlage'; s.append(...ki.map((f) => karte(f, box)));
      const kk = kap.map((f) => kapitel(f, box && !ki.length)); if (ki.length && kk.length) s.append(mehr(`${mz(kk.length, 'Abschnitt', 'Abschnitte')} im Wortlaut`, kk, !!q)); else s.append(...kk);
      const ll = lose.map((f) => karte(f)); if (ll.length > 3 && (ki.length || kk.length)) s.append(mehr(`${ll.length} weitere Textstellen`, ll, !!q)); else s.append(...ll);
    }
    if (!n) continue; s.prepend(el('h2', {}, name)); ziel.append(s); nav.push(el('a', { href: '#k-' + k, on: (e) => { e.preventDefault(); s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }, name.split(' und ')[0].replace('Abzugebende ', ''), el('span', {}, String(n))));
  }
  $('nav').replaceChildren(...nav); if (!nav.length) ziel.append(el('p', { className: 'leer' }, q ? `Keine Treffer für „${$('suche').value}“.` : 'In den Unterlagen wurde nichts Passendes gefunden.'));
}
const eindeutig = (bb) => bb.filter((b, i) => bb.findIndex((c) => c.seite === b.seite && c.datei === b.datei) === i);
const mehr = (t, kinder, auf = false) => el('details', { className: 'mehr', open: auf }, el('summary', {}, t), ...kinder);
function haken(f) { const id = `${f.datei}|${f.seite}|${f.titel}`, c = el('input', { type: 'checkbox', checked: erledigt.has(id), ariaLabel: 'Erledigt: ' + f.titel }); c.onchange = () => { if (c.checked) erledigt.add(id); else erledigt.delete(id); merkeBald(); }; return el('label', { className: 'haken' }, c); }
function karte(f, box) { const gleich = f.zitat.startsWith(f.titel.replace(/…$/, '')); return el('article', {}, box && haken(f), el('div', {}, el('h3', {}, gleich && f.quelle !== 'ki' ? f.zitat : f.titel), !gleich && f.zitat !== f.titel && el('blockquote', {}, f.zitat), f.hinweis && el('p', { className: 'rot' }, f.hinweis)), beleg(f)); }
function kapitel(f, box) {
  const voll = f.teile.map((t) => el('p', {}, t.t)), lang = f.teile.reduce((n, t) => n + t.t.length, 0) > 700; let txt = voll;
  if (lang) { let n = 0, i = 0; while (i < f.teile.length && n < 380) n += f.teile[i++].t.length; txt = [...voll.slice(0, i), ...(i < voll.length ? [mehr('Ganzen Abschnitt zeigen', voll.slice(i))] : [])]; }
  return el('article', { className: 'kapitel' }, box && haken(f), el('div', {}, el('h3', {}, f.titel), ...txt), beleg(f));
}

/* ---------- Mitnehmen ---------- */
const frei = () => !window.claude?.use;          // eigene Website oder offline
function zeichneAktionen() {
  const dl = downloads || frei(), zuk = st.tt.filter((t) => t.datum && t.datum >= K.heuteIso()).length;
  $('aktionen').replaceChildren(...[dl && el('button', { id: 'bericht', className: 'haupt', on: (e) => tu(e.currentTarget, bericht) }, 'Bericht als PDF'),
    dl && zuk && el('button', { id: 'ics', on: (e) => tu(e.currentTarget, () => speichere('Wettbewerb-Termine.ics', new Blob([K.kalender(st.tt)], { type: 'text/calendar' }))) }, 'Termine für den Kalender'),
    el('button', { id: 'kopie', className: dl ? '' : 'haupt', on: (e) => kopiere(alsText(), e.currentTarget) }, 'Ergebnis kopieren')].filter(Boolean));
}
async function tu(b, f) { b.disabled = true; try { await f(); } catch (e) { if (!/cancel|declin|denied/i.test(e?.code ?? '')) { console.error(e); melde('Speichern nicht möglich: ' + (e.message || 'abgebrochen')); } } b.disabled = false; }
async function speichere(filename, data) {
  if (downloads) return downloads.save({ filename, data });
  const datei = new File([data], filename, { type: data.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return; } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.name === 'NotAllowedError') { $('aktionen').append(el('button', { className: 'haupt', on: (k) => { k.currentTarget.remove(); navigator.share({ files: [datei] }).catch((f) => { if (f.name !== 'AbortError') try { lade(filename, data); } catch (x) { melde(x.message); } }); } }, `${filename.endsWith('.pdf') ? 'Bericht' : 'Kalenderdatei'} ist fertig: öffnen`)); return; }
    }
  }
  lade(filename, data);
}
const istApp = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches, istIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function lade(filename, data) {
  if (istApp() && istIos()) throw new Error('Das iPhone hat das Teilen nicht erlaubt. Bitte „Ergebnis kopieren“ verwenden.'); // a[download] hat in der App keinen Rückweg
  const a = el('a', { href: URL.createObjectURL(data), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
async function kopiere(t, b) { const alt = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Kopiert'; } catch { b.textContent = 'Kopieren nicht erlaubt'; } await schlaf(2500); if (b.isConnected) b.textContent = alt; }
function bloecke() {
  const b = [], o = (f) => `${st.dateien.length > 1 ? f.datei + ', ' : ''}Seite ${f.seite}`;
  for (const [k, name] of Object.entries(K.KATEGORIEN)) {
    const e = []; if (k === 'frist') for (const t of st.tt) e.push({ t: `${t.datum ? de(t.datum) : 'Ohne Datum'}${t.uhr ? `, ${t.uhr} Uhr` : ''}: ${t.titel}`, z: t.zitat, o: eindeutig(t.belege).map(o).join('; '), h: t.hinweis });
    else { const ki = st.ki.filter((f) => f.k === k); for (const f of ki) e.push({ t: f.titel, z: f.zitat, o: o(f), h: f.hinweis, c: k === 'unterlage' ? erledigt.has(`${f.datei}|${f.seite}|${f.titel}`) : null });
      if (!ki.length) for (const f of st.such.teile.filter((x) => x.k === k)) { const z = f.teile.map((t) => t.t).join('\n'); e.push({ t: f.titel, z: z.length > 900 ? z.slice(0, 900).replace(/\s\S*$/, '') + ' …' : z, o: o(f), c: k === 'unterlage' ? erledigt.has(`${f.datei}|${f.seite}|${f.titel}`) : null }); }
      for (const f of st.such.funde.filter((x) => x.k === k)) e.push({ t: '', z: f.zitat, o: o(f) }); }
    if (e.length) b.push({ name, e });
  }
  return b;
}
const HINWEIS = 'Automatische Auswertung. Ersetzt nicht das Lesen der Originalunterlagen und ist keine Rechtsberatung.';
const warnungen = () => [...$('prueflist').children].map((l) => [...l.childNodes].filter((n) => !(n.id === 'ocr')).map((n) => n.className === 'seite' ? `(${n.textContent})` : n.textContent).join('').trim());
const alsText = () => [`Wettbewerbs-Check: ${$('titel').textContent}`, $('kopfzeile').textContent, '', ...(warnungen().length ? ['SELBST NACHSEHEN', ...warnungen().map((w) => '- ' + w), ''] : []), ...bloecke().flatMap((b) => [b.name.toUpperCase(), ...b.e.map((e) => `- ${e.c ? '[erledigt] ' : ''}${e.t ? e.t + ' | ' : ''}${e.z} (${e.o})${e.h ? ' Achtung: ' + e.h : ''}`), '']), HINWEIS, 'Mlivo AI, mlivo-ai.at'].join('\n');

async function bericht() {
  const J = await jsPdf(), d = new J({ unit: 'mm', format: 'a4', compress: true }), logo = await logoBild(); let y = 32;
  const rein = (t) => String(t).normalize('NFC').replace(/[•▪■●○∙\uf0b7]/g, '-').replace(/[„“”]/g, '"').replace(/[‚‘’]/g, "'").replace(/…/g, '...').replace(/[^\n\x20-\x7e\u00a1-\u00ff€–—]/g, ' ');
  const platz = (h) => { if (y + h > 276) { d.addPage(); y = 32; } };
  const satz = (t, { g = 10, f = 'normal', x = 18, b = 174, c = '#0e0e0e', n = 1.5 } = {}) => { d.setFont('helvetica', f).setFontSize(g); for (const z of d.splitTextToSize(rein(t), b)) { platz(g * 0.45); d.setFont('helvetica', f).setFontSize(g).setTextColor(c).text(z, x, y); y += g * 0.45; } y += n; };
  satz('Wettbewerbs-Check', { g: 20, f: 'bold', n: 2 }); satz($('titel').textContent, { g: 12, f: 'bold' }); satz(`${$('kopfzeile').textContent} · erstellt am ${de(K.heuteIso())}`, { c: '#4a4744', n: 4 });
  const ww = warnungen(); if (ww.length) { satz('Selbst nachsehen', { g: 13, f: 'bold', c: '#b93b0a' }); ww.forEach((w) => satz('- ' + w)); y += 4; }
  for (const b of bloecke()) {
    platz(22); satz(b.name, { g: 14, f: 'bold', c: '#b93b0a', n: 2 });
    for (const e of b.e) { platz(14); if (e.c !== null && e.c !== undefined) { d.setDrawColor('#0e0e0e').rect(18, y - 3.1, 3.4, 3.4); if (e.c) d.line(18.5, y - 1.5, 19.5, y - 0.3).line(19.5, y - 0.3, 21, y - 2.8); } const x = e.c == null ? 18 : 24, w = 192 - x; if (e.t) satz(e.t, { f: 'bold', x, b: w, n: 0.4 }); satz(e.z, { x, b: w, n: 0.4, c: '#333333' }); if (e.h) satz(e.h, { x, b: w, n: 0.4, c: '#a02c05' }); satz(e.o, { g: 9, x, b: w, c: '#4a4744', n: 3 }); }
    y += 3;
  }
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.addImage(logo, 'PNG', 156, 10, 36.1, 9); d.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#4a4744').text(HINWEIS, 18, 288).text(`${i} / ${n}`, 192, 288, { align: 'right' }); }
  await speichere('Wettbewerbs-Check.pdf', d.output('blob'));
}
async function logoBild() { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent($('logo').innerHTML.trim()); await i.decode(); const c = el('canvas', { width: 964, height: 240 }); c.getContext('2d').drawImage(i, 0, 0, 964, 240); return c.toDataURL('image/png'); }

/* ---------- Original ansehen ---------- */
let blick = null, malt = 0;
async function oeffne(f) {
  blick = { s: st.seiten.find((s) => s.datei === f.datei && s.nr === f.seite), f }; const dl = $('blatt'); if (!dl.open) { dl.showModal(); document.documentElement.style.overflow = 'hidden'; } await male();
}
async function male() {
  const { s, f } = blick, ich = ++malt, i = st.seiten.indexOf(s), fl = $('flaeche'); $('blatt-titel').textContent = `Seite ${s.nr}${s.d.doc ? ` von ${s.d.doc.numPages}` : ''}`; $('vor').disabled = !st.seiten[i - 1]; $('nach').disabled = !st.seiten[i + 1]; $('blatt-info').textContent = 'Seite wird geladen';
  try {
    const c = s.gerade ? await malbild({ bild: s.gerade }, 1900) : await malbild(s, Math.min(1900, Math.max(1100, innerWidth * Math.min(2, devicePixelRatio || 1)))); if (ich !== malt) return;
    fl.replaceChildren(c); $('blatt-info').textContent = '';
    if (f && f.datei === s.datei && s.zeilen.length) {
      let erst = null; const bb = f.teile ? [{ seite: f.seite, von: f.von, bis: f.bis }, ...f.teile] : [f];
      for (const b of bb) if (b.seite === s.nr) for (const z of s.zeilen.slice(b.von, b.bis + 1)) { const m = el('mark'); m.style.cssText = `left:${(z.x / s.b * 100 - 0.6).toFixed(2)}%;top:${(z.y / s.h * 100 - 0.1).toFixed(2)}%;width:${(z.b / s.b * 100 + 1.2).toFixed(2)}%;height:${(z.h / s.h * 100 + 0.2).toFixed(2)}%`; fl.append(m); erst ??= m; }
      if (erst) { const r = $('rahmen'); r.scrollTop = Math.max(0, erst.offsetTop - r.clientHeight / 3); } else $('rahmen').scrollTop = 0;
    } else $('rahmen').scrollTop = 0;
  } catch (e) { if (ich === malt) { console.error(e); $('blatt-info').textContent = 'Diese Seite lässt sich nicht anzeigen.'; fl.replaceChildren(); } }
}
function blaettere(n) { const s = st.seiten[st.seiten.indexOf(blick.s) + n]; if (s) { blick.s = s; male(); } }
$('blatt').addEventListener('close', () => { document.documentElement.style.overflow = ''; $('flaeche').replaceChildren(); malt++; });
$('blatt').addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') blaettere(-1); if (e.key === 'ArrowRight') blaettere(1); });
$('zu').onclick = () => $('blatt').close(); $('vor').onclick = () => blaettere(-1); $('nach').onclick = () => blaettere(1);
$('gross').onclick = () => { const g = $('flaeche').classList.toggle('gross'); $('gross').textContent = g ? 'Kleiner' : 'Größer'; };

/* ---------- App auf eigener Website: letzte Prüfung, offline, Home-Bildschirm ---------- */
const lager = (tun) => new Promise((ok, nein) => { const o = indexedDB.open('wettbewerbs-check', 1); o.onupgradeneeded = () => o.result.createObjectStore('p'); o.onerror = () => nein(o.error); o.onsuccess = () => { const x = o.result.transaction('p', 'readwrite'), a = tun(x.objectStore('p')); x.oncomplete = () => { o.result.close(); ok(a?.result); }; x.onerror = x.onabort = () => { o.result.close(); nein(x.error); }; }; });
let merkUhr; const merkeBald = () => { clearTimeout(merkUhr); merkUhr = setTimeout(merke, 800); };
async function merke() {
  clearTimeout(merkUhr); const a = st; if (!frei() || !a?.such || a.beispiel) return;
  try {
    a.roh ??= await Promise.all(a.quellen.map(async (f) => ({ name: f.name, type: f.type, b: await f.arrayBuffer() })));
    const ocrS = a.seiten.filter((s) => s.ocr).map(({ datei, nr, zeilen, b, h, sicherheit, schraeg, fehler, gerade }) => ({ datei, nr, zeilen, b, h, sicherheit, schraeg, fehler, gerade, ocr: true }));
    for (const s of ocrS) if (s.gerade) s.gerade = { type: s.gerade.type, b: await s.gerade.arrayBuffer() };
    await lager((p) => p.put({ wann: Date.now(), titel: a.dateien.map((d) => d.name).join(', '), dateien: a.roh, ocr: ocrS, ki: a.ki, verworfen: a.verworfen, kiFertig: [...(a.kiFertig ?? [])], erledigt: [...erledigt] }, 'letzte'));
  } catch (e) { console.warn('Nicht gemerkt', e); }
}
async function zeigeLetzte() {
  const z = $('letzte'); z.hidden = true; if (!frei()) return; const g = await lager((p) => p.get('letzte')).catch(() => null); if (!g) return;
  z.replaceChildren(el('h2', {}, 'Letzte Prüfung'), el('p', {}, `${g.titel}, ${new Date(g.wann).toLocaleDateString('de-AT')}. Nur auf diesem Gerät gespeichert.`), el('div', { className: 'kn' },
    el('button', { id: 'weiter', on: () => { for (const s of g.ocr) if (s.gerade) s.gerade = new Blob([s.gerade.b], { type: s.gerade.type }); lies(g.dateien.map((d) => new File([d.b], d.name, { type: d.type })), false, g); } }, 'Weitermachen'),
    el('button', { id: 'vergiss', on: async () => { await lager((p) => p.delete('letzte')).catch(() => {}); z.hidden = true; } }, 'Vom Gerät löschen')));
  z.hidden = false;
}
async function alsApp() {
  if (!frei() || !document.querySelector('link[rel=manifest]')) return;
  const app = istApp();
  if (!app && istIos()) $('einrichten').hidden = false;
  if (!app) addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); const b = $('einbau'); b.hidden = false; b.onclick = () => { e.prompt(); b.hidden = true; }; });
  if ('serviceWorker' in navigator) try { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; $('offline').hidden = false; } catch (e) { console.warn('Offline nicht verfügbar', e); }
}
zeigeLetzte(); alsApp();

/* ---------- Start ---------- */
$('datei').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; lies(f); };
$('beispiel').onclick = async () => { try { const J = await jsPdf(), { beispielPdf } = await import('./beispiel.js'); await lies([new File([beispielPdf(J)], 'Beispiel-Auslobung.pdf', { type: 'application/pdf' })], true); } catch (e) { melde(e.message); } };
$('stopp').onclick = () => { lauf++; zeige(st?.such ? 'ergebnis' : 'start'); if (st?.such) zeichne(); };
$('neu').onclick = async () => { await merke(); lauf++; abbruch?.abort(); for (const d of st?.dateien ?? []) d.doc?.loadingTask?.destroy?.(); st = null; eigenNr = 0; eigenText = ''; $('suche').value = ''; melde(); zeige('start'); zeigeLetzte(); scrollTo(0, 0); };
let warte; $('suche').oninput = () => { clearTimeout(warte); warte = setTimeout(zeichneListe, 180); };
for (const n of ['dragover', 'drop']) addEventListener(n, (e) => { e.preventDefault(); if (n === 'drop' && $('arbeit').hidden) { const f = [...(e.dataTransfer?.files ?? [])]; if (f.length) lies(f); } });
document.documentElement.dataset.bereit = '1';
