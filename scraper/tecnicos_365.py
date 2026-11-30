"""Técnicos de los clubes desde 365Scores: nombre, nacionalidad, foto, formaciones que usa y una media.

Para cada club con cartas en el juego:
- el entrenador del cuerpo técnico (365Scores lo trae en el plantel con posición 0, "Entrenador");
- las formaciones de sus últimos partidos (alineaciones de cada partido) -> la más usada es su formación
  preferida y las demás son las que alterna; se llevan a las 10 formaciones del juego;
- una media según el rendimiento real del equipo en la tabla (puntos por partido y diferencia de gol);
- su estilo, según su formación preferida (ofensivo, muro, creativo, intenso).

Escribe data/tecnicos_<año>.json y las fotos en assets/tecnicos/<id>.png (fotos de 365Scores: solo uso local).

    python -m scraper.tecnicos_365                 # todas las ligas
    python -m scraper.tecnicos_365 --liga chile    # una liga
    python -m scraper.tecnicos_365 --partidos 10   # cuántos partidos recientes mirar (por defecto 8)
"""
import argparse
import csv
import io
import json
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

from scraper.fotos_365 import ALIAS_CLUB, COMPETICION, UA, _api, _plano
from scraper.ligas import archivo_cartas

# nombre del club en nuestras cartas -> nombre en la TABLA de 365Scores (cuando no coincide; tiene prioridad sobre ALIAS_CLUB)
ALIAS_TABLA = {
    "Central Córdoba (SdE)": "Central Córdoba", "Estudiantes (RC)": "Estudiantes", "Estudiantes (LP)": "Estudiantes de La Plata",
    "Gimnasia y Esgrima (LP)": "Gimnasia y Esgrima La Plata", "Gimnasia y Esgrima (M)": "Gimnasia y Esgrima",
    "Sarmiento (J)": "Sarmiento", "Talleres (C)": "Talleres", "Unión": "Unión",
}
FOTOS = Path("assets/tecnicos")
IMAGEN = "https://imagecache.365scores.com/image/upload/f_png,w_400,c_limit/{version}Athletes/{id}"
ENTRENADOR = 16       # formationPosition.id del entrenador en 365Scores
PAUSA = 0.15

FORMACIONES_JUEGO = ("4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "5-3-2", "4-1-4-1", "3-4-3", "4-3-1-2", "4-5-1", "5-4-1")
# formaciones de 365Scores que no están en el juego -> la más parecida
EQUIVALENTE = {
    "4-4-1-1": "4-4-2", "4-2-2-2": "4-4-2", "4-1-3-2": "4-4-2", "4-4-2-0": "4-4-2",
    "4-1-2-1-2": "4-3-1-2", "4-3-2-1": "4-3-3", "4-2-4": "4-3-3", "4-3-3-0": "4-3-3",
    "3-4-2-1": "3-4-3", "3-4-1-2": "3-5-2", "3-1-4-2": "3-5-2", "3-3-1-3": "3-4-3", "3-5-1-1": "3-5-2", "3-4-3-0": "3-4-3",
    "5-2-3": "5-3-2", "5-2-1-2": "5-3-2", "5-3-1-1": "5-4-1", "5-2-2-1": "5-4-1",
    "4-2-1-3": "4-3-3", "4-1-2-3": "4-3-3", "4-5-1-0": "4-5-1", "4-1-4-1-0": "4-1-4-1",
}
ESTILO = {
    "ofensivo": ("Ofensivo", "⚔️", "Ataca con tres arriba: el Remate potente y el Desborde rinden más."),
    "muro": ("Muro", "🧱", "Línea de cinco o tres centrales: las Barridas y Cortes cubren más cancha."),
    "creativo": ("Creativo", "🧠", "Juega con enganche: el Pase filtrado cuesta 1 menos y lo cortan menos."),
    "intenso": ("Intenso", "🔥", "Bloque de cuatro volantes que aprieta: la Presión alta cuesta 1 menos y dura más."),
}
ESTILO_FORMACION = {"4-3-3": "ofensivo", "3-4-3": "ofensivo", "5-3-2": "muro", "5-4-1": "muro", "3-5-2": "muro",
                    "4-2-3-1": "creativo", "4-3-1-2": "creativo", "4-4-2": "intenso", "4-5-1": "intenso", "4-1-4-1": "intenso"}


def al_juego(formacion: str) -> str | None:
    """Lleva una formación de 365Scores ("4-2-3-1", "4-4-1-1"...) a una de las 10 del juego."""
    f = (formacion or "").strip()
    if f in FORMACIONES_JUEGO:
        return f
    if f in EQUIVALENTE:
        return EQUIVALENTE[f]
    try:
        partes = [int(x) for x in f.split("-") if x]
    except ValueError:
        return None
    if not partes or sum(partes) != 10:
        return None
    defensas, arriba = partes[0], partes[-1]
    if defensas == 3:
        return "3-4-3" if arriba >= 3 else "3-5-2"
    if defensas == 5:
        return "5-3-2" if arriba >= 2 else "5-4-1"
    if arriba >= 3:
        return "4-3-3"
    if arriba == 2:
        return "4-3-1-2" if len(partes) > 3 and partes[-2] == 1 else "4-4-2"
    return "4-2-3-1" if len(partes) > 3 else "4-5-1"


def media_tecnico(fila: dict) -> int:
    """Media según su campaña real: puntos por partido y diferencia de gol (de 55 a 88)."""
    jugados = (fila.get("gamesWon") or 0) + (fila.get("gamesEven") or 0) + (fila.get("gamesLost") or 0)
    if not jugados:
        return 65
    ppp = (fila.get("points") or 0) / jugados
    dif = ((fila.get("for") or 0) - (fila.get("against") or 0)) / jugados
    return round(max(55, min(88, 57 + ppp / 3 * 28 + dif * 3)))


def formaciones_recientes(club_id: int, n: int) -> Counter:
    """Formaciones del club en sus últimos `n` partidos con alineación."""
    juegos = _api("games/results", competitors=club_id).get("games", [])
    juegos.sort(key=lambda g: g.get("startTime", ""), reverse=True)
    cuenta, vistos = Counter(), 0
    for g in juegos:
        if vistos >= n:
            break
        time.sleep(PAUSA)
        try:
            partido = _api("game", gameId=g["id"]).get("game", {})
        except Exception:
            continue
        for lado in ("homeCompetitor", "awayCompetitor"):
            c = partido.get(lado) or {}
            if c.get("id") == club_id:
                f = (c.get("lineups") or {}).get("formation")
                if f:
                    cuenta[f] += 1
                    vistos += 1
    return cuenta


def bajar_foto(atleta: dict) -> str | None:
    version = atleta.get("imageVersion") or 0
    if not version:
        return None
    url = IMAGEN.format(version=f"v{version}/", id=atleta["id"])
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            imagen = Image.open(io.BytesIO(r.read())).convert("RGB")
    except (urllib.error.HTTPError, urllib.error.URLError):
        return None
    lado = min(imagen.size)   # recorte cuadrado desde arriba (la cara)
    imagen = imagen.crop(((imagen.width - lado) // 2, 0, (imagen.width + lado) // 2, lado)).resize((240, 240))
    FOTOS.mkdir(parents=True, exist_ok=True)
    destino = FOTOS / f"{atleta['id']}.webp"
    imagen.save(destino, "WEBP", quality=82)
    return f"/tecnicos/{destino.name}"


def una_liga(clave: str, anio: int, n_partidos: int) -> list[dict]:
    with open(archivo_cartas(clave, anio), newline="", encoding="utf-8") as f:
        nuestros = sorted({c["Club"] for c in csv.DictReader(f)})
    tabla = _api("standings", competitions=COMPETICION[clave])
    filas = {_plano(r["competitor"]["name"]): r for s in tabla.get("standings", []) for r in s.get("rows", [])}
    salida = []
    for club in nuestros:
        fila = filas.get(_plano(ALIAS_TABLA.get(club) or ALIAS_CLUB.get(club, club)))
        if fila is None:
            print(f"  ! {club}: sin pareja en 365Scores (agrégalo a ALIAS_CLUB)")
            continue
        club_id = fila["competitor"]["id"]
        try:
            datos = _api("squads", competitors=club_id)
            paises = {c["id"]: c["name"] for c in datos.get("countries", [])}
            cuerpo = [a for s in datos.get("squads", []) for a in s.get("athletes", []) if not (a.get("position") or {}).get("id")]
            dt = next((a for a in cuerpo if (a.get("formationPosition") or {}).get("id") == ENTRENADOR), None)
            if dt is None:
                print(f"  ! {club}: 365Scores no informa entrenador")
                continue
            time.sleep(PAUSA)
            cuenta = formaciones_recientes(club_id, n_partidos)
        except Exception as e:
            print(f"  ✗ {club}: {e}")
            continue
        en_juego = Counter()
        for f, k in cuenta.items():
            g = al_juego(f)
            if g:
                en_juego[g] += k
        preferida = en_juego.most_common(1)[0][0] if en_juego else "4-4-2"
        estilo = ESTILO_FORMACION[preferida]
        tec = {"id_365": dt["id"], "nombre": " ".join(dt["name"].split()), "edad": dt.get("age"), "nacion": paises.get(dt.get("nationalityId"), ""),
               "club": club, "liga": clave, "media": media_tecnico(fila), "formacion": preferida,
               "formaciones": dict(en_juego.most_common()), "formaciones_365": dict(cuenta.most_common()),
               "partidos_mirados": sum(cuenta.values()), "estilo": estilo,
               "campana": {"pts": fila.get("points"), "g": fila.get("gamesWon"), "e": fila.get("gamesEven"), "p": fila.get("gamesLost"),
                           "gf": fila.get("for"), "gc": fila.get("against"), "puesto": fila.get("position")},
               "foto": bajar_foto(dt), "fuente": f"https://www.365scores.com/es/football/player/{dt.get('nameForURL', '')}-{dt['id']}"}
        salida.append(tec)
        alterna = ", ".join(f"{f}×{k}" for f, k in en_juego.most_common())
        print(f"  ✓ {club:28} {tec['nombre']:26} {tec['nacion']:12} media {tec['media']}  {preferida} ({alterna}) · {ESTILO[estilo][0]}", flush=True)
        time.sleep(PAUSA)
    return salida


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Técnicos de los clubes desde 365Scores (solo uso local).")
    p.add_argument("--liga", help="Solo una liga (clave: chile, argentina...)")
    p.add_argument("--anio", type=int, default=2026)
    p.add_argument("--partidos", type=int, default=8, help="Partidos recientes para ver sus formaciones")
    args = p.parse_args()
    destino = Path(f"data/tecnicos_{args.anio}.json")
    previos = json.loads(destino.read_text(encoding="utf-8")).get("tecnicos", []) if destino.exists() else []
    ligas = [args.liga] if args.liga else list(COMPETICION)
    nuevos = []
    for clave in ligas:
        print(f"== {clave}", flush=True)
        nuevos += una_liga(clave, args.anio, args.partidos)
    hechas = set(ligas)
    todos = [t for t in previos if t["liga"] not in hechas] + nuevos
    destino.write_text(json.dumps({"actualizado": datetime.now(timezone.utc).isoformat(timespec="seconds"), "fuente": "365Scores",
                                   "estilos": {k: {"nombre": v[0], "ico": v[1], "texto": v[2]} for k, v in ESTILO.items()},
                                   "tecnicos": todos}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"OK: {len(nuevos)} técnicos ({len(todos)} en total) -> {destino}")


if __name__ == "__main__":
    main()
