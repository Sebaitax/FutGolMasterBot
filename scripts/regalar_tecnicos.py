"""Regala un técnico al azar (de los 188 de data/tecnicos_2026.json) a cada club de jugador.

- Recorre data/partida.sqlite y data/partidas/*.sqlite (solo las que tienen club creado).
- Le suma a su colección un técnico que no tenga, elegido al azar entre todos.
- Si el club no tiene técnico en uso, lo deja en uso.

    python -m scripts.regalar_tecnicos            # aplica
    python -m scripts.regalar_tecnicos --probar   # solo muestra qué haría
"""
import argparse
import random
import sys
from pathlib import Path

from juego import tecnicos as TEC
from juego.partida import Partida


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p_args = argparse.ArgumentParser(description="Un técnico al azar para cada club de jugador.")
    p_args.add_argument("--probar", action="store_true", help="No guarda nada; solo muestra qué haría")
    p_args.add_argument("--datos", default="data")
    args = p_args.parse_args()
    if not TEC.todos():
        sys.exit("No hay técnicos: corre antes python -m scraper.tecnicos_365")
    rutas = [Path(args.datos) / "partida.sqlite"] + sorted((Path(args.datos) / "partidas").glob("*.sqlite"))
    rng = random.Random()
    regalados = 0
    for ruta in rutas:
        if not ruta.is_file():
            continue
        p = Partida.abrir(ruta)
        try:
            if not p.existe:
                continue
            club = p.nombre_equipo(p.usuario_id)
            libres = [t for t in TEC.todos() if str(t["id_365"]) not in set(p.tecnicos_mios)]
            if not libres:
                print(f"  = {club}: ya tiene todos los técnicos")
                continue
            tec = rng.choice(libres)
            en_uso = p._get("tecnico")
            queda_en_uso = en_uso is None or str(en_uso) not in p.tecnicos_mios
            if not args.probar:
                p.sumar_tecnico(tec["id_365"])
                if queda_en_uso:
                    p._set("tecnico", str(tec["id_365"]))
                p.con.commit()
            regalados += 1
            print(f"  ✓ {club:24} <- {tec['nombre']} ({tec['club']}, {tec['media']}, {tec['formacion']}, {TEC.rareza(tec)})"
                  + (" · en uso" if queda_en_uso else " · a su colección"))
        finally:
            p.con.close()
    print(("PRUEBA: se regalarían " if args.probar else "OK: ") + f"{regalados} técnicos")


if __name__ == "__main__":
    main()
