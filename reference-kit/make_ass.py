"""Gera calibracao.ass: uma cena de 4 s para cada recurso do YTSubConverter.

O vídeo de teste (build.ps1) mostra o número da cena no canto, então cada
captura do YouTube pode ser ligada a uma cena desta lista.
Uso: python make_ass.py  ->  escreve calibracao.ass ao lado deste arquivo.
"""
from pathlib import Path

SCENE_LEN = 4.0
GAP = 0.2

STYLES = [
    # Nome, fonte, tam, primária, secundária, contorno, fundo, b, i, u, borderstyle, outline, shadow, an
    ("Default",         "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H00000000", "&H00000000", 0, 0, 0, 1, 0, 0, 2),
    ("Glow",            "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H00000000", "&H00000000", 0, 0, 0, 1, 3, 0, 2),
    ("YTSoftShadow",    "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H00000000", "&H00000000", 0, 0, 0, 1, 0, 2, 2),
    ("YTHardShadow",    "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H00000000", "&H00000000", 0, 0, 0, 1, 0, 2, 2),
    ("YTBevel",         "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H00000000", "&H00000000", 0, 0, 0, 1, 0, 2, 2),
    ("YTGlow",          "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H0000A5FF", "&H0000A5FF", 0, 0, 0, 1, 0, 2, 2),
    ("Box",             "Roboto", 60, "&H00FFFFFF", "&H000000FF", "&H80993300", "&H00000000", 0, 0, 0, 3, 2, 0, 2),
    ("KaraNativo",      "Roboto", 60, "&H00FFFFFF", "&HFF000000", "&H00000000", "&H00000000", 0, 0, 0, 1, 3, 0, 2),
    ("KaraCor",         "Roboto", 60, "&H0000FFFF", "&H00FFFFFF", "&H00000000", "&H00000000", 0, 0, 0, 1, 3, 0, 2),
]

FONTS = ["Roboto", "Courier New", "Times New Roman", "Lucida Console",
         "Comic Sans MS", "Monotype Corsiva", "Carrois Gothic SC"]

# Cada cena: (título para o roteiro, [(estilo, texto), ...])
SCENES = [
    ("Default simples, embaixo no centro", [
        ("Default", "Cena 1 - legenda Default simples"),
    ]),
    ("As 7 fontes permitidas pelo YouTube", [
        ("Default", rf"{{\an4\pos(120,{180 + i * 120})\fn{f}}}{i + 1}. {f} - AaBbCc 123")
        for i, f in enumerate(FONTS)
    ]),
    ("Tamanhos: 45 (75%), 60, 90, 120, 180", [
        ("Default", r"{\an7\pos(80,80)\fs45}fs45 tamanho mínimo"),
        ("Default", r"{\an7\pos(80,180)\fs60}fs60 tamanho padrão"),
        ("Default", r"{\an7\pos(80,300)\fs90}fs90 grande"),
        ("Default", r"{\an7\pos(80,460)\fs120}fs120 maior"),
        ("Default", r"{\an7\pos(80,680)\fs180}fs180 enorme"),
    ]),
    ("Os 9 alinhamentos (\\an1 a \\an9), sem \\pos", [
        ("Default", rf"{{\an{a}}}an{a}") for a in range(1, 10)
    ]),
    ("Posições com \\pos: cantos, centro e fora do centro (teste do modo teatro)", [
        ("Default", r"{\an7\pos(0,0)}canto sup. esq."),
        ("Default", r"{\an9\pos(1920,0)}canto sup. dir."),
        ("Default", r"{\an1\pos(0,1080)}canto inf. esq."),
        ("Default", r"{\an3\pos(1920,1080)}canto inf. dir."),
        ("Default", r"{\an5\pos(960,540)}centro"),
        ("Default", r"{\an5\pos(300,540)}fora esq."),
        ("Default", r"{\an5\pos(1620,540)}fora dir."),
    ]),
    ("Cores e formatação: \\c, \\b, \\i, \\u", [
        ("Default", r"{\an8\pos(960,200)}{\c&H0000FF&}vermelho {\c&H00FF00&}verde {\c&HFF0000&}azul {\c&H00FFFF&}amarelo"),
        ("Default", r"{\an8\pos(960,400)}{\b1}negrito{\b0} {\i1}itálico{\i0} {\u1}sublinhado{\u0}"),
        ("Default", r"{\an8\pos(960,600)}{\b1\i1\c&HFF00FF&}negrito itálico magenta"),
    ]),
    ("Transparência do texto: \\1a 00, 80, C0", [
        ("Default", r"{\an8\pos(960,250)\1a&H00&}alpha 00 (opaco)"),
        ("Default", r"{\an8\pos(960,450)\1a&H80&}alpha 80 (metade)"),
        ("Default", r"{\an8\pos(960,650)\1a&HC0&}alpha C0 (quase invisível)"),
    ]),
    ("Tipos de sombra: glow pelo contorno, soft, hard, bevel, glow colorido", [
        ("Glow",         r"{\an7\pos(80,120)}Contorno 3 = glow"),
        ("YTSoftShadow", r"{\an7\pos(80,300)}YTSoftShadow"),
        ("YTHardShadow", r"{\an7\pos(80,480)}YTHardShadow"),
        ("YTBevel",      r"{\an7\pos(80,660)}YTBevel"),
        ("YTGlow",       r"{\an7\pos(80,840)}YTGlow laranja"),
    ]),
    ("Caixa de fundo (BorderStyle 3), azul com alpha 80", [
        ("Box", "Legenda com caixa de fundo"),
        ("Box", r"{\an8}Caixa no topo\Ncom duas linhas"),
    ]),
    ("Texto escuro (YTSubConverter cria cópia clara invisível para celular)", [
        ("Box", r"{\c&H202020&\3c&HE0E0E0&}texto escuro em caixa clara"),
    ]),
    ("Karaokê nativo (\\2a FF: sílabas não cantadas ocultas)", [
        ("KaraNativo", r"{\k40}Ka{\k40}ra{\k40}o{\k40}kê {\k60}na{\k60}ti{\k80}vo {\k100}do {\k100}YT"),
    ]),
    ("Karaokê por cor (secundária branca, primária amarela)", [
        ("KaraCor", r"{\k40}Ka{\k40}ra{\k40}o{\k40}kê {\k60}por {\k120}cor {\k100}a{\k100}qui"),
    ]),
    ("Karaokê \\ytktFade e cursor", [
        ("KaraCor", r"{\an8\ytktFade}{\k50}Fa{\k50}de {\k80}ka{\k80}ra{\k80}o{\k80}kê"),
        ("KaraCor", r"{\ytkt(Cursor,◄)}{\k60}com {\k60}cur{\k60}sor {\k120}aqui"),
    ]),
    ("Fades: \\fad(500,500) e \\fade complexo", [
        ("Glow", r"{\an8\fad(500,500)}fad 500/500 com contorno"),
        ("Default", r"{\fade(255,0,255,0,800,2600,3500)}fade complexo"),
    ]),
    ("Movimento: \\move da esquerda para a direita", [
        ("Default", r"{\an5\move(300,540,1620,540)}move →"),
        ("Default", r"{\an5\move(960,900,960,200,500,3000)}move ↑ (500-3000 ms)"),
    ]),
    ("Animação \\t: cor e tamanho", [
        ("Default", r"{\an5\pos(960,400)\t(0,3000,\c&H0000FF&)}cor branco → vermelho"),
        ("Default", r"{\an5\pos(960,700)\fs45\t(0,3000,\fs120)}tamanho 45 → 120"),
    ]),
    ("Ruby e texto vertical (só PC)", [
        ("Default", r"{\an8\ytruby}これは[漢/かん][字/じ]です"),
        ("Default", r"{\an6\pos(1700,540)\ytvert9}縦書きのテスト"),
        ("Default", r"{\an2}x{\ytsup}2{\ytsur} + H{\ytsub}2{\ytsur}O"),
    ]),
    ("Efeitos: \\ytshake e \\ytchroma", [
        ("Glow", r"{\an8\ytshake(20)}tremendo (shake 20)"),
        ("Glow", r"{\ytchroma}aberração cromática"),
    ]),
    ("Quebra de linha: \\N manual e linha longa automática", [
        ("Default", r"{\an8}Primeira linha\NSegunda linha\NTerceira linha"),
        ("Default", "Esta é uma linha bem longa para ver como o YouTube quebra o texto automaticamente quando passa da largura do vídeo em cada visão"),
    ]),
    ("Linhas simultâneas no topo e embaixo (movem ao passar o mouse)", [
        ("Default", r"{\an8}topo (desce com o mouse)"),
        ("Default", r"{\an5}meio (fica parado)"),
        ("Default", "embaixo (sobe com o mouse)"),
    ]),
    ("Texto longo padrão para testar as opções de legenda do espectador", [
        ("Default", r"Capture esta cena depois de mudar\Nfonte, tamanho, cor e fundo nas configurações do YT"),
    ]),
]


def ts(seconds: float) -> str:
    cs = round(seconds * 100)
    h, cs = divmod(cs, 360000)
    m, cs = divmod(cs, 6000)
    s, cs = divmod(cs, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def main() -> None:
    out = [
        "[Script Info]",
        "; Kit de calibração do preview do YouTube — Aegisub Tensho Edition",
        "; Gerado por make_ass.py; não edite à mão.",
        "Title: Calibração YTT",
        "ScriptType: v4.00+",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "PlayResX: 1920",
        "PlayResY: 1080",
        "YCbCr Matrix: TV.709",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding",
    ]
    for (name, font, size, c1, c2, c3, c4, b, i, u, bs, ol, sh, an) in STYLES:
        out.append(f"Style: {name},{font},{size},{c1},{c2},{c3},{c4},{-b},{-i},{-u},0,100,100,0,0,"
                   f"{bs},{ol},{sh},{an},40,40,40,1")
    out += ["", "[Events]",
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
    roteiro = []
    for n, (title, lines) in enumerate(SCENES, start=1):
        start, end = (n - 1) * SCENE_LEN, n * SCENE_LEN - GAP
        roteiro.append(f"| {n} | {ts(start)} | {title} |")
        for style, text in lines:
            out.append(f"Dialogue: 0,{ts(start)},{ts(end)},{style},cena{n},0,0,0,,{text}")
    here = Path(__file__).parent
    (here / "calibracao.ass").write_text("\n".join(out) + "\n", encoding="utf-8-sig")
    (here / "cenas.md").write_text(
        "| Cena | Início | O que testa |\n| :--- | :--- | :--- |\n" + "\n".join(roteiro) + "\n",
        encoding="utf-8")
    print(f"{len(SCENES)} cenas, {len(SCENES) * SCENE_LEN:.0f} s")


if __name__ == "__main__":
    main()
