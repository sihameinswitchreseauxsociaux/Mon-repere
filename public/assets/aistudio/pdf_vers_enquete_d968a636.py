# -*- coding: utf-8 -*-
"""
Convertit le PDF d'une enquête (fiches de suspects) en :
  - suspects.json        (données propres, réutilisables dans une autre application)
  - photos/              (1 photo par suspect)
  - icones/              (icônes « table du banquet », 1 fichier par icône différente)
  - verification.html    (page de contrôle, s'ouvre depuis son dossier)

Utilisation (PowerShell) :
    pip install pymupdf
    python pdf_vers_enquete.py "C:\\chemin\\Enquête 1.pdf"
Option : python pdf_vers_enquete.py fichier.pdf --pages 8-10     (numéros de pages, comme dans ton lecteur PDF)
"""
import argparse
import hashlib
import json
import os
import re
import sys
from datetime import datetime
from html import escape

try:
    import pymupdf
except ImportError:          # anciennes versions
    import fitz as pymupdf

DPI_PHOTO = 200   # netteté des photos découpées

# Noms des icônes de table (facultatif) : tu peux compléter après avoir regardé le dossier « icones ».
# ex : {"table_1": "Sanglier", "table_2": "Araignée"}
NOMS_ICONES = {}


# --------------------------------------------------------------
# Détection des fiches sur une page
# --------------------------------------------------------------
def trouver_fiches(page):
    """Une fiche = un cadre (contour) de texte + le rectangle de photo juste au-dessus."""
    pleins, cadres = [], []
    for d in page.get_drawings():
        r = d["rect"]
        if r.width < 60 or r.height < 20 or r.width > 300:
            continue
        if d["type"] == "f":
            pleins.append(r)
        elif d["type"] in ("s", "fs"):
            cadres.append(r)
    fiches = []
    for c in cadres:
        photo = None
        for p in pleins:
            if abs(p.x0 - c.x0) < 2 and abs(p.x1 - c.x1) < 2 and abs(p.y1 - c.y0) < 3:
                photo = p
                break
        if photo is None and c.height < c.width:            # pas de rectangle de photo trouvé : on suppose une photo au-dessus
            photo = pymupdf.Rect(c.x0, c.y0 - c.width * 0.94, c.x1, c.y0)
        if photo is None:
            continue
        fiches.append((photo, c))
    # ordre de lecture : de haut en bas, puis de gauche à droite
    fiches.sort(key=lambda f: (round(f[1].y0 / 20), f[1].x0))
    return fiches


def lignes_cadre(page, cadre):
    d = page.get_text("dict", clip=cadre)
    lignes = []
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        for l in b["lines"]:
            t = "".join(s["text"] for s in l["spans"]).strip()
            if t:
                lignes.append((l["bbox"][1], l["bbox"][0], t))
    lignes.sort()
    return [t for _, _, t in lignes]


# --------------------------------------------------------------
# Lecture des champs (d'après la légende : prénom, nom, vestiaire, heure, lieu, lien, salle, table)
# --------------------------------------------------------------
def est_majuscule(mot):
    lettres = [c for c in mot if c.isalpha()]
    return bool(lettres) and all(c.isupper() for c in lettres)


def separer_nom(ligne):
    mots = ligne.split()
    i = len(mots)
    while i > 1 and est_majuscule(mots[i - 1]):
        i -= 1
    if i == len(mots):                  # aucun mot en majuscules : on ne devine pas
        return ligne, ""
    return " ".join(mots[:i]), " ".join(mots[i:])


def ligne_nom(l):
    """« Prénom NOM » : pas de chiffre, nom en majuscules en fin de ligne."""
    if len(l) > 45 or re.search(r"[\d©@:]", l) or not l[:1].isupper():
        return None
    prenom, nom = separer_nom(l)
    return (prenom, nom) if nom and prenom else None


def lire_champs(lignes):
    """Les lignes sont reconnues par leur forme (pas par leur rang) : un texte parasite ne décale rien."""
    brut = list(lignes)
    out = {"prenom": "", "nom": "", "vestiaire": None, "heure_arrivee": "", "heure_hhmm": "",
           "lieu": "", "lien": "", "salle_cocktail": "", "brut": brut}
    for l in lignes:
        if re.search(r"(?i)^vestiaire", l):
            if out["vestiaire"] is None:
                m = re.search(r"(\d+)", l)
                out["vestiaire"] = int(m.group(1)) if m else None
                h = re.search(r"(\d{1,2})\s*h\s*(\d{2})", l)
                if h:
                    out["heure_arrivee"] = f"{h.group(1)} h {h.group(2)}"
                    out["heure_hhmm"] = f"{int(h.group(1)):02d}:{h.group(2)}"
        elif re.search(r"(?i)^cocktail", l):
            if not out["salle_cocktail"]:
                m = re.search(r"(?i)salle\s*(\S+)", l)
                out["salle_cocktail"] = f"Salle {m.group(1).strip('-')}" if m else l.strip(" -")
        elif " - " in l and not re.search(r"\d", l) and len(l) < 60:
            if not out["lieu"]:
                out["lieu"], out["lien"] = [x.strip() for x in l.rsplit(" - ", 1)]
        elif not out["prenom"]:
            r = ligne_nom(l)
            if r:
                out["prenom"], out["nom"] = r
    return out


# --------------------------------------------------------------
# Icônes (table du banquet)
# --------------------------------------------------------------
class Icones:
    SEUIL = 14.0     # écart moyen (0-255) en dessous duquel deux icônes sont la même

    def __init__(self, dossier):
        self.dossier, self.reps, self.cache = dossier, [], {}
        os.makedirs(dossier, exist_ok=True)

    @staticmethod
    def _pixmap(doc, xref):
        base = pymupdf.Pixmap(doc, xref)
        if base.colorspace is None or base.colorspace.n != 3:
            base = pymupdf.Pixmap(pymupdf.csRGB, base)
        base = pymupdf.Pixmap(base, 0) if base.alpha else base
        sm = doc.extract_image(xref).get("smask", 0)
        return pymupdf.Pixmap(base, pymupdf.Pixmap(doc, sm)) if sm else base

    @staticmethod
    def _empreinte(pix, g=16):
        w, h, n, a = pix.width, pix.height, pix.n, pix.alpha
        sp = pix.samples
        vec = []
        for gy in range(g):
            for gx in range(g):
                tot = cnt = 0
                for y in range(gy * h // g, max((gy + 1) * h // g, gy * h // g + 1)):
                    for x in range(gx * w // g, max((gx + 1) * w // g, gx * w // g + 1)):
                        i = (y * w + x) * n
                        al = sp[i + 3] / 255 if a else 1
                        v = (0.299 * sp[i] + 0.587 * sp[i + 1] + 0.114 * sp[i + 2]) * al + 255 * (1 - al)
                        tot += v
                        cnt += 1
                vec.append(tot / cnt)
        return vec

    def identifier(self, doc, xref):
        if xref in self.cache:
            return self.cache[xref]
        pix = self._pixmap(doc, xref)
        vec = self._empreinte(pix)
        best, dmin = None, 1e9
        for r in self.reps:
            d = sum(abs(x - y) for x, y in zip(vec, r["vec"])) / len(vec)
            if d < dmin:
                best, dmin = r, d
        if best is None or dmin > self.SEUIL:
            ident = f"table_{len(self.reps) + 1}"
            fichier = f"icones/{ident}.png"
            pix.save(os.path.join(os.path.dirname(self.dossier), fichier))
            best = {"id": ident, "fichier": fichier, "vec": vec}
            self.reps.append(best)
        self.cache[xref] = best
        return best


def icone_dans(page, doc, cadre, icones):
    """Petite image située dans le cadre (en bas à droite) = table du banquet."""
    for im in page.get_image_info(xrefs=True):
        b = pymupdf.Rect(im["bbox"])
        if im["xref"] and b.width < 40 and b.height < 40 and cadre.contains(b.tl + (b.br - b.tl) * 0.5):
            return icones.identifier(doc, im["xref"])
    return None


# --------------------------------------------------------------
# Main
# --------------------------------------------------------------
def parse_pages(txt, n):
    if not txt:
        return list(range(n))
    m = re.match(r"^(\d+)\s*-\s*(\d+)$", txt.strip())
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        return [i - 1 for i in range(a, b + 1) if 1 <= i <= n]
    return [int(x) - 1 for x in txt.split(",") if x.strip().isdigit() and 1 <= int(x) <= n]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--pages", default="", help="ex : 8-10  ou  1,3,5 (numérotation du lecteur PDF)")
    ap.add_argument("--sortie", default="enquete_pdf")
    a = ap.parse_args()

    doc = pymupdf.open(a.pdf)
    pages = parse_pages(a.pages, len(doc))
    out = os.path.abspath(a.sortie)
    os.makedirs(os.path.join(out, "photos"), exist_ok=True)
    icones = Icones(os.path.join(out, "icones"))

    suspects, sans_table = [], 0
    print(f"📖 {len(doc)} pages dans le PDF, {len(pages)} à traiter.")
    for k, pi in enumerate(pages):
        page = doc[pi]
        fiches = trouver_fiches(page)
        if not fiches:
            continue
        for photo_r, cadre in fiches:
            n = len(suspects) + 1
            champs = lire_champs(lignes_cadre(page, cadre))
            chemin = f"photos/suspect_{n:04d}.jpg"
            page.get_pixmap(clip=photo_r + (1.2, 1.2, -1.2, -1.2), dpi=DPI_PHOTO).save(os.path.join(out, chemin), jpg_quality=90)
            ic = icone_dans(page, doc, cadre, icones)
            if not ic:
                sans_table += 1
            suspects.append({
                "id": n, "page_pdf": pi + 1,
                "prenom": champs["prenom"], "nom": champs["nom"],
                "vestiaire": champs["vestiaire"],
                "heure_arrivee": champs["heure_arrivee"], "heure_hhmm": champs["heure_hhmm"],
                "lieu": champs["lieu"], "lien": champs["lien"],
                "salle_cocktail": champs["salle_cocktail"],
                "table": ic["id"] if ic else None,
                "photo": chemin,
                "brut": champs["brut"],
            })
        if (k + 1) % 10 == 0 or k == len(pages) - 1:
            print(f"   📥 page {pi + 1} : {len(suspects)} suspects")

    liste_icones = [{"id": v["id"], "fichier": v["fichier"], "nom": NOMS_ICONES.get(v["id"], "")} for v in icones.reps]
    # contrôles simples
    alertes = []
    for s in suspects:
        if not (s["prenom"] and s["nom"] and s["vestiaire"] and s["heure_arrivee"] and s["lieu"] and s["lien"] and s["salle_cocktail"]):
            alertes.append(s["id"])
    with open(os.path.join(out, "suspects.json"), "w", encoding="utf-8") as f:
        json.dump({"meta": {"source": os.path.basename(a.pdf), "nb_suspects": len(suspects),
                            "date_extraction": datetime.now().isoformat()},
                   "icones_table": liste_icones, "suspects": suspects}, f, ensure_ascii=False, indent=2)

    # ---- page de vérification (images en fichiers : ouvrir depuis le dossier)
    nom_ic = {i["id"]: i for i in liste_icones}
    cartes = ""
    for s in suspects:
        ic = nom_ic.get(s["table"])
        cartes += (
            '<div class="card"><img class="photo" loading="lazy" src="%s">'
            '<div class="nom"><b>%s</b> %s</div><div>Vestiaire n°%s · %s</div><div>%s — %s</div>'
            '<div>Cocktail %s %s</div></div>\n' % (
                escape(s["photo"]), escape(s["prenom"]), escape(s["nom"]), s["vestiaire"], escape(s["heure_arrivee"]),
                escape(s["lieu"]), escape(s["lien"]), escape(s["salle_cocktail"]),
                f'<img class="ic" src="{escape(ic["fichier"])}" title="{escape(ic["id"])}">' if ic else ""))
    ics = "".join(f'<span class="ics"><img class="ic" src="{escape(i["fichier"])}"> {escape(i["id"])} {escape(i["nom"])}</span>' for i in liste_icones)
    html = ('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Vérification</title><style>'
            'body{font-family:Segoe UI,sans-serif;background:#1b1712;color:#f4ede0;padding:20px}'
            '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}'
            '.card{background:#2a231b;border-radius:10px;padding:10px;font-size:.85em;line-height:1.5}'
            '.photo{width:100%;border-radius:6px;display:block;margin-bottom:6px}'
            '.nom{font-size:1.05em;color:#e8b04a}.ic{width:18px;height:18px;vertical-align:middle}'
            '.ics{margin-right:14px;display:inline-block}</style></head><body>'
            f'<h1>🕵️ {len(suspects)} suspects</h1><p>Icônes de table : {ics}</p>'
            f'<div class="grid">{cartes}</div></body></html>')
    with open(os.path.join(out, "verification.html"), "w", encoding="utf-8") as f:
        f.write(html)

    print(f"\n✅ {len(suspects)} suspects extraits → {out}")
    print(f"🪑 {len(liste_icones)} icônes de table différentes (dossier icones)")
    if sans_table:
        print(f"⚠️  {sans_table} suspect(s) sans icône de table trouvée")
    if alertes:
        print(f"⚠️  {len(alertes)} fiche(s) avec un champ vide à vérifier (id) : {alertes[:20]}")


if __name__ == "__main__":
    main()
