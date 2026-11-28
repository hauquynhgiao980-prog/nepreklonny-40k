/* «Непреклонный» 3.6.9 — общее дело героев «7714-В · Седьмой шпиль» в манифесте особого груза.
   Во всех журналах мира ищет страницу манифеста (строки «Ед. 1–4: осуждённые…») и дописывает номер дела
   и строку о ходатайстве проповедника Варта. Уже исправленные страницы пропускает. Ничего не удаляет. */
export default async function ({ log }) {
  const R = [
    ["Ед. 1–4: осуждённые. Передаются", "Ед. 1–4: осуждённые по делу 7714-В. Передаются"],
    ["Ед. 5: псайкер, не классифицирован. Передаётся", "Ед. 5: псайкер, не классифицирован, дело 7714-В. Передаётся"],
  ];
  const PETITION = "<p>Ед. 1–5 приняты на борт по ходатайству младшего проповедника И. Варта. Основание: пастырское попечение.</p>";
  let pages = 0;
  for (const je of game.journal) {
    const upd = [];
    for (const p of je.pages) {
      let t = p.text?.content ?? "";
      if (!t.includes(R[0][0]) && !t.includes(R[1][0])) continue;
      for (const [a, b] of R) t = t.replace(a, b);
      if (!t.includes("Ед. 1–5 приняты на борт")) {
        const i = t.indexOf("Ед. 5: псайкер");
        const end = i >= 0 ? t.indexOf("</p>", i) : -1;
        if (end >= 0) t = t.slice(0, end + 4) + "\n" + PETITION + t.slice(end + 4);
      }
      if (t !== p.text.content) upd.push({ _id: p.id, "text.content": t });
    }
    if (upd.length) { await je.updateEmbeddedDocuments("JournalEntryPage", upd); pages += upd.length; log(`«${je.name}»: страниц исправлено ${upd.length}`); }
  }
  log(pages ? `манифест: дело 7714-В вписано (${pages})` : "манифест уже с делом 7714-В или не найден");
  ui.notifications.info("Дело 7714-В: манифест обновлён. Игрокам — F5.");
  return { pages };
}
