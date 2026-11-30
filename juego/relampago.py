"""Partido Relámpago (prueba): 3 minutos en tiempo real con cartas de jugada. Reglas puras, sin base de datos.

- Tus 11 juegan solos según la formación; tú gastas Energía (0 a 10) en las jugadas especiales de tus jugadores.
- Tu formación es tu mazo: cada titular aporta UNA jugada según el puesto que ocupa, y su potencia sale de
  sus atributos (con las mejoras incluidas). Además están la Arenga del capitán y la Presión alta.
- Rasgo: si el mejor atributo de un jugador es muy alto (82+), tiene un rasgo que lo ayuda todo el partido.
- La química, la afinidad con el puesto y el cansancio multiplican el rendimiento, igual que en el motor clásico.
- La simulación corre en el navegador; el servidor arma los equipos y entrega las copas al final (como la
  escalera). Para jugar contra otra persona en tiempo real hace falta un motor en el servidor (pendiente).

Las fórmulas de potencia viven solo aquí: el navegador recibe los números ya calculados.
"""
from __future__ import annotations

from juego.formaciones import COORDENADAS
from models.carta import ETIQUETAS
from partidos.motor import Equipo, Jugador, afinidad, linea

DURACION = 180            # segundos de partido
DURACION_MINIMA = 60      # un resultado que llega antes de esto no cuenta (sin trampas obvias)
MAX_GOLES = 20

# puesto (código de la formación) -> rol en el Relámpago
ROL = {"GK": "POR", "CB": "DEF", "LB": "LAT", "RB": "LAT", "LWB": "LAT", "RWB": "LAT", "CDM": "MCD",
       "CM": "MED", "CAM": "MED", "LM": "EXT", "RM": "EXT", "LW": "EXT", "RW": "EXT", "ST": "DEL", "CF": "DEL"}

# jugada de cada rol: (tipo de carta, nombre, emoji, atributo que le da potencia)
JUGADA_ROL = {
    "POR": ("atajada", "Atajada heroica", "🧤", "OVR"),
    "DEF": ("barrida", "Barrida", "🦵", "DEF"),
    "MCD": ("barrida", "Corte", "✂️", "DEF"),
    "LAT": ("desborde", "Proyección", "🏃", "PAC"),
    "MED": ("pase", "Pase filtrado", "🎯", "PAS"),
    "EXT": ("desborde", "Desborde", "💨", "DRI"),
    "DEL": ("remate", "Remate potente", "💥", "SHO"),
}
# ícono de línea (sprite del juego, web/static/iconos.svg) de cada jugada y de cada rasgo
ICONO = {"Atajada heroica": "hand", "Barrida": "shield-half", "Corte": "shield", "Proyección": "footprints",
         "Pase filtrado": "target", "Desborde": "wind", "Remate potente": "goal", "Arenga": "mic", "Presión alta": "flame"}
ICONO_RASGO = {"PAC": "zap", "SHO": "crosshair", "PAS": "eye", "DRI": "wand-sparkles", "DEF": "brick-wall", "PHY": "timer", "GK": "hand"}
COSTO = {"desborde": 2, "barrida": 2, "pase": 3, "presion": 3, "remate": 4, "atajada": 4, "arenga": 5}

# rasgo por el mejor atributo (82 o más): nombre, emoji, qué hace (el navegador aplica el efecto por la clave)
RASGOS = {
    "PAC": ("Bala", "⚡", "Corre un 8% más rápido."),
    "SHO": ("Cañonero", "🎯", "Sus remates normales entran un 3% más."),
    "PAS": ("Visión", "👁️", "A sus pases normales los cortan un 25% menos."),
    "DRI": ("Gambetero", "🪄", "Le cuesta un 25% más quitársela."),
    "DEF": ("Muro", "🧱", "Quita un 20% más."),
    "PHY": ("Pulmón", "🫁", "Se cansa un 35% menos."),
    "GK": ("Felino", "🐈", "Ataja un 5% más."),
}
UMBRAL_RASGO = 82


def rol(puesto: str) -> str:
    return ROL.get(puesto.upper(), "MED")


def _valor(carta, clave: str) -> int:
    if clave == "OVR" or linea(carta.posicion) == "POR":
        return carta.ovr
    return carta.stats.get(clave, carta.ovr)


def _k(valor: float) -> float:
    """0 con 50 de atributo, 1 con 95 o más."""
    return max(0.0, min(1.0, (valor - 50) / 45))


def especial(carta, rol_: str) -> dict:
    """La jugada que aporta esta carta jugando en ese rol, con su potencia ya calculada."""
    tipo, nombre, ico, clave = JUGADA_ROL[rol_]
    v = _valor(carta, clave)
    k = _k(v)
    e = {"tipo": tipo, "nombre": nombre, "ico": ico, "icono": ICONO[nombre], "costo": COSTO[tipo], "stat": ETIQUETAS.get(clave, clave),
         "valor": v, "potencia": 1 + round(4 * k)}
    if tipo == "desborde":
        e["dura"] = round(5 + 3 * k, 1)
        e["aguante"] = round((1.4 + 0.9 * k) if rol_ == "EXT" else (1.2 + 0.7 * k), 2)
        e["texto"] = f"Pica por su banda {e['dura']:g} s y aguanta {e['aguante']:g}× las entradas."
    elif tipo == "barrida":
        e["dura"] = 5
        e["radio"] = round(7 + 4 * k, 1)
        e["fuerza"] = round(2 + 2 * k, 2)
        e["texto"] = f"En un círculo de {e['radio']:g} m se quita {e['fuerza']:g}× más fácil por 5 s."
    elif tipo == "pase":
        e["dura"] = 5
        e["corte"] = round(0.5 - 0.35 * k, 2)
        e["texto"] = f"Pase al espacio: lo cortan solo el {round(e['corte'] * 100)}% de lo normal."
    elif tipo == "remate":
        e["dura"] = 8
        e["bono"] = round(0.10 + 0.14 * k, 2)
        e["texto"] = f"Se mete al área y le pega con +{round(e['bono'] * 100)}% de gol."
    elif tipo == "atajada":
        e["dura"] = 10
        e["bono"] = round(0.2 + 0.2 * k, 2)
        e["texto"] = f"El próximo remate en 10 s entra un {round(e['bono'] * 100)}% menos."
    return e


def arenga(carta) -> dict:
    k = _k(carta.ovr)
    bono = round(0.10 + 0.08 * k, 2)
    return {"tipo": "arenga", "nombre": "Arenga", "ico": "📣", "icono": "mic", "costo": COSTO["arenga"], "stat": "MED", "valor": carta.ovr,
            "potencia": 1 + round(4 * k), "dura": 10, "bono": bono,
            "texto": f"Todo el equipo rinde +{round(bono * 100)}% por 10 s y recupera aire."}


PRESION = {"tipo": "presion", "nombre": "Presión alta", "ico": "🔥", "icono": "flame", "costo": COSTO["presion"], "dura": 12, "potencia": 3,
           "texto": "Suben la línea y presionan dos por 12 s; se cansan un 50% más."}


def rasgo(carta) -> dict | None:
    if linea(carta.posicion) == "POR":
        return {"clave": "GK", "nombre": RASGOS["GK"][0], "ico": RASGOS["GK"][1], "icono": ICONO_RASGO["GK"], "texto": RASGOS["GK"][2]} \
            if carta.ovr >= UMBRAL_RASGO else None
    clave, valor = max(carta.stats.items(), key=lambda kv: kv[1])
    if valor < UMBRAL_RASGO or clave not in RASGOS:
        return None
    nombre, ico, texto = RASGOS[clave]
    return {"clave": clave, "nombre": nombre, "ico": ico, "icono": ICONO_RASGO.get(clave, "sparkle"), "texto": texto, "valor": valor}


def _jugador_json(j: Jugador, puesto: str | None, render, tec: dict | None = None) -> dict:
    from juego.tecnicos import aplicar_estilo
    c = j.carta
    datos = {"id": j.id, "nombre": c.nombre_corto, "completo": c.nombre, "pos": c.posicion, "ovr": c.ovr, "nivel": c.nivel,
             "club": c.club, "nacion": c.nacion, "liga": c.liga, "stats": dict(c.stats),
             "mejora": (c.ovr - c.ovr_original + 1) if c.ovr_original else 1,
             "render": render(c.nombre, c.club), "quimica": round(j.quimica, 3), "rasgo": rasgo(c),
             "arquero": linea(c.posicion) == "POR"}
    if puesto:
        datos.update(puesto=puesto, rol=rol(puesto), afinidad=afinidad(c.posicion, puesto),
                     especial=aplicar_estilo(tec, especial(c, rol(puesto))))
    else:   # suplente: su jugada depende del puesto donde entre
        datos["especiales"] = {r: aplicar_estilo(tec, especial(c, r)) for r in JUGADA_ROL}
    return datos


def equipo_json(e: Equipo, render, quimica_equipo: int | None = None, tecnico: dict | None = None) -> dict:
    """Todo lo que necesita el navegador para jugar con este equipo (y su técnico, si tiene)."""
    from juego import tecnicos as TEC
    from partidos.motor import FORMACIONES
    puestos = FORMACIONES[e.formacion]
    titulares = [_jugador_json(j, p, render, tecnico) for j, p in zip(e.titulares, puestos)]
    campo = [i for i, p in enumerate(puestos) if p != "GK"]
    capitan = max(campo, key=lambda i: e.titulares[i].carta.ovr)
    estrella = max(campo, key=lambda i: (lambda s: s.get("SHO", 0) + s.get("DRI", 0) + s.get("PAC", 0))(e.titulares[i].carta.stats))
    quim = quimica_equipo if quimica_equipo is not None else ((e.quimica or {}).get("equipo", 45))
    dt = TEC.ficha(tecnico, [j.carta for j in e.titulares])
    if dt:
        quim = min(100, quim + dt["quimica"]["bono"])
    return {"nombre": e.nombre, "formacion": e.formacion, "coordenadas": COORDENADAS[e.formacion], "titulares": titulares,
            "banca": [_jugador_json(j, None, render, tecnico) for j in e.suplentes[:7]], "quimica": quim,
            "capitan": capitan, "arenga": TEC.aplicar_estilo(tecnico, arenga(e.titulares[capitan].carta)),
            "presion": TEC.aplicar_estilo(tecnico, PRESION), "estrella": estrella, "tecnico": dt}


def resultado(goles: int, goles_rival: int, penales: list | None) -> str:
    if goles != goles_rival:
        return "victoria" if goles > goles_rival else "derrota"
    if penales and len(penales) == 2 and penales[0] != penales[1]:
        return "victoria" if penales[0] > penales[1] else "derrota"
    return "empate"
