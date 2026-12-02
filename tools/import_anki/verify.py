"""Confere o pacote de migração contra a coleção do Anki.

Uso: python verify.py <collection.anki2> <bundle.zip>
Imprime OK (código 0) ou as divergências (código 1).
"""
import json
import sys
import zipfile

from anki.collection import Collection

from export_bundle import study_day


def verify(col_path: str, zip_path: str) -> list[str]:
    with zipfile.ZipFile(zip_path) as z:
        data = json.loads(z.read("collection.json"))
        media_in_zip = sum(1 for n in z.namelist() if n.startswith("media/"))
    problems = []
    col = Collection(col_path)
    try:
        counts = {
            "cards": (col.card_count(), len(data["cards"])),
            "notes": (col.note_count(), len(data["notes"])),
            "revlog": (col.db.scalar("select count() from revlog where ease between 1 and 4"), len(data["revlog"])),
        }
        for k, (a, b) in counts.items():
            if a != b:
                problems.append(f"{k}: Anki {a} x pacote {b}")
        media_dir = col.media.dir()
        import os
        on_disk = sum(1 for f in os.listdir(media_dir) if os.path.isfile(os.path.join(media_dir, f)))
        if on_disk != media_in_zip:
            problems.append(f"imagens: pasta {on_disk} x pacote {media_in_zip}")

        learn_anki = len(col.find_cards("is:learn -is:suspended"))
        learn_ours = sum(1 for c in data["cards"] if c["state"] in ("learning", "relearning") and not c["suspended"])
        if learn_anki != learn_ours:
            problems.append(f"cards aprendendo: Anki {learn_anki} x pacote {learn_ours}")
        offset = int(col.get_config("localOffset", 180) or 180)
        rollover = int(col.get_config("rollover", 4) or 4)
        my_today = study_day(data["exportedAt"], offset, rollover)
        for n in range(0, 31):
            anki = len(col.find_cards(f"prop:due={n} -is:suspended is:review -is:learn"))
            ours = sum(1 for c in data["cards"] if c["state"] == "review" and not c["suspended"] and not c["buried"]
                       and c["dueDay"] == my_today + n)
            if anki != ours:
                problems.append(f"vencimentos em +{n} dias: Anki {anki} x pacote {ours}")
    finally:
        col.close()
    return problems


if __name__ == "__main__":
    probs = verify(sys.argv[1], sys.argv[2])
    if probs:
        print("\n".join(probs))
        sys.exit(1)
    print("OK")
