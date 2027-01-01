// Erfundene Auslobung für das Beispiel. Enthält absichtlich einen Widerspruch beim Abgabetermin.
import { heuteIso } from './kern.js';
const in_ = (n) => { const d = new Date(heuteIso() + 'T12:00'); d.setDate(d.getDate() + n); return d; };
const kurz = (d) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
export function beispielPdf(jsPDF) {
  const t = { besuch: kurz(in_(6)), fragen: kurz(in_(12)), antwort: kurz(in_(19)), abgabe: kurz(in_(47)), falsch: kurz(in_(54)), jury: kurz(in_(75)) };
  const seiten = [
    [['t', 'Neubau Volksschule Musterdorf'], ['p', 'Offener, einstufiger Realisierungswettbewerb. Beispiel, frei erfunden.'],
      ['h', '1. Termine'], ['z', 'Verpflichtende Besichtigung', `${t.besuch}, 9:00 Uhr`], ['z', 'Schriftliche Rückfragen bis', t.fragen], ['z', 'Beantwortung der Rückfragen', t.antwort], ['z', 'Abgabe der Wettbewerbsarbeiten', `${t.abgabe}, 14:00 Uhr`], ['z', 'Sitzung des Preisgerichts', t.jury],
      ['h', '2. Teilnahmeberechtigung'], ['p', 'Teilnahmeberechtigt sind Architektinnen und Architekten mit aufrechter Befugnis.'], ['p', 'Nachzuweisen ist ein Schulbau-Referenzprojekt mit mindestens 2 Mio. Euro Baukosten.'], ['p', 'Bietergemeinschaften sind zulässig. Ein bevollmächtigtes Mitglied ist zu nennen.']],
    [['h', '3. Einzureichende Unterlagen'], ['p', '• Lageplan im Maßstab 1:500'], ['p', '• Grundrisse, Ansichten und Schnitte im Maßstab 1:200'], ['p', '• Einsatzmodell im Maßstab 1:500'], ['p', '• Erläuterungsbericht, höchstens 4 Seiten A4'], ['p', '• Verfassererklärung im verschlossenen Umschlag'],
      ['h', '4. Abgabe der Wettbewerbsarbeiten'], ['p', `Die Wettbewerbsarbeiten sind bis ${t.falsch}, 14:00 Uhr beim Gemeindeamt einzureichen.`], ['p', 'Verspätet eingelangte Arbeiten werden vom Preisgericht ausgeschieden.'],
      ['h', '5. Beurteilungskriterien'], ['p', '• Städtebau und Architektur: 40 %'], ['p', '• Funktionalität und Pädagogik: 35 %'], ['p', '• Wirtschaftlichkeit und Energie: 25 %']],
    [['h', '6. Preisgelder'], ['p', '1. Preis: 18.000 Euro'], ['p', '2. Preis: 11.000 Euro'], ['p', '3. Preis: 7.000 Euro'],
      ['h', '7. Weitere Bearbeitung'], ['p', 'Die Ausloberin beabsichtigt, das Siegerprojekt mit Vorentwurf, Entwurf und Einreichplanung zu beauftragen. Die künstlerische Oberleitung ist als Option anzubieten.'],
      ['h', '8. Vertragliche Bestimmungen'], ['p', 'Bei Überschreitung der Planungstermine gilt eine Pönale von 500 Euro je Kalendertag.'], ['p', 'Mit der Zahlung gehen sämtliche Verwertungsrechte auf die Ausloberin über.'], ['p', 'Nachzuweisen ist eine Berufshaftpflichtversicherung mit einer Deckungssumme von 1,5 Mio. Euro.']],
  ];
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  seiten.forEach((s, i) => {
    if (i) d.addPage(); let y = 30;
    for (const [a, x, r] of s) {
      d.setFont('helvetica', a === 'p' || a === 'z' ? 'normal' : 'bold').setFontSize(a === 't' ? 20 : a === 'h' ? 13 : 11);
      if (a === 'h') y += 7; const zz = d.splitTextToSize(x, 165); d.text(zz, 22, y); if (r) d.text(r, 115, y); y += zz.length * 5 + (a === 't' ? 8 : 3.5);
    }
    d.setFont('helvetica', 'normal').setFontSize(9).text(`Seite ${i + 1} von 3`, 165, 285);
  });
  return new Uint8Array(d.output('arraybuffer'));
}
