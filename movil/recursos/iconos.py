"""Dibuja los íconos y la pantalla de arranque de las apps de Android e iPhone a partir del símbolo de PasoSeguro.

Usa el mismo símbolo que el favicon de la app: dos plantas en paso y el punto tibio en la derecha.
Invertido en blanco sobre índigo con el punto naranja, como pide el manual de marca.
Necesita Google Chrome (para pasar el SVG a PNG) y Pillow.   Uso:  python3 recursos/iconos.py
"""
import os, subprocess, tempfile, shutil
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
MOVIL = os.path.dirname(AQUI)
RES = os.path.join(MOVIL, "android/app/src/main/res")
XC = os.path.join(MOVIL, "ios/App/App/Assets.xcassets")
INDIGO, PAPEL, TINTA, TIBIO, BLANCO = "#2B2F8F", "#F1EFE8", "#13152A", "#F26B2A", "#FFFFFF"
# Plantas del favicon (caja de 51..205 x 23..227, centro aproximado 128,125)
DERECHA = "M164 23 C188 23 205 49 205 79 C205 111 200.67 133.51 195 165 C192.34 179.76 184.5 193 172 193 C161 193 152 179 152 163 C152 149 157 137 157 123 C157 103 139 91 139 71 C139 45 149 23 164 23Z M145 69 A17 17 0 1 0 179 69 A17 17 0 1 0 145 69Z"
IZQUIERDA = "M92 57 C68 57 51 83 51 113 C51 145 55.33 167.51 61 199 C63.66 213.76 71.5 227 84 227 C95 227 104 213 104 197 C104 183 99 171 99 157 C99 137 117 125 117 105 C117 79 107 57 92 57Z"
PUNTO = "M145 69 A17 17 0 1 1 179 69 A17 17 0 1 1 145 69Z"

def svg(lado, alto_simbolo, fondo=None, plantas=BLANCO, punto=TIBIO, ancho=None):
    """Lienzo de lado x lado (o ancho x lado) con el símbolo centrado de alto_simbolo px."""
    w = ancho or lado
    s = alto_simbolo / 204.0
    rect = f'<rect width="{w}" height="{lado}" fill="{fondo}"/>' if fondo else ""
    p = f'<path fill="{punto}" d="{PUNTO}"/>' if punto else ""
    hueco = "evenodd" if punto else "nonzero"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{lado}" viewBox="0 0 {w} {lado}">{rect}'
            f'<g transform="translate({w/2} {lado/2}) scale({s}) translate(-128 -125)">'
            f'<path fill="{plantas}" fill-rule="{hueco}" d="{DERECHA}"/><path fill="{plantas}" d="{IZQUIERDA}"/>{p}</g></svg>')

CHROME = shutil.which("google-chrome") or shutil.which("chromium")
def png(svg_txt, destino, w, h=None):
    h = h or w
    with tempfile.TemporaryDirectory() as t:
        f = os.path.join(t, "a.svg"); open(f, "w").write(svg_txt)
        salida = os.path.join(t, "a.png")
        subprocess.run([CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                        "--default-background-color=00000000", f"--window-size={w},{h}", f"--screenshot={salida}", "file://" + f],
                       check=True, capture_output=True)
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        Image.open(salida).convert("RGBA").crop((0, 0, w, h)).save(destino, optimize=True)

def sin_alfa(ruta, color):
    im = Image.open(ruta).convert("RGBA"); fondo = Image.new("RGBA", im.size, color); fondo.alpha_composite(im)
    fondo.convert("RGB").save(ruta, optimize=True)

def circulo(ruta):
    im = Image.open(ruta).convert("RGBA"); n = im.size[0]
    m = Image.new("L", (n * 4, n * 4), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(m).ellipse((0, 0, n * 4 - 1, n * 4 - 1), fill=255)
    im.putalpha(m.resize((n, n), Image.LANCZOS)); im.save(ruta, optimize=True)

DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for d, f in DENS.items():
    # Ícono clásico y redondo (48 dp) y capa de enfrente del ícono adaptable (108 dp, el símbolo dentro de la zona segura)
    n = round(48 * f)
    png(svg(n, n * 0.62, INDIGO), f"{RES}/mipmap-{d}/ic_launcher.png", n)
    png(svg(n, n * 0.62, INDIGO), f"{RES}/mipmap-{d}/ic_launcher_round.png", n); circulo(f"{RES}/mipmap-{d}/ic_launcher_round.png")
    m = round(108 * f)
    png(svg(m, m * 0.46), f"{RES}/mipmap-{d}/ic_launcher_foreground.png", m)
    # Ícono chico de las notificaciones: Android lo pinta de un solo color, así que va blanco y sin punto
    k = round(24 * f)
    png(svg(k, k * 0.92, None, BLANCO, None), f"{RES}/drawable-{d}/ic_stat_pasoseguro.png", k)

# iPhone: un solo ícono de 1024, sin transparencia (Apple le pone las esquinas)
png(svg(1024, 590, INDIGO), f"{XC}/AppIcon.appiconset/AppIcon-512@2x.png", 1024); sin_alfa(f"{XC}/AppIcon.appiconset/AppIcon-512@2x.png", INDIGO)
# Pantalla de arranque del iPhone: papel con el símbolo en índigo; en modo oscuro, tinta con el símbolo en blanco
for nombre, fondo, plantas in (("splash-2732x2732.png", PAPEL, INDIGO), ("splash-oscuro-2732x2732.png", TINTA, BLANCO)):
    png(svg(2732, 420, fondo, plantas), f"{XC}/Splash.imageset/{nombre}", 2732); sin_alfa(f"{XC}/Splash.imageset/{nombre}", fondo)
print("Listo: íconos de Android e iPhone y pantalla de arranque del iPhone.")
