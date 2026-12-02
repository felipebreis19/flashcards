import json, re, sys, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
from to_sql import FIELDS, bundle_to_sql  # noqa: E402

UID = "11111111-1111-1111-1111-111111111111"


def make_bundle(tmp_path, n=1203):
    p = tmp_path / "bundle.zip"
    cards = [{"id": f"c{i}", "noteId": f"n{i}", "ord": 0, "deckId": "go", "state": "new", "suspended": False, "buried": False,
              "dueDay": None, "dueAt": None, "newPosition": i, "ivl": 0, "ease": 2500, "reps": 0, "lapses": 0, "stepIndex": 0,
              "flag": 0, "mtime": 1, "stability": None, "difficulty": None, "lastReview": None} for i in range(n)]
    notes = [{"id": f"n{i}", "notetypeId": "basic", "fields": ["O'Neill $fc$ útero", "verso"], "tags": ["GO::Obstetrícia"],
              "claudeSeal": False, "comment": "", "mtime": 1} for i in range(n)]
    col = {"version": 1, "exportedAt": 0, "rolloverHour": 4, "notetypes": [], "notes": notes, "cards": cards,
           "decks": [{"id": "go", "name": "GO", "configId": "cfg"}], "deckConfigs": [],
           "revlog": [{"id": 1, "cardId": "c0", "ease": 3, "ivl": 1, "lastIvl": 0, "ease_factor": 2500, "timeMs": 1, "kind": "learn"}]}
    with zipfile.ZipFile(p, "w") as z:
        z.writestr("collection.json", json.dumps(col))
    return p


def test_lotes_de_ate_500_linhas(tmp_path):
    stmts = bundle_to_sql(make_bundle(tmp_path), UID)
    cards = [s for s in stmts if s.startswith("insert into public.cards")]
    assert len(cards) == 3
    assert all(len(json.loads(re.search(r"\$(fc\d*)\$(.*)\$\1\$", s, re.S).group(2))) <= 500 for s in stmts)


def test_dono_conflito_e_revlog_so_cresce(tmp_path):
    stmts = bundle_to_sql(make_bundle(tmp_path), UID)
    card = next(s for s in stmts if s.startswith("insert into public.cards"))
    assert f"'{UID}'::uuid" in card
    assert "on conflict (user_id, id) do update set" in card and "deleted = false" in card
    rev = next(s for s in stmts if s.startswith("insert into public.revlog"))
    assert rev.rstrip().endswith("on conflict (user_id, id) do nothing")


def test_texto_com_aspas_e_cifrao_nao_quebra_o_sql(tmp_path):
    stmts = bundle_to_sql(make_bundle(tmp_path, n=2), UID)
    note = next(s for s in stmts if s.startswith("insert into public.notes"))
    tag = re.search(r"\$(fc\d*)\$", note).group(1)
    assert tag != "fc"  # o texto contém $fc$, então o delimitador muda
    body = re.search(r"\$(fc\d*)\$(.*)\$\1\$", note, re.S).group(2)
    assert json.loads(body)[0]["fields"][0] == "O'Neill $fc$ útero"


def test_campos_iguais_aos_do_app():
    ts = (ROOT / "src/data/sync/schema.ts").read_text()
    for table, fields in FIELDS.items():
        m = re.search(rf"\n  {table}: \[(.*?)\],", ts, re.S)
        assert m, table
        assert re.findall(r"'(\w+)'", m.group(1)) == fields, table
