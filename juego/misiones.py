"""Tutorial y misiones con premio en monedas. Reglas puras: el estado vive en la partida (tabla estado).

- Tutorial (una vez): te lleva de la mano por lo básico. Cada paso es una misión que se cobra.
- Diarias: se renuevan cada día (hora de Chile) cuando terminas el tutorial.
- Los eventos ("ver_plantel", "relampago_ganado", "goles"...) los anota el juego donde pasan; aquí solo se
  suman y se ve qué misión avanzan.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

# clave, título, texto, premio en monedas, evento que la avanza, meta, a dónde ir, ícono
TUTORIAL = [
    ("plantel", "Mira tu plantilla", "Revisa tus jugadores y tu once titular.", 500, "ver_plantel", 1, "/plantel", "users"),
    ("bienvenida", "Abre tu sobre de bienvenida", "Gratis: un jugador para cada línea y tu primer técnico.", 500, "sobre_bienvenida", 1,
     "/tienda#bienvenida", "gift"),
    ("tecnico", "Conoce a tu técnico", "Tu técnico decide la formación y potencia algunas jugadas.", 500, "ver_relampago", 1,
     "/relampago", "clipboard-list"),
    ("primer", "Juega tu primer partido", "3 minutos: usa las jugadas especiales de tus jugadores.", 1000, "relampago_jugado", 1,
     "/relampago", "play"),
    ("ganar", "Gana un partido", "Sube copas y gana sobres con cada victoria.", 1500, "relampago_ganado", 1, "/relampago", "trophy"),
    ("maestra", "Usa la jugada maestra", "Carga la estrella y deja que tu crack defina.", 800, "maestra", 1, "/relampago", "star"),
    ("cambio", "Haz un cambio en un partido", "Toca a un jugador cansado para cambiarlo.", 500, "cambio", 1, "/relampago", "repeat-2"),
    ("sobre", "Abre un sobre en la tienda", "Jugadores nuevos y, a veces, un técnico.", 800, "sobre_tienda", 1, "/tienda", "package"),
]
# diarias (se renuevan cada día)
DIARIAS = [
    ("d_jugar", "Juega 3 partidos", "", 900, "relampago_jugado", 3, "/relampago", "play"),
    ("d_ganar", "Gana 2 partidos", "", 1200, "relampago_ganado", 2, "/relampago", "trophy"),
    ("d_goles", "Mete 5 goles", "", 700, "goles", 5, "/relampago", "pelota"),
    ("d_jugadas", "Usa 15 jugadas especiales", "", 600, "jugadas", 15, "/relampago", "zap"),
]
CHILE = timezone(timedelta(hours=-3))


def hoy() -> str:
    return datetime.now(CHILE).strftime("%Y-%m-%d")


def _lista(estado: dict, definicion, progreso: dict) -> list[dict]:
    salida = []
    for clave, titulo, texto, premio, evento, meta, url, icono in definicion:
        n = min(meta, progreso.get(clave, 0))
        salida.append({"clave": clave, "titulo": titulo, "texto": texto, "premio": premio, "meta": meta, "n": n, "url": url,
                       "icono": icono, "lista": n >= meta, "cobrada": clave in estado.get("cobradas", [])})
    return salida


def vista(estado: dict) -> dict:
    """{"tutorial": [...], "diarias": [...], "paso": misión actual del tutorial o None, "por_cobrar": n}."""
    tutorial = _lista(estado, TUTORIAL, estado.get("progreso", {}))
    fin_tutorial = all(m["cobrada"] for m in tutorial)
    dia = estado.get("dia") or {}
    diarias = _lista({"cobradas": dia.get("cobradas", [])}, DIARIAS, dia.get("progreso", {})) if dia.get("fecha") == hoy() \
        else _lista({}, DIARIAS, {})
    paso = next((m for m in tutorial if not m["cobrada"]), None)
    por_cobrar = sum(m["lista"] and not m["cobrada"] for m in tutorial + (diarias if fin_tutorial else []))
    return {"tutorial": tutorial, "diarias": diarias if fin_tutorial else [], "paso": paso, "por_cobrar": por_cobrar,
            "fin_tutorial": fin_tutorial, "saltado": bool(estado.get("saltado")), "visto_bienvenida": bool(estado.get("bienvenida_vista"))}


def anotar(estado: dict, evento: str, n: int = 1) -> dict:
    """Suma `n` al evento en las misiones del tutorial y en las diarias de hoy. Devuelve el estado nuevo."""
    estado = {**estado, "progreso": dict(estado.get("progreso", {}))}
    for clave, _t, _x, _p, ev, meta, _u, _i in TUTORIAL:
        if ev == evento:
            estado["progreso"][clave] = min(meta, estado["progreso"].get(clave, 0) + n)
    dia = estado.get("dia") or {}
    if dia.get("fecha") != hoy():
        dia = {"fecha": hoy(), "progreso": {}, "cobradas": []}
    dia = {**dia, "progreso": dict(dia["progreso"])}
    for clave, _t, _x, _p, ev, meta, _u, _i in DIARIAS:
        if ev == evento:
            dia["progreso"][clave] = min(meta, dia["progreso"].get(clave, 0) + n)
    estado["dia"] = dia
    return estado


def cobrar(estado: dict, clave: str) -> tuple[dict, int]:
    """Marca la misión como cobrada y devuelve (estado nuevo, monedas). Lanza ValueError si no se puede."""
    v = vista(estado)
    m = next((x for x in v["tutorial"] + v["diarias"] if x["clave"] == clave), None)
    if m is None:
        raise ValueError("Esa misión no existe.")
    if not m["lista"]:
        raise ValueError("Todavía no completas esa misión.")
    if m["cobrada"]:
        raise ValueError("Ya cobraste esa misión.")
    estado = dict(estado)
    if clave.startswith("d_"):
        dia = dict(estado["dia"])
        dia["cobradas"] = dia.get("cobradas", []) + [clave]
        estado["dia"] = dia
    else:
        estado["cobradas"] = estado.get("cobradas", []) + [clave]
    return estado, m["premio"]
