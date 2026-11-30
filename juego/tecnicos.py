"""Técnicos (prueba local): cartas de DT con su formación preferida y su estilo, para el Partido Relámpago.

Los datos salen de scraper/tecnicos_365.py (data/tecnicos_<año>.json). Reglas:
- Tu técnico decide la formación con la que juegas: rotar de técnico es rotar de formación (y de mazo).
- Su estilo potencia ciertas jugadas; la potencia del estilo crece con su media (55 a 88).
- Química con el técnico: cada titular de su misma nacionalidad suma 2 y cada uno de su club suma 3 (hasta +15).
"""
from __future__ import annotations

import json
import random
from functools import lru_cache
from pathlib import Path

ARCHIVO = Path("data/tecnicos_2026.json")
MAX_BONO_QUIMICA = 15

# Los técnicos son cartas coleccionables: salen en los sobres (aparte de los jugadores, como escudos y estadios),
# sin repetirse. Probabilidad de que un sobre traiga uno (valores de prueba) y su rareza según la media.
PROB_TECNICO = {"basico": 0.12, "super": 0.35, "premium": 0.70}
ICONO_ESTILO = {"ofensivo": "swords", "muro": "brick-wall", "creativo": "brain", "intenso": "flame"}   # íconos del sprite del juego
RAREZA_CALIDAD = {"normal": "bronce", "buena": "plata", "estrella": "oro", "crack": "oro"}


def rareza(tec: dict) -> str:
    return "oro" if tec["media"] >= 78 else "plata" if tec["media"] >= 68 else "bronce"


def sortear(rng: random.Random, calidad: str, liga: str, todas_las_ligas: bool, propios: set) -> dict | None:
    """Un técnico que no tengas: de tu liga (o de todas, desde la Décima División), de la rareza sorteada si queda."""
    libres = [t for t in todos() if str(t["id_365"]) not in propios]
    if not todas_las_ligas:
        libres = [t for t in libres if t["liga"] == liga] or libres
    if not libres:
        return None
    buscada = RAREZA_CALIDAD.get(calidad, "bronce")
    return rng.choice([t for t in libres if rareza(t) == buscada] or libres)


def inicial(liga: str) -> dict | None:
    """El técnico con que empiezas (prueba): el de media más baja de tu liga."""
    de_tu_liga = sorted((t for t in todos() if t["liga"] == liga), key=lambda t: t["media"]) or sorted(todos(), key=lambda t: t["media"])
    return de_tu_liga[0] if de_tu_liga else None


@lru_cache(maxsize=4)
def _cargar(mtime: float) -> dict:
    return json.loads(ARCHIVO.read_text(encoding="utf-8"))


def datos() -> dict:
    if not ARCHIVO.exists():
        return {"tecnicos": [], "estilos": {}}
    return _cargar(ARCHIVO.stat().st_mtime)


def todos() -> list[dict]:
    return datos()["tecnicos"]


def estilos() -> dict:
    return datos().get("estilos", {})


def por_id(id_365) -> dict | None:
    return next((t for t in todos() if str(t["id_365"]) == str(id_365)), None)


def fuerza_estilo(tec: dict) -> float:
    """0,5 con media 55 y 1,5 con 88: un técnico mejor potencia más su estilo."""
    return round(0.5 + max(0.0, min(1.0, (tec["media"] - 55) / 33)), 2)


def aplicar_estilo(tec: dict | None, esp: dict) -> dict:
    """Devuelve la jugada con el bono del estilo del técnico (si corresponde)."""
    if not tec:
        return esp
    f, e, tipo, estilo = fuerza_estilo(tec), dict(esp), esp["tipo"], tec["estilo"]
    if estilo == "ofensivo" and tipo == "remate":
        e["bono"] = round(e["bono"] + 0.04 * f, 2)
        e["texto"] = f"Se mete al área y le pega con +{round(e['bono'] * 100)}% de gol."
    elif estilo == "ofensivo" and tipo == "desborde":
        e["aguante"] = round(e["aguante"] + 0.3 * f, 2)
        e["dura"] = round(e["dura"] + 1, 1)
        e["texto"] = f"Pica por su banda {e['dura']:g} s y aguanta {e['aguante']:g}× las entradas."
    elif estilo == "muro" and tipo == "barrida":
        e["radio"] = round(e["radio"] + 2 * f, 1)
        e["fuerza"] = round(e["fuerza"] + 0.4 * f, 2)
        e["texto"] = f"En un círculo de {e['radio']:g} m se quita {e['fuerza']:g}× más fácil por 5 s."
    elif estilo == "creativo" and tipo == "pase":
        e["costo"] = max(1, e["costo"] - 1)
        e["corte"] = round(e["corte"] * (1 - 0.15 * f), 2)
        e["texto"] = f"Pase al espacio: lo cortan solo el {round(e['corte'] * 100)}% de lo normal."
    elif estilo == "intenso" and tipo == "presion":
        e["costo"] = max(1, e["costo"] - 1)
        e["dura"] = round(12 + 3 * f)
        e["texto"] = f"Suben la línea y presionan dos por {e['dura']} s; se cansan un 50% más."
    else:
        return esp
    e["tecnico"] = tec["nombre"]
    return e


def quimica_con(tec: dict | None, cartas: list) -> dict:
    """Cuánta química suma el técnico con estos titulares (Cartas) y con quiénes."""
    if not tec:
        return {"bono": 0, "socios": []}
    socios, bono = [], 0
    for c in cartas:
        if c is None:
            continue
        mismo_club = bool(c.club) and c.club == tec["club"]
        misma_nacion = bool(c.nacion) and c.nacion.lower() == (tec.get("nacion") or "").lower()
        if mismo_club or misma_nacion:
            bono += 3 if mismo_club else 2
            socios.append({"nombre": c.nombre_corto, "por": "club" if mismo_club else "país"})
    return {"bono": min(MAX_BONO_QUIMICA, bono), "socios": socios}


def ficha(tec: dict | None, cartas: list | None = None) -> dict | None:
    """Lo que necesita la pantalla para mostrar la carta del técnico."""
    if not tec:
        return None
    est = estilos().get(tec["estilo"], {})
    salida = {k: tec.get(k) for k in ("id_365", "nombre", "edad", "nacion", "club", "liga", "media", "formacion", "formaciones",
                                       "partidos_mirados", "estilo", "campana", "foto")}
    salida.update(estilo_nombre=est.get("nombre", tec["estilo"]), estilo_ico=est.get("ico", ""), estilo_texto=est.get("texto", ""),
                  estilo_icono=ICONO_ESTILO.get(tec["estilo"], "clipboard-list"), fuerza=fuerza_estilo(tec), tipo="tecnico",
                  nivel=rareza(tec))
    if cartas is not None:
        salida["quimica"] = quimica_con(tec, cartas)
    return salida


def para_bot(formacion: str, rng: random.Random) -> dict | None:
    """Un técnico para un bot: uno real que prefiera esa formación (si hay)."""
    candidatos = [t for t in todos() if t["formacion"] == formacion] or todos()
    return rng.choice(candidatos) if candidatos else None
