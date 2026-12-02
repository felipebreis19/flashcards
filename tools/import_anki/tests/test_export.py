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
    n2["Front"], n2["Back"] = "P?", "R."
    col.add_note(n2, deck_go)
    c2 = n2.cards()[0]
    c2.type = c2.queue = 2
    c2.ivl, c2.factor, c2.due = 10, 2500, col.sched.today + 5
    col.update_card(c2)

    did = col.decks.new_filtered("Sprint")
    fdeck = col.sched.get_or_create_filtered_deck(did)
    fdeck.config.search_terms[0].search = "is:review"
    col.sched.add_or_update_filtered_deck(fdeck)

    c1 = n1.cards()[0]
    card1 = col.get_card(c1.id)
    card1.start_timer()
    col.sched.answerCard(card1, 3)
    assert col.get_card(c2.id).odid == deck_go  # está no filtrado
    col.close()
    return tmp_path / "collection.anki2", media, c2.id


def load(zip_path):
    with zipfile.ZipFile(zip_path) as z:
        return json.loads(z.read("collection.json")), z.namelist()


def test_export_converte_selo_filtrado_e_midia(collection, tmp_path):
    col_path, media, review_id = collection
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


def test_verify_ok(collection, tmp_path):
    col_path, media, _ = collection
    out = tmp_path / "bundle.zip"
    export_bundle(str(col_path), str(media), str(out))
    r = subprocess.run([sys.executable, str(HERE / "verify.py"), str(col_path), str(out)], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "OK" in r.stdout
