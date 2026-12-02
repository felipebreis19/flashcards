"""Gera o SQL para subir uma coleção (bundle.zip) direto para o Supabase, em lotes de 500 linhas.

Alternativa à primeira sincronização pelo aparelho: o Claude roda este script e executa cada
comando pelo conector do Supabase; depois, cada aparelho só baixa. As imagens não vão por SQL:
o aparelho que importou o pacote as envia na primeira sincronização.

Uso: python to_sql.py <bundle.zip> <user_id> <pasta_de_saida>
"""
import json
import re
import sys
import zipfile
from pathlib import Path

# Mesma ordem e nomes de src/data/sync/schema.ts (o teste confere).
FIELDS = {
    "notetypes": ["id", "name", "kind", "fieldNames", "templates", "css", "extraFieldIndex"],
    "notes": ["id", "notetypeId", "fields", "tags", "claudeSeal", "comment", "mtime", "link"],
    "cards": ["id", "noteId", "ord", "deckId", "state", "suspended", "buried", "dueDay", "dueAt", "newPosition", "ivl", "ease",
              "reps", "lapses", "stepIndex", "flag", "mtime", "stability", "difficulty", "lastReview"],
    "decks": ["id", "name", "configId"],
    "deckConfigs": ["id", "learnSteps", "relearnSteps", "newPerDay", "reviewsPerDay", "graduatingIvl", "easyIvl", "startingEase",
                    "easyBonus", "hardFactor", "ivlFactor", "maxIvl", "lapseMult", "minLapseIvl", "leechThreshold", "fsrsParams",
                    "desiredRetention"],
    "revlog": ["id", "cardId", "ease", "ivl", "lastIvl", "ease_factor", "timeMs", "kind"],
    "noteHistory": ["id", "kind", "key", "data", "savedAt"],
    "media": ["id", "type", "size"],
}
ORDER = ["notetypes", "decks", "deckConfigs", "notes", "cards", "revlog"]
BATCH = 500


def snake(name: str) -> str:
    return re.sub(r"[A-Z]", lambda m: "_" + m.group(0).lower(), name)


def dollar(body: str) -> str:
    tag, i = "fc", 0
    while f"${tag}$" in body:
        i += 1
        tag = f"fc{i}"
    return f"${tag}${body}${tag}$"


def statement(table: str, rows: list[dict], uid: str) -> str:
    cols = [snake(f) for f in FIELDS[table]]
    data = [{snake(f): r.get(f) for f in FIELDS[table]} for r in rows]
    t = f"public.{snake(table)}"
    head = (f"insert into {t} (user_id, {', '.join(cols)}, deleted)\n"
            f"select '{uid}'::uuid, {', '.join('r.' + c for c in cols)}, false\n"
            f"from jsonb_populate_recordset(null::{t}, {dollar(json.dumps(data, ensure_ascii=False))}::jsonb) r\n")
    if table == "revlog":
        return head + "on conflict (user_id, id) do nothing"
    sets = ", ".join(f"{c} = excluded.{c}" for c in cols if c != "id")
    return head + f"on conflict (user_id, id) do update set {sets}, deleted = false"


def bundle_to_sql(bundle: Path, uid: str) -> list[str]:
    if not re.fullmatch(r"[0-9a-f-]{36}", uid):
        raise ValueError("user_id inválido")
    with zipfile.ZipFile(bundle) as z:
        col = json.loads(z.read("collection.json"))
    out = []
    for table in ORDER:
        rows = col.get(table, [])
        for i in range(0, len(rows), BATCH):
            out.append(statement(table, rows[i:i + BATCH], uid))
    return out


def main() -> None:
    bundle, uid, dest = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
    dest.mkdir(parents=True, exist_ok=True)
    stmts = bundle_to_sql(bundle, uid)
    for i, s in enumerate(stmts):
        (dest / f"{i:04d}.sql").write_text(s + ";\n", encoding="utf-8")
    print(f"{len(stmts)} comandos em {dest}")


if __name__ == "__main__":
    main()
