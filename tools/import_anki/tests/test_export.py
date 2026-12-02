import json, os, subprocess, sys, zipfile
from pathlib import Path

import pytest
from anki.collection import Collection

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
from export_bundle import export_bundle  # noqa: E402


@pytest.fixture
def collection(tmp_path):
    col = Collection(str(tmp_path / "collection.anki2"))
    media = Path(col.media.dir())
    (media / "exame 1%.png").write_bytes(b"\x89PNG fake")
    deck_go = col.decks.id("Cards do Sucesso::3 GO")

    cloze_nt = col.models.by_name("Cloze")
    n1 = col.new_note(cloze_nt)
    n1["Text"] = 'Pós-parto {{c1::baby blues}} <img src="exame 1%.png">'
    n1.tags = ["Claude", "GO::Obstetrícia::Puerpério"]
    col.add_note(n1, deck_go)

    basic = col.models.by_name("Basic")
    n2 = col.new_note(basic)
    n2["Front"], n2["Back"] = "P?", 'R. <a href="https://app.medway.com.br/exam/59/questions?a=1&amp;question=34">questão</a>'
    col.add_note(n2, deck_go)
    c2 = n2.cards()[0]
    c2.type = c2.queue = 2
    c2.ivl, c2.factor, c2.due = 10, 2500, col.sched.today + 5
    col.update_card(c2)

    did = col.decks.new_filtered("Sprint")
    fdeck = col.sched.get_or_create_filtered_deck(did)
    fdeck.config.search_terms[0].search = "is:review"
    col.sched.add_or_update_filtered_deck(fdeck)

    n3 = col.new_note(basic)
    n3["Front"], n3["Back"] = "Enterrado?", "Volta amanhã."
    col.add_note(n3, deck_go)
    col.sched.bury_cards([n3.cards()[0].id])

    n4 = col.new_note(basic)
    n4["Front"], n4["Back"] = "Aprendendo no filtrado", "x"
    col.add_note(n4, deck_go)
    did2 = col.decks.new_filtered("Sprint novos")
    f2 = col.sched.get_or_create_filtered_deck(did2)
    f2.config.search_terms[0].search = "Aprendendo"
    col.sched.add_or_update_filtered_deck(f2)
    c4 = col.get_card(n4.cards()[0].id)
    c4.start_timer()
    col.sched.answerCard(c4, 3)

    c1 = n1.cards()[0]
    card1 = col.get_card(c1.id)
    card1.start_timer()
    col.sched.answerCard(card1, 3)
    assert col.get_card(c2.id).odid == deck_go  # está no filtrado
    ids = (c2.id, n3.cards()[0].id, n4.cards()[0].id)
    col.close()
    return (tmp_path / "collection.anki2", media, *ids)


def load(zip_path):
    with zipfile.ZipFile(zip_path) as z:
        return json.loads(z.read("collection.json")), z.namelist()


def test_export_converte_selo_filtrado_e_midia(collection, tmp_path):
    col_path, media, review_id, buried_id, learn_id = collection
    out = tmp_path / "bundle.zip"
    export_bundle(str(col_path), str(media), str(out))
    data, names = load(out)
    notes = {n["fields"][0]: n for n in data["notes"]}
    cloze = next(n for k, n in notes.items() if "baby blues" in k)
    assert cloze["claudeSeal"] is True
    assert "media/exame 1%.png" in names
    rc = next(c for c in data["cards"] if c["id"] == str(review_id))
    go = next(d for d in data["decks"] if d["name"] == "Cards do Sucesso::3 GO")
    assert rc["deckId"] == go["id"]
    assert rc["state"] == "review" and rc["ivl"] == 10
    assert all(d["name"] != "Sprint" for d in data["decks"])
    nt = next(t for t in data["notetypes"] if t["name"] == "Cloze")
    assert nt["kind"] == "cloze"
    assert data["deckConfigs"][0]["learnSteps"] == [1, 10]
    assert notes["P?"]["link"] == "https://app.medway.com.br/exam/59/questions?a=1&question=34"
    assert cloze["link"] == ""


def test_verify_ok(collection, tmp_path):
    col_path, media, *_ = collection
    out = tmp_path / "bundle.zip"
    export_bundle(str(col_path), str(media), str(out))
    r = subprocess.run([sys.executable, str(HERE / "verify.py"), str(col_path), str(out)], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "OK" in r.stdout


def test_enterrado_volta_e_aprendendo_do_filtrado_volta_para_casa(collection, tmp_path):
    col_path, media, review_id, buried_id, learn_id = collection
    out = tmp_path / "bundle.zip"
    export_bundle(str(col_path), str(media), str(out))
    data, _ = load(out)
    cards = {c["id"]: c for c in data["cards"]}
    assert cards[str(buried_id)]["buried"] is False
    go = next(d for d in data["decks"] if d["name"] == "Cards do Sucesso::3 GO")
    lc = cards[str(learn_id)]
    assert lc["deckId"] == go["id"]
    assert lc["state"] == "learning" and lc["dueAt"] is not None


def test_export_nao_altera_a_colecao_original(collection, tmp_path):
    col_path, media, *_ = collection
    before = col_path.read_bytes()
    export_bundle(str(col_path), str(media), str(tmp_path / "b.zip"))
    assert col_path.read_bytes() == before


def test_exporta_parametros_e_memoria(collection, tmp_path):
    col_path, media, review_id, buried_id, learn_id = collection
    out = tmp_path / "bundle.zip"
    export_bundle(str(col_path), str(media), str(out))
    data, _ = load(out)
    cfg = data["deckConfigs"][0]
    assert len(cfg["fsrsParams"]) == 21 and cfg["desiredRetention"] == 0.9
    revlog_by_card = {}
    for r in data["revlog"]:
        revlog_by_card[r["cardId"]] = max(revlog_by_card.get(r["cardId"], 0), r["id"])
    learned = next(c for c in data["cards"] if c["id"] == str(learn_id))
    assert learned["stability"] > 0 and 1 <= learned["difficulty"] <= 10
    assert learned["lastReview"] == revlog_by_card[str(learn_id)]
    new_card = next(c for c in data["cards"] if c["state"] == "new")
    assert new_card["stability"] is None and new_card["difficulty"] is None and new_card["lastReview"] is None
