-- version: 0.3.0
-- Tensho Preview YT: manda a legenda do Aegisub para o companion (TenshoPreview.exe),
-- que mostra como ela fica no player do YouTube. Comunicação por arquivos em
-- %APPDATA%\TenshoEdition\preview\ (live.ass + command.json), sem rede e sem console.

script_name = "Tensho Preview YT"
script_description = "Preview da legenda como no YouTube, em janela separada"
script_author = "Tensho Edition"
script_version = "0.3.0"

local MENU = "Tensho/Preview YT/"

-- ---------------------------------------------------------------------------
-- Textos das mensagens (pt padrão, en se tensho_global.conf tiver lang:en). Os nomes das
-- macros são fixos em português para os binds não mudarem com o idioma.
-- ---------------------------------------------------------------------------
local msgs = {
  pt = {
    abrir = "Abrir", atualizar = "Atualizar", seek = "Ir para o frame atual",
    abrir_desc = "Abre o preview do YouTube com a legenda e o vídeo atuais",
    atualizar_desc = "Envia a legenda atual para o preview já aberto",
    seek_desc = "Leva o preview ao frame atual do Aegisub e atualiza a legenda",
    upd_desc = "Verifica se há uma versão nova do Aegisub Tensho Edition (abre o companion e mostra o resultado)",
    err_write = "Não foi possível gravar em %s\n",
    err_dir = "Não foi possível criar a pasta de troca: %s\n",
    err_serialize = "Falha ao serializar a legenda: %s\n",
    ask_exe = "Selecione o TenshoPreview.exe",
    err_noexe = "TenshoPreview.exe não definido; o preview não foi aberto.\n",
    err_exe_missing = "TenshoPreview.exe não encontrado em %s\n",
    err_start = "Não foi possível iniciar o TenshoPreview.exe\n",
  },
  en = {
    abrir = "Open", atualizar = "Update", seek = "Go to current frame",
    abrir_desc = "Opens the YouTube preview with the current subtitles and video",
    atualizar_desc = "Sends the current subtitles to the already open preview",
    seek_desc = "Moves the preview to Aegisub's current frame and updates the subtitles",
    upd_desc = "Checks for a new Aegisub Tensho Edition version (opens the companion and shows the result)",
    err_write = "Could not write to %s\n",
    err_dir = "Could not create the exchange folder: %s\n",
    err_serialize = "Failed to serialize the subtitles: %s\n",
    ask_exe = "Select TenshoPreview.exe",
    err_noexe = "TenshoPreview.exe not set; preview was not opened.\n",
    err_exe_missing = "TenshoPreview.exe not found at %s\n",
    err_start = "Could not start TenshoPreview.exe\n",
  },
}

-- ---------------------------------------------------------------------------
-- Configuração (?user\tensho_global.conf, formato chave:valor, compartilhado com o TenshoScripts)
-- ---------------------------------------------------------------------------
local function conf_path()
  return aegisub.decode_path("?user") .. "\\tensho_global.conf"
end

local function read_conf()
  local cfg = {}
  local f = io.open(conf_path(), "r")
  if f then
    for line in f:lines() do
      local k, v = line:match("^([^:]+):(.*)$")
      if k then cfg[k] = v:gsub("[\r\n]+$", "") end
    end
    f:close()
  end
  return cfg
end

-- Atualiza só a chave pedida, preservando as outras linhas do arquivo.
local function save_conf_key(key, value)
  local lines, found = {}, false
  local f = io.open(conf_path(), "r")
  if f then
    for line in f:lines() do
      line = line:gsub("\r$", "")
      local k = line:match("^([^:]+):")
      if k == key then
        lines[#lines + 1] = key .. ":" .. value
        found = true
      else
        lines[#lines + 1] = line
      end
    end
    f:close()
  end
  if not found then lines[#lines + 1] = key .. ":" .. value end
  local out = io.open(conf_path(), "w")
  if out then
    out:write(table.concat(lines, "\n"), "\n")
    out:close()
  end
end

local function tr(key, ...)
  local lang = read_conf().lang == "en" and "en" or "pt"
  local s = msgs[lang][key] or msgs.pt[key] or key
  if select("#", ...) > 0 then return s:format(...) end
  return s
end

-- ---------------------------------------------------------------------------
-- Pasta de troca
-- ---------------------------------------------------------------------------
local function exchange_dir()
  -- Sempre por usuário em %APPDATA%\TenshoEdition\preview (o companion usa a mesma pasta). No Edition
  -- ?user é a pasta da instalação, então não dá para derivar a pasta de troca dele.
  local env = os.getenv("APPDATA")
  if env and env ~= "" then return (env:gsub("[\\/]+$", "")) .. "\\TenshoEdition\\preview" end
  -- Sem a variável: ?user = %APPDATA%\Aegisub; sobe um nível
  local user = aegisub.decode_path("?user"):gsub("[\\/]+$", "")
  local appdata = user:match("^(.*)[\\/][^\\/]+$") or user
  return appdata .. "\\TenshoEdition\\preview"
end

-- Grava num .tmp e renomeia: o companion nunca lê um arquivo pela metade.
-- O rename do Windows não sobrescreve, então remove o destino antes (janela de microssegundos;
-- o companion trata arquivo ausente e tenta de novo).
local function write_atomic(dir, name, content)
  local final = dir .. "\\" .. name
  local tmp = final .. ".tmp"
  local f = io.open(tmp, "wb")
  if not f then
    os.execute('mkdir "' .. dir .. '" >nul 2>nul') -- só na primeira vez (a pasta ainda não existe)
    f = io.open(tmp, "wb")
    if not f then
      aegisub.log(tr("err_dir", dir))
      return false
    end
  end
  f:write(content)
  f:close()
  os.remove(final)
  local ok = os.rename(tmp, final)
  if not ok then
    aegisub.log(tr("err_write", final))
    return false
  end
  return true
end

-- ---------------------------------------------------------------------------
-- Serialização da legenda (sem depender de sel)
-- ---------------------------------------------------------------------------
local STYLE_FORMAT = "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
  .. "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
  .. "Alignment, MarginL, MarginR, MarginV, Encoding"
local EVENT_FORMAT = "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"

local function b2n(v)
  if type(v) == "boolean" then return v and -1 or 0 end
  return v or 0
end

local function ass_time(ms)
  ms = math.floor((ms or 0) / 10 + 0.5) * 10
  local cs = math.floor(ms / 10) % 100
  local s = math.floor(ms / 1000) % 60
  local m = math.floor(ms / 60000) % 60
  local h = math.floor(ms / 3600000)
  return ("%d:%02d:%02d.%02d"):format(h, m, s, cs)
end

-- Plano B caso a linha não tenha `raw` neste build.
local function style_raw(l)
  return ("Style: %s,%s,%s,%s,%s,%s,%s,%d,%d,%d,%d,%s,%s,%s,%s,%d,%s,%s,%d,%d,%d,%d,%d"):format(
    l.name, l.fontname, tostring(l.fontsize), l.color1, l.color2, l.color3, l.color4,
    b2n(l.bold), b2n(l.italic), b2n(l.underline), b2n(l.strikeout),
    tostring(l.scale_x), tostring(l.scale_y), tostring(l.spacing), tostring(l.angle),
    l.borderstyle, tostring(l.outline), tostring(l.shadow), l.align,
    l.margin_l, l.margin_r, l.margin_t, l.encoding)
end

local function dialogue_raw(l)
  return ("%s: %d,%s,%s,%s,%s,%d,%d,%d,%s,%s"):format(
    l.comment and "Comment" or "Dialogue", l.layer, ass_time(l.start_time), ass_time(l.end_time),
    l.style, l.actor, l.margin_l, l.margin_r, l.margin_t, l.effect, l.text)
end

local function line_raw(l)
  if l.raw and l.raw ~= "" then return l.raw end
  if l.class == "info" then return l.key .. ": " .. l.value end
  if l.class == "style" then return style_raw(l) end
  if l.class == "dialogue" then return dialogue_raw(l) end
  return nil
end

local function video_resolution()
  local ok, w, h = pcall(aegisub.video_size)
  if ok and type(w) == "number" and w > 0 then return w, h end
  return 1920, 1080
end

-- Devolve o texto ASS completo (Script Info, estilos, eventos). Pula fontes/gráficos embutidos
-- e dados extras do Aegisub.
local function serialize(subs)
  local out = {}
  local section = nil
  local have_x, have_y = false, false
  local info_open = false

  local function close_info()
    if not info_open then return end
    local w, h = video_resolution()
    if not have_x then out[#out + 1] = "PlayResX: " .. w end
    if not have_y then out[#out + 1] = "PlayResY: " .. h end
    info_open = false
  end

  for i = 1, #subs do
    local l = subs[i]
    local sec = l.section
    if sec ~= section then
      close_info()
      section = sec
      if sec == "[Script Info]" then
        out[#out + 1] = sec
        info_open = true
      elseif sec == "[V4+ Styles]" or sec == "[V4 Styles]" then
        out[#out + 1] = ""
        out[#out + 1] = sec
        out[#out + 1] = STYLE_FORMAT
      elseif sec == "[Events]" then
        out[#out + 1] = ""
        out[#out + 1] = sec
        out[#out + 1] = EVENT_FORMAT
      end
    end
    if sec == "[Script Info]" or sec == "[V4+ Styles]" or sec == "[V4 Styles]" or sec == "[Events]" then
      local raw = line_raw(l)
      if raw then
        if sec == "[Script Info]" then
          if raw:match("^PlayResX:") then have_x = true end
          if raw:match("^PlayResY:") then have_y = true end
        end
        out[#out + 1] = raw
      end
    end
  end
  close_info()

  -- sem [Script Info] no arquivo: cria um mínimo com a resolução
  if #out == 0 or out[1] ~= "[Script Info]" then
    local w, h = video_resolution()
    table.insert(out, 1, "PlayResY: " .. h)
    table.insert(out, 1, "PlayResX: " .. w)
    table.insert(out, 1, "[Script Info]")
    table.insert(out, 4, "")
  end
  return table.concat(out, "\r\n") .. "\r\n"
end

-- ---------------------------------------------------------------------------
-- Vídeo / tempo / fps (tudo opcional: sem vídeo ou sem a API, segue sem eles)
-- ---------------------------------------------------------------------------
local function file_exists(p)
  local f = p and io.open(p, "rb")
  if f then f:close() return true end
  return false
end

local function video_info()
  local info = { video = "", ms = nil, fps = nil, frame = nil }
  if aegisub.project_properties then
    local ok, props = pcall(aegisub.project_properties)
    if ok and type(props) == "table" then
      local vf = props.video_file
      if type(vf) == "string" and vf ~= "" and vf:sub(1, 1) ~= "?" and file_exists(vf) then
        info.video = vf
      end
      local pos = props.video_position
      if type(pos) == "number" and aegisub.ms_from_frame then
        local okm, ms = pcall(aegisub.ms_from_frame, pos)
        if okm and ms then info.ms, info.frame = ms, pos end
      end
    end
  end
  if aegisub.ms_from_frame then
    local ok, ms = pcall(aegisub.ms_from_frame, 1000)
    local ok0, ms0 = pcall(aegisub.ms_from_frame, 0)
    if ok and ok0 and ms and ms0 and ms > ms0 then
      info.fps = 1000 * 1000 / (ms - ms0)
    end
  end
  return info
end

-- ---------------------------------------------------------------------------
-- Comando
-- ---------------------------------------------------------------------------
local last_seq = 0
local function next_seq()
  -- crescente entre sessões do Aegisub (base no relógio) e dentro da sessão (+1)
  last_seq = math.max(last_seq + 1, os.time() * 1000)
  return last_seq
end

local function json_str(s)
  s = s:gsub('[%c\\"]', function(c)
    if c == "\\" then return "\\\\" end
    if c == '"' then return '\\"' end
    if c == "\n" then return "\\n" end
    if c == "\r" then return "\\r" end
    if c == "\t" then return "\\t" end
    return ("\\u%04x"):format(c:byte())
  end)
  return '"' .. s .. '"'
end

local function json_num(n)
  if n == nil then return "null" end
  if n == math.floor(n) then return ("%.0f"):format(n) end
  return ("%.6f"):format(n)
end

local function build_command(cmd, info, with_video, with_time)
  return ("{ \"seq\": %s, \"cmd\": %s, \"video\": %s, \"ms\": %s, \"fps\": %s, \"frame\": %s }\n"):format(
    json_num(next_seq()), json_str(cmd),
    json_str(with_video and info.video or ""),
    json_num(with_time and info.ms or nil),
    json_num(info.fps), json_num(with_time and info.frame or nil))
end

-- envia live.ass e command.json; devolve true se deu certo
local function push(subs, cmd, with_video, with_time)
  local dir = exchange_dir()
  local ok, text = pcall(serialize, subs)
  if not ok then
    aegisub.log(tr("err_serialize", tostring(text)))
    return false
  end
  local info = video_info()
  if not write_atomic(dir, "live.ass", text) then return false end
  return write_atomic(dir, "command.json", build_command(cmd, info, with_video, with_time))
end

-- Descobre (ou pergunta uma vez) o caminho do TenshoPreview.exe.
local function find_exe()
  -- Edition: o instalador coloca o companion em ?data\tensho\companion; usa sem perguntar
  local data = aegisub.decode_path("?data")
  if file_exists(data .. "\\tensho-edition.json") then
    local bundled = data .. "\\tensho\\companion\\TenshoPreview.exe"
    if file_exists(bundled) then return bundled end
  end
  local cfg = read_conf()
  local exe = cfg.preview_exe
  if exe and exe ~= "" and file_exists(exe) then return exe end
  if exe and exe ~= "" then aegisub.log(tr("err_exe_missing", exe)) end
  local chosen = aegisub.dialog.open(tr("ask_exe"), "", "", "TenshoPreview.exe|TenshoPreview.exe|*.exe|*.exe", false, true)
  if not chosen or chosen == "" then
    aegisub.log(tr("err_noexe"))
    return nil
  end
  save_conf_key("preview_exe", chosen)
  return chosen
end

-- Inicia o exe direto pela API do Windows (ShellExecuteW via FFI): sem cmd.exe, sem console
-- piscando e com caminho Unicode. Se o FFI não existir, cai no `start` do cmd.
local function launch(exe, params)
  local okffi, ffi = pcall(require, "ffi")
  if okffi and ffi then
    local ok, res = pcall(function()
      pcall(ffi.cdef, [[
        int MultiByteToWideChar(unsigned int cp, unsigned long flags, const char* s, int n, wchar_t* w, int wn);
        void* ShellExecuteW(void* hwnd, const wchar_t* op, const wchar_t* file, const wchar_t* params,
                            const wchar_t* dir, int show);
      ]])
      local function wide(s)
        local n = ffi.C.MultiByteToWideChar(65001, 0, s, -1, nil, 0)
        local buf = ffi.new("wchar_t[?]", n)
        ffi.C.MultiByteToWideChar(65001, 0, s, -1, buf, n)
        return buf
      end
      local dir = exe:match("^(.*)[\\/][^\\/]+$") or ""
      local shell32 = ffi.load("shell32")
      local h = shell32.ShellExecuteW(nil, wide("open"), wide(exe), params and wide(params) or nil, wide(dir), 1)
      return tonumber(ffi.cast("intptr_t", h))
    end)
    if ok and res and res > 32 then return true end
    aegisub.log(("ShellExecuteW: %s\n"):format(tostring(res)))
  end
  local r1, r2, r3 = os.execute('start "" "' .. exe .. '"' .. (params and (" " .. params) or ""))
  if r1 == true or r1 == 0 then return true end
  aegisub.log(("os.execute: %s %s %s\n"):format(tostring(r1), tostring(r2), tostring(r3)))
  return false
end

local function macro_abrir(subs, sel, active)
  local exe = find_exe()
  if not exe then return end
  if not push(subs, "open", true, true) then return end
  -- se o companion já estiver aberto, a segunda instância só traz a janela para frente
  if not launch(exe) then aegisub.log(tr("err_start")) end
end

local function macro_atualizar(subs, sel, active)
  push(subs, "update", false, false)
end

local function macro_seek(subs, sel, active)
  push(subs, "seek", true, true)
end

-- Pede ao companion (aberto ou não) que verifique atualizações e mostre o resultado na janela.
local function macro_updates(subs, sel, active)
  local exe = find_exe()
  if not exe then return end
  if not launch(exe, "--check-updates") then aegisub.log(tr("err_start")) end
end

aegisub.register_macro(MENU .. "Abrir", tr("abrir_desc"), macro_abrir)
aegisub.register_macro(MENU .. "Atualizar", tr("atualizar_desc"), macro_atualizar)
aegisub.register_macro(MENU .. "Ir para o frame atual", tr("seek_desc"), macro_seek)
aegisub.register_macro("Tensho/Verificar atualizações", tr("upd_desc"), macro_updates)
