"""Exporta uma coleção do Anki para o pacote de migração do app (bundle.zip).

Uso: python export_bundle.py <collection.anki2> <collection.media/> <saida.zip>
"""
import html
import json
import math
import os
import re
import shutil
import sys
import tempfile
import time
import zipfile

from anki.collection import Collection

STATE = {0: "new", 1: "learning", 2: "review", 3: "relearning"}
REVLOG_KIND = {0: "learn", 1: "review", 2: "relearn", 3: "filtered", 4: "manual", 5: "manual"}
IO_FIELDS = ["Oclusão", "Imagem", "Cabeçalho", "Verso Extra", "Comentário"]
IO_FIELDS_EN = ["Occlusion", "Image", "Header", "Back Extra", "Comments"]
COMMENT_NAMES = {"comentario", "comentário", "comments"}
LINK_NAMES = {"link", "links", "url", "questão", "questao", "link da questão", "link da questao", "fonte"}
URL_RE = re.compile(r"https?://[^\s\"'<>]+")


def find_link(raw, link_idx):
    """Link da questão: campo próprio (Link/Questão/Fonte) ou o primeiro link da Medway em qualquer campo."""
    if link_idx is not None and link_idx < len(raw):
        m = URL_RE.search(raw[link_idx])
        if m:
            return html.unescape(m.group(0))
    for f in raw:
        for m in URL_RE.finditer(f):
            if "medway.com.br" in m.group(0):
                return html.unescape(m.group(0))
    return ""
FSRS6_DEFAULT = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614,
                 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]
DESIRED_RETENTION = 0.9


def fsrs_setup(col) -> dict[int, tuple[float, float]]:
    """Calcula os parâmetros FSRS pessoais pelo próprio Anki, grava nos presets e devolve o estado de memória por card."""
    try:
        params = list(col._backend.compute_fsrs_params(search="", current_params=[], ignore_revlogs_before_ms=0,
                                                       num_of_relearning_steps=1, health_check=False).params)
    except Exception:
        params = []
    if len(params) != 21:
        params = FSRS6_DEFAULT
    for conf in col.decks.all_config():
        conf["fsrsParams6"] = params
        conf["desiredRetention"] = DESIRED_RETENTION
        col.decks.update_config(conf)
    memory = {}
    for (cid,) in col.db.all("select id from cards where type != 0"):
        try:
            m = col._backend.compute_memory_state(cid)
            if m.HasField("state"):
                memory[cid] = (m.state.stability, m.state.difficulty)
        except Exception:
            pass
    return {"params": params, "memory": memory}


def study_day(epoch_ms: int, offset_min: int, rollover: int) -> int:
    """Mesma definição de src/core/days.ts (offset_min = getTimezoneOffset, UTC-3 → 180)."""
    local = epoch_ms - offset_min * 60_000
    return math.floor((local - rollover * 3_600_000) / 86_400_000)


def classify(nt: dict) -> tuple[str, list[int], int | None]:
    """Retorna (kind, ordem dos campos, índice do campo extra na nova ordem)."""
    names = [f["name"] for f in nt["flds"]]
    lower = nt["name"].lower()
    if "oclus" in lower or "occlusion" in lower:
        ref = IO_FIELDS if names[0] == "Oclusão" else IO_FIELDS_EN
        order = [names.index(n) if n in names else -1 for n in ref]
        return "image-occlusion", order, 3
    order = list(range(len(names)))
    if nt["type"] == 1:  # cloze
        extra = next((i for i, n in enumerate(names) if n.lower() in ("verso extra", "back extra")), None)
        return "cloze", order, extra
    return "basic", order, None


def export_bundle(col_path: str, media_dir: str, out_zip: str, now_ms: int | None = None) -> dict:
    now_ms = now_ms or int(time.time() * 1000)
    # Trabalha numa cópia: a coleção original nunca é alterada.
    work = tempfile.mkdtemp(prefix="export_anki_")
    for suffix in ("", "-wal"):
        if os.path.exists(col_path + suffix):
            shutil.copy2(col_path + suffix, os.path.join(work, "collection.anki2" + suffix))
    col = Collection(os.path.join(work, "collection.anki2"))
    try:
        # Esvazia os baralhos filtrados: o próprio Anki devolve cada card ao baralho de origem com o vencimento certo.
        for d in col.decks.all():
            if d.get("dyn"):
                col.sched.empty_filtered_deck(d["id"])
        # Enterrados voltam no dia seguinte no Anki; no app, começam desenterrados.
        col.db.execute("update cards set queue = type where queue in (-2, -3)")
        fsrs = fsrs_setup(col)
        last_review = dict(col.db.all("select cid, max(id) from revlog where ease between 1 and 4 group by cid"))
        offset_min = int(col.get_config("localOffset", 180) or 180)
        rollover = int(col.get_config("rollover", 4) or 4)
        my_today = study_day(now_ms, offset_min, rollover)
        anki_today = col.sched.today
        day_shift = my_today - anki_today

        notetypes, nt_info = [], {}
        for nt in col.models.all():
            kind, order, extra = classify(nt)
            names = [f["name"] for f in nt["flds"]]
            new_names = [names[i] if i >= 0 else "" for i in order]
            comment_idx = next((i for i, n in enumerate(names) if n.lower() in COMMENT_NAMES), None)
            link_idx = next((i for i, n in enumerate(names) if n.lower() in LINK_NAMES), None)
            nt_info[nt["id"]] = (order, comment_idx, link_idx)
            entry = {"id": str(nt["id"]), "name": nt["name"], "kind": kind, "fieldNames": new_names,
                     "templates": [{"name": t["name"], "front": t["qfmt"], "back": t["afmt"]} for t in nt["tmpls"]], "css": nt["css"]}
            if extra is not None:
                entry["extraFieldIndex"] = extra
            notetypes.append(entry)

        notes = []
        for nid, mid, flds, tags, mod in col.db.all("select id, mid, flds, tags, mod from notes"):
            raw = flds.split("\x1f")
            order, comment_idx, link_idx = nt_info[mid]
            tag_list = tags.split()
            notes.append({"id": str(nid), "notetypeId": str(mid), "fields": [raw[i] if 0 <= i < len(raw) else "" for i in order],
                          "tags": tag_list, "claudeSeal": any(t.lower() == "claude" for t in tag_list),
                          "comment": raw[comment_idx].strip() if comment_idx is not None and comment_idx < len(raw) else "",
                          "mtime": mod * 1000, "link": find_link(raw, link_idx)})

        dyn_ids = {d["id"] for d in col.decks.all() if d.get("dyn")}
        deck_conf_ids = {}
        decks = []
        for d in col.decks.all():
            if d.get("dyn"):
                continue
            deck_conf_ids[d["id"]] = d.get("conf", 1)
            decks.append({"id": str(d["id"]), "name": d["name"], "configId": str(d.get("conf", 1))})

        cards = []
        for (cid, nid, did, ord_, mod, typ, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags) in col.db.all(
                "select id, nid, did, ord, mod, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags from cards"):
            home = odid if odid else did
            eff_due = odue if odid and odue else due
            state = STATE.get(typ, "new")
            conf = col.decks.config_dict_for_deck_id(home)
            steps = conf["lapse"]["delays"] if state == "relearning" else conf["new"]["delays"]
            remaining = left % 1000 if left else 0
            card = {"id": str(cid), "noteId": str(nid), "ord": ord_, "deckId": str(home), "state": state,
                    "suspended": queue == -1, "buried": queue in (-2, -3),
                    "dueDay": None, "dueAt": None, "newPosition": None,
                    "ivl": ivl, "ease": factor or int(conf["new"]["initialFactor"]), "reps": reps, "lapses": lapses,
                    "stepIndex": max(0, len(steps) - remaining) if state in ("learning", "relearning") else 0,
                    "flag": flags & 7, "mtime": mod * 1000,
                    "stability": None, "difficulty": None, "lastReview": None}
            if state != "new":
                mem = fsrs["memory"].get(cid)
                if mem:
                    card["stability"], card["difficulty"] = round(mem[0], 4), round(mem[1], 4)
                card["lastReview"] = last_review.get(cid)
            if state == "new":
                card["newPosition"] = eff_due
            elif state == "review":
                card["dueDay"] = eff_due + day_shift
            else:
                if eff_due > 1_000_000_000:  # learning intradiário: epoch em segundos
                    card["dueAt"] = eff_due * 1000
                else:  # learning entre dias: número do dia do Anki
                    day = eff_due + day_shift
                    card["dueAt"] = (day * 86_400_000) + rollover * 3_600_000 + offset_min * 60_000
            cards.append(card)

        configs = []
        for c in col.decks.all_config():
            configs.append({"id": str(c["id"]), "learnSteps": list(c["new"]["delays"]), "relearnSteps": list(c["lapse"]["delays"]),
                            "newPerDay": c["new"]["perDay"], "reviewsPerDay": c["rev"]["perDay"],
                            "graduatingIvl": c["new"]["ints"][0], "easyIvl": c["new"]["ints"][1],
                            "startingEase": c["new"]["initialFactor"] / 1000, "easyBonus": c["rev"]["ease4"],
                            "hardFactor": c["rev"].get("hardFactor", 1.2), "ivlFactor": c["rev"]["ivlFct"], "maxIvl": c["rev"]["maxIvl"],
                            "lapseMult": c["lapse"]["mult"], "minLapseIvl": c["lapse"]["minInt"], "leechThreshold": c["lapse"]["leechFails"],
                            "fsrsParams": fsrs["params"], "desiredRetention": DESIRED_RETENTION})

        revlog = [{"id": rid, "cardId": str(cid), "ease": ease, "ivl": ivl, "lastIvl": last, "ease_factor": factor,
                   "timeMs": t, "kind": REVLOG_KIND.get(typ, "manual")}
                  for rid, cid, ease, ivl, last, factor, t, typ in
                  col.db.all("select id, cid, ease, ivl, lastIvl, factor, time, type from revlog") if ease in (1, 2, 3, 4)]

        used_deck_ids = {c["deckId"] for c in cards}
        decks = [d for d in decks if not (d["id"] == "1" and d["id"] not in used_deck_ids)]
        assert not (used_deck_ids & {str(i) for i in dyn_ids})

        bundle = {"version": 1, "exportedAt": now_ms, "rolloverHour": rollover, "notetypes": notetypes, "notes": notes,
                  "cards": cards, "decks": decks, "deckConfigs": configs, "revlog": revlog}
    finally:
        col.close()
        shutil.rmtree(work, ignore_errors=True)

    media_files = sorted(f for f in os.listdir(media_dir) if os.path.isfile(os.path.join(media_dir, f))) if os.path.isdir(media_dir) else []
    with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("collection.json", json.dumps(bundle, ensure_ascii=False))
        for f in media_files:
            z.write(os.path.join(media_dir, f), "media/" + f)
    return {"cards": len(cards), "notes": len(notes), "revlog": len(revlog), "media": len(media_files)}


if __name__ == "__main__":
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    print(export_bundle(sys.argv[1], sys.argv[2], sys.argv[3]))
