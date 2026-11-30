"""Partido Relámpago (prueba): la pantalla, el inicio del partido (equipos) y el resultado (copas)."""
import json
import random
import secrets
import time
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from juego import relampago as RL
from juego import tecnicos as TEC
from juego.formaciones import factor_quimica, quimica
from juego.partida import ErrorJuego, Partida
from partidos.motor import FORMACIONES, Equipo, afinidad
from web import bitacora
from web.comun import P, error_json, ir, pagina, render_url

router = APIRouter()


def _en_formacion(e: Equipo, formacion: str) -> Equipo:
    """Tus mismos titulares reacomodados en otra formación: cada uno al puesto donde mejor rinde (reparto global,
    no puesto por puesto) y, si a un puesto le queda mal (rinde < 85%), entra el suplente que mejor rinda ahí."""
    puestos = FORMACIONES[formacion]
    valor = lambda j, i: j.carta.ovr * afinidad(j.carta.posicion, puestos[i])
    pares = sorted(((valor(j, i), k, i) for k, j in enumerate(e.titulares) for i in range(11)), reverse=True)
    once, usados = [None] * 11, set()
    for _, k, i in pares:
        if once[i] is None and k not in usados:
            once[i], usados = e.titulares[k], usados | {k}
    banca = list(e.suplentes)
    for i in range(11):
        if afinidad(once[i].carta.posicion, puestos[i]) >= 0.85 or not banca:
            continue
        mejor = max(banca, key=lambda j: valor(j, i))
        if valor(mejor, i) > valor(once[i], i) * 1.05:
            banca.remove(mejor)
            banca.append(once[i])
            once[i] = mejor
    return Equipo(e.nombre, formacion, once, banca, e.mentalidad, quimica=e.quimica)


def _tecnico_actual(p: Partida) -> dict | None:
    """Tu técnico en uso, solo si es de tu colección."""
    tid = p._get("tecnico")
    return TEC.por_id(tid) if tid is not None and str(tid) in p.tecnicos_mios else None


def _regalo_inicial(p: Partida) -> dict | None:
    """Prueba: si no tienes ningún técnico, te regala el de media más baja de tu liga y lo deja en uso."""
    if p.tecnicos_mios:
        return None
    tec = TEC.inicial(p.pais)
    if tec:
        p.sumar_tecnico(tec["id_365"])
        p._set("tecnico", str(tec["id_365"]))
        p.con.commit()
    return tec


def _mi_equipo(p: Partida) -> dict:
    """Tu equipo para el Relámpago. Con técnico, se juega con SU formación: tus mismos titulares reacomodados
    en ella (tu alineación guardada no se toca)."""
    tec = _tecnico_actual(p)
    e = p._equipo_usuario()
    if tec and tec["formacion"] != e.formacion:
        e = _en_formacion(e, tec["formacion"])
    q = quimica(e.formacion, [j.carta for j in e.titulares])
    for j, valor in zip(e.titulares, q["jugadores"]):
        j.quimica = factor_quimica(valor)
    datos = RL.equipo_json(e, render_url, q["equipo"], tec)
    datos["enlaces"] = q["enlaces"]
    datos["formacion_guardada"] = p.equipo(p.usuario_id)["formacion"]
    return datos


@router.get("/api/relampago/tecnicos")
def lista_tecnicos(request: Request, p: Partida = P):
    """Tu colección de técnicos (salen en los sobres) y cuántos existen por rareza."""
    mios = p.tecnicos_mios
    tengo = [TEC.ficha(t) for t in (TEC.por_id(i) for i in mios) if t]
    total = {r: sum(1 for t in TEC.todos() if TEC.rareza(t) == r) for r in ("oro", "plata", "bronce")}
    return {"actual": p._get("tecnico"), "estilos": TEC.estilos(), "tecnicos": tengo, "total": len(TEC.todos()),
            "por_rareza": total, "probabilidad": TEC.PROB_TECNICO}


@router.post("/api/relampago/tecnico")
async def elegir_tecnico(request: Request, p: Partida = P):
    """{"id": id_365 | null}: pone en uso un técnico de tu colección (o juegas sin técnico)."""
    cuerpo = await request.json()
    tid = cuerpo.get("id")
    if tid is not None and str(tid) not in p.tecnicos_mios:
        return error_json(ErrorJuego("Ese técnico no es de tu colección: sale en los sobres."))
    p._set("tecnico", None if tid is None else str(tid))
    p.con.commit()
    return {"ok": True, "yo": _mi_equipo(p)}


@router.get("/relampago", response_class=HTMLResponse)
def relampago(request: Request, p: Partida = P):
    if not p.existe:
        return ir("/")
    regalo = _regalo_inicial(p)
    p.anotar_mision("ver_relampago")
    datos = {"yo": _mi_equipo(p), "regalo": TEC.ficha(regalo) if regalo else None, "n_tecnicos": len(p.tecnicos_mios),
             "total_tecnicos": len(TEC.todos()), "cancha": p.info_cancha(), "copas": p.copas, "duracion": RL.DURACION, "pais": p.pais,
             "rasgos": {k: {"nombre": v[0], "ico": v[1], "texto": v[2]} for k, v in RL.RASGOS.items()}}
    return pagina(request, "relampago.html", p, datos=json.dumps(datos, ensure_ascii=False))


@router.post("/api/relampago/iniciar")
def iniciar(request: Request, p: Partida = P):
    """Arma tu equipo (tu alineación guardada) y un bot de tu cancha. Deja anotado el partido pendiente."""
    try:
        yo = _mi_equipo(p)
        rng = random.Random()
        eid = p._bot_escalera(p.cancha, rng)
        rival = p._equipo_bot(eid, p.fuerza_equipo(p.usuario_id))
        rival_copas = max(0, p.copas + rng.randint(-40, 40))
        token = secrets.token_hex(8)
        p._set("relampago", {"token": token, "rival": rival.nombre, "rival_copas": rival_copas, "inicio": time.time()})
        p.con.commit()
        bitacora.anotar("relampago", "inicio", detalle={"rival": rival.nombre})
        dt_rival = TEC.para_bot(rival.formacion, rng)
        return {"token": token, "yo": yo, "rival": RL.equipo_json(rival, render_url, tecnico=dt_rival), "rival_copas": rival_copas,
                "duracion": RL.DURACION}
    except (ErrorJuego, ValueError) as e:
        return error_json(e)


@router.post("/api/relampago/terminar")
async def terminar(request: Request, p: Partida = P):
    """{"token", "goles", "goles_rival", "penales": [a, b] | null}: entrega copas, monedas y sobre."""
    cuerpo = await request.json()
    pendiente = p._get("relampago") or {}
    try:
        if not pendiente or cuerpo.get("token") != pendiente.get("token"):
            raise ErrorJuego("Ese partido ya terminó o no existe.")
        if time.time() - pendiente["inicio"] < RL.DURACION_MINIMA:
            raise ErrorJuego("El partido terminó demasiado rápido.")
        goles, goles_rival = int(cuerpo.get("goles", 0)), int(cuerpo.get("goles_rival", 0))
        if not (0 <= goles <= RL.MAX_GOLES and 0 <= goles_rival <= RL.MAX_GOLES):
            raise ErrorJuego("Resultado inválido.")
        penales = cuerpo.get("penales")
        penales = [int(penales[0]), int(penales[1])] if isinstance(penales, list) and len(penales) == 2 else None
        res = RL.resultado(goles, goles_rival, penales)
        p._set("relampago", None)
        resumen = p.resultado_relampago(res, goles, goles_rival, pendiente["rival"], pendiente["rival_copas"], penales)
        bitacora.anotar("relampago", "fin", detalle={"goles": [goles, goles_rival], "penales": penales, "resultado": res})
        # misiones (los contadores del partido vienen del navegador; con tope para que no se inflen)
        stats = cuerpo.get("stats") or {}
        tope = lambda k, m: max(0, min(m, int(stats.get(k) or 0)))
        p.anotar_mision("relampago_jugado")
        if res == "victoria":
            p.anotar_mision("relampago_ganado")
        p.anotar_mision("goles", goles)
        p.anotar_mision("jugadas", tope("jugadas", 80))
        p.anotar_mision("maestra", tope("maestras", 5))
        p.anotar_mision("cambio", tope("cambios", 3))
        return {**resumen, "monedas_total": p.monedas, "cancha_info": p.info_cancha()}
    except (ErrorJuego, ValueError, TypeError, KeyError) as e:
        return error_json(e)
