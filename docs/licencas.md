# Auditoria de licenças do build Windows

> **Não é parecer jurídico.** É um levantamento técnico do que o build realmente compila e distribui, com base nos arquivos de licença dos subprojetos baixados pelo Meson. Antes de distribuir publicamente (ou de vender a DLL da Fase 3), vale uma revisão de quem entenda do assunto.

Escopo: o `aegisub.exe` gerado por `dist/build-aegisub.ps1` (argumentos do job "Windows MSVC Release" do `ci.yml`, mais `-Denable_update_checker=false -Dcredit="Tensho Edition"`) e o que o portátil (`ninja win-portable`) acrescenta ao lado dele. Versões dos subprojetos: as dos `.wrap` do branch `tensho` (base `migration06-01`, commit `aff013f`). Caminhos abaixo são relativos a `aegisub/subprojects/` (submódulo, depois de `meson setup`).

Confirmado no build (`dist-build/aegisub-build/acconf.h` e logs do `meson setup`): `WITH_CSRI`, `WITH_DIRECTSOUND`, `WITH_FFMS2`, `WITH_HUNSPELL`, `WITH_UCHARDET`, `WITH_INTERNAL_WXWIDGETS`. **Não** entram: `WITH_FFTW3` (nenhum fftw3 achado no Windows), `WITH_AVISYNTH`, OpenAL, PortAudio, PulseAudio, ALSA, libcurl (o update checker está desligado). ffmpeg: `CONFIG_GPL 0`, `CONFIG_VERSION3 0`, `CONFIG_NONFREE 0` (`dist-build/aegisub-build/subprojects/ffmpeg/config.h`).

## Tabela

`default_library=static`: tudo que está no binário é ligado **estaticamente** ao `aegisub.exe`, exceto o que está marcado como arquivo separado.

| Componente | Versão | Licença | Como entra | Licença no repositório |
| :--- | :--- | :--- | :--- | :--- |
| Aegisub (nosso fork) | 3.5.1 / migration06 | BSD de 3 cláusulas | próprio código | `aegisub/LICENCE` |
| `src/MatroskaParser.c` | — | BSD (licenciado pelo autor) | estático | `aegisub/LICENCE` |
| `src/gl/glext.h` | — | MIT | só cabeçalho | `aegisub/LICENCE` |
| `src/avisynth.h` | — | **GPL** | cabeçalho; só compilado com `WITH_AVISYNTH` (desligado) | cabeçalho do arquivo |
| wxWidgets (`wxmono`) | master | wxWindows Library Licence 3.1 (LGPL 2 + exceção que libera distribuir binários sob termos próprios) | estático | `wxWidgets/docs/licence.txt`, `wxWidgets/docs/lgpl.txt` |
| libs embutidas no wx: libpng, libjpeg, libwebp, expat, PCRE2, zlib (vem do Meson) | — | permissivas (PNG Ref. Lib. v2, IJG, BSD, MIT, BSD, zlib) | estático | `wxWidgets/src/png/LICENSE`, `wxWidgets/src/expat/expat/COPYING`, `wxWidgets/3rdparty/pcre/LICENCE.md` |
| Scintilla / Lexilla (stc) | — | licença tipo HPND (Neil Hodgson) | estático | `wxWidgets/src/stc/scintilla/License.txt` |
| Boost | 1.83.0 | Boost Software License 1.0 | estático (só as libs usadas) | `boost_1_83_0/LICENSE_1_0.txt` |
| ICU | 67.1 | Unicode License | estático | `icu/LICENSE` |
| Tabler Icons (subconjunto de 66 SVG em `aegisub/src/tensho/icons/`) | 3.59.0 | MIT (© Paweł Kuna) | embutido como texto no binário (`icons_data.inc`); texto da licença em `licencas\TablerIcons-LICENSE-MIT.txt` no instalador | `aegisub/src/tensho/icons/LICENSE-tabler.txt` |
| LuaJIT | 2.1 (04dca79) | MIT | estático | `LuaJIT-*/COPYRIGHT` |
| luabins | — | MIT | estático | `luabins/COPYRIGHT` |
| libass | 0.17.5 | ISC | estático | `libass/COPYING` |
| FreeType | 2.14.3 | FreeType License (FTL) ou GPLv2, à escolha | estático | `freetype2/docs/FTL.TXT`, `freetype2/docs/GPLv2.TXT` |
| HarfBuzz | 14.5.1 | "Old MIT" | estático | `harfbuzz/COPYING` |
| **FriBidi** | 1.0.17 | **LGPL 2.1** | estático (via libass) | `fribidi/COPYING` |
| **GNU libiconv** (`iconv`) | — | **LGPL** (a biblioteca; o `COPYING` da pasta é o GPLv3 do pacote) | estático | `iconv/COPYING`, `iconv/meson.build` (`license: 'LGPL'`) |
| **FFmpeg** (libavformat/codec/util/swscale/swresample) | meson-8.1 | **LGPL 2.1+** (configuração sem `--enable-gpl`) | estático (via ffms2) | `ffmpeg/LICENSE.md`, `ffmpeg/COPYING.LGPLv2.1` |
| dav1d | 1.5.4 | BSD de 2 cláusulas | estático (via ffmpeg) | `dav1d/COPYING` |
| FFMS2 | head | MIT (o binário herda a licença do ffmpeg usado: aqui LGPL) | estático | `ffms2/COPYING` |
| Hunspell | 1.7.2 | MPL 1.1 / GPL 2+ / LGPL 2.1+ (tripla, usa-se a MPL ou a LGPL) | estático | `hunspell-1.7.2/COPYING`, `hunspell-1.7.2/COPYING.MPL` |
| uchardet | 0.0.8 | MPL 1.1 / GPL / LGPL (tripla) | estático | `uchardet-0.0.8/COPYING` |
| CSRI (`subprojects/csri`) | — | BSD de 3 cláusulas | estático | `csri/LICENSE` |
| DirectSound, comctl32, etc. | — | componentes do Windows | dinâmico (sistema) | — |
| fftw3 | — | **GPL 2+** | **não entra** (ver abaixo) | — |
| libcurl | 8.12.1 | licença tipo MIT (curl) | **não entra** (update checker desligado) | — |
| nasm | 3.01 | BSD de 2 cláusulas | só ferramenta de build | `nasm-3.01/LICENSE` |
| googletest | 1.17.0 | BSD de 3 cláusulas | só testes | — |

Arquivos separados que o `win-portable` põe ao lado do exe:

| Arquivo | Licença | Observação |
| :--- | :--- | :--- |
| `csri/VSFilter.dll` (xy-VSFilter, pinterf) | **GPL 2** (`installer-deps/VSFilter/License.txt`) | DLL separada, carregada em tempo de execução pelo CSRI. É código GPL **distribuído junto**; ver "Se quisermos evitar GPL" |
| `Microsoft.CRT/VC_redist.x64.exe` | licença de redistribuição da Microsoft | redistribuível |
| `automation/include/l0/DependencyControl*` | MIT (projeto TypesettingTools/DependencyControl; o zip da release não traz arquivo de licença, confirmar no repositório) | scripts |
| `dictionaries/en_US.*` | dicionário Hunspell/MPL-LGPL da distribuição en_US (ver o repositório Aegisub-dictionaries) | dados |
| Scripts de `automation/autoload` e `automation/include` do Aegisub (karaskel, cleantags, etc.) | BSD (Aegisub) ou a licença no cabeçalho de cada arquivo | scripts |

## Conclusão

1. **O binário final é GPL?** Não, na configuração atual. O Aegisub é BSD e nenhum componente estático é GPL: FFmpeg está em LGPL (`CONFIG_GPL 0`), o FFTW não entra, e o que tem licença tripla (Hunspell, uchardet) pode ser usado sob MPL/LGPL. O resultado é um binário que mistura BSD, MIT/ISC/Zlib e **LGPL** (FFmpeg, FriBidi, libiconv) mais a exceção do wxWindows. A parte LGPL liga estaticamente, então o que se deve cumprir é: avisar e incluir os textos das licenças (o instalador já copia `licencas\`; falta acrescentar as licenças LGPL/MPL acima), oferecer o código-fonte dessas bibliotecas (ele está nos subprojetos, nas versões dos `.wrap`) e permitir religar o programa com versões modificadas delas (para a LGPL estática isso costuma significar disponibilizar o build reprodutível ou os objetos; o nosso repositório e o `build-aegisub.ps1` cobrem a parte do build, mas isso precisa de revisão).
2. **GPL que continua indo na pasta:** o `VSFilter.dll` (GPL 2) do portátil. Ele é um arquivo à parte, carregado pelo CSRI; não torna o `aegisub.exe` GPL, mas é GPL distribuído no mesmo pacote (o que exige oferecer o código-fonte dele e o texto da licença) e é um ponto delicado se alguma DLL nossa for carregada pelo mesmo caminho. O zip da Migration 06 já traz esse DLL; o nosso portátil idem (lista de arquivos idêntica).
3. **Dá para distribuir uma DLL fechada (Fase 3) carregada pelo Aegisub?** Em princípio sim. O Aegisub é BSD (permite código fechado) e as bibliotecas LGPL ligadas estaticamente não "contaminam" um módulo separado que não as inclui nem é derivado delas. Condições práticas: (a) a DLL não pode ligar nenhum código GPL (nem FFTW, nem ffmpeg com `--enable-gpl`, nem o código do VSFilter); (b) se ela usar FFmpeg, FriBidi ou libiconv, deve fazê-lo como LGPL (ligação dinâmica ou cumprindo os mesmos termos acima), sem copiar código; (c) a DLL deve ser carregada por interface própria (por exemplo, uma API C ou um módulo Lua/FFI) e **não** pelo mecanismo de CSRI, para não se misturar com o VSFilter GPL; (d) o fork em si continua com a licença BSD dos arquivos originais, então as modificações no `aegisub/` podem ser fechadas ou abertas, à escolha (a atribuição BSD permanece).
4. **Opções de build que evitam GPL (ou risco de GPL) e o que se perde:**
   - `-Dfftw3=disabled` — evita o único GPL "estático" que poderia entrar (FFTW é GPL 2+; no Windows hoje ele nem é achado). Perde: nada de funcional, o Aegisub usa o FFT próprio (`src/fft.cpp`, BSD), só um pouco mais lento no espectro de áudio. O CI do macOS do próprio projeto já usa essa opção.
   - Manter `ffmpeg:gpl=disabled` (padrão do wrap): perde os decodificadores/filtros só-GPL (x264/x265 etc., que o Aegisub não usa para decodificar).
   - `-Davisynth=disabled` (padrão: não entra no Windows). Perde: suporte a AviSynth como fonte de vídeo.
   - Não distribuir o `csri/VSFilter.dll` (ajustar o `create-portable.ps1` ou o stage do `build.ps1`). Perde: a renderização de legendas via VSFilter/xy-VSFilter como alternativa ao libass (útil para comparar com o que um player com VSFilter mostra); o libass continua sendo o renderizador padrão. Remove o único GPL distribuído no pacote.
   - `-Dcsri=disabled` — se o VSFilter sair, o CSRI deixa de ser necessário. Perde: a seleção do renderizador CSRI no vídeo.
   - Para o aviso LGPL ficar mais simples, trocar FFmpeg/FriBidi/iconv de estático para DLL (`default_library=shared` nesses subprojetos) deixa a religação trivial, ao custo de mais arquivos na pasta e do build menos padronizado que o do CI.

## Arte, ícones e marca

- O logo, a tela de abertura, o ícone do aplicativo e os ícones de arquivo do Tensho Edition são artes originais geradas por `logo/make_logo.py` (`logo/logo-tensho.svg`); o banner do README (`docs/img/banner.png`) é o mesmo `logo/banner.png`.
- No fork, o commit `172c9c158` substituiu `src/bitmaps/misc/splash.png`, `src/bitmaps/misc/wxicon.png` e `src/bitmaps/windows/icon.ico` pelos ícones/imagens do Tensho; o instalador usa `dist/files/icons/aegisub-tensho.ico` e `ass.ico`, também originais.
- Os demais ícones de interface herdados do Aegisub continuam sob a licença BSD do projeto; os ícones da barra lateral e o conjunto Tabler têm licença própria (MIT, ver `TablerIcons-LICENSE-MIT.txt`).
- O Aegisub Tensho Edition é um fork não oficial, sem afiliação nem endosso do Projeto Aegisub ou do arch1t3cht. O aviso aparece no README, no About do aplicativo, no `NOTICE.txt` e no `LEIA-ME.txt`.

## Pendências desta auditoria

- Copiar para `licencas\` do instalador os textos LGPL 2.1 (FFmpeg/FriBidi/iconv), MPL 1.1 e a licença do wxWindows, e um `NOTICE` com a lista acima. **Feito:** `dist/files/licencas\` é copiado por `dist/build.ps1`.
- Decidir se o `VSFilter.dll` continua no pacote.
- Confirmar a licença do DependencyControl e do dicionário `en_US` direto nos repositórios de origem.
- Revisão jurídica antes de qualquer distribuição paga.
