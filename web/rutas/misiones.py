"""Tutorial y misiones: la página de misiones, cobrar premios, saltar la guía y el sobre de bienvenida."""
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from juego import tecnicos as TEC
from juego.partida import ErrorJuego, Partida
from web import bitacora
from web.comun import P, _ficha_json, error_json, ir, pagina

router = APIRouter()


@router.get("/misiones", response_class=HTMLResponse)
def misiones(request: Request, p: Partida = P):
    if not p.existe:
        return ir("/")
    return pagina(request, "misiones.html", p, mis=p.misiones())


@router.post("/api/misiones/{clave}/cobrar")
def cobrar(clave: str, p: Partida = P):
    try:
        monto = p.cobrar_mision(clave)
    except ErrorJuego as e:
        return error_json(e)
    bitacora.anotar("metrica", "mision", detalle={"clave": clave, "monedas": monto})
    return {"monto": monto, "monedas": p.monedas, "misiones": p.misiones()}


@router.post("/api/tutorial/{accion}")
def tutorial(accion: str, p: Partida = P):
    if accion not in ("saltar", "visto"):
        return error_json(ErrorJuego("Acción desconocida."))
    p.marcar_tutorial("saltado" if accion == "saltar" else "bienvenida_vista")
    return {"ok": True}


@router.post("/api/bienvenida/sobre")
def sobre_bienvenida(p: Partida = P):
    try:
        r = p.abrir_sobre_bienvenida()
    except ErrorJuego as e:
        return error_json(e)
    bitacora.anotar("metrica", "sobre", detalle={"origen": "bienvenida"})
    return {"cartas": [{**_ficha_json(f), "calidad": "buena"} for f in r["cartas"]],
            "tecnicos": [TEC.ficha(t) for t in r["tecnicos"]], "monedas": p.monedas}
