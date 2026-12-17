-- Teste do loader empacotado contra a pasta stage (?data = stage), com Aegisub falso.
-- Uso: luajit test_stage.lua <stage> <pasta_user_temporaria>
local stage, user = arg[1], arg[2]
local fails = 0
local function check(c, m) print((c and "PASS " or "FAIL ") .. m); if not c then fails = fails + 1 end end
os.execute('mkdir "' .. user .. '" >nul 2>nul')

local macros, shown, curl = {}, {}, 0
aegisub = {
    decode_path = function(p)
        if p == "?user" then return user elseif p == "?data" then return stage
        elseif p == "?temp" then return user end
        return p
    end,
    register_macro = function(n, d, f) macros[#macros + 1] = {name = n, fn = f} end,
    cancel = function() end,
    dialog = { display = function(gui, b) shown[#shown + 1] = gui; return nil end },
}
local real_exec = os.execute
os.execute = function(c) if tostring(c):find("curl", 1, true) then curl = curl + 1 end return real_exec(c) end
local real_popen = io.popen
io.popen = function(c, ...) if tostring(c):find("curl", 1, true) then curl = curl + 1 end return real_popen(c, ...) end

local f = assert(io.open(stage .. "\\automation\\autoload\\TenshoScripts.lua", "rb")); local src = f:read("*a"); f:close()
assert(loadstring(src, "loader"))()
check(TENSHO_EDITION == true, "TENSHO_EDITION detectado em ?data = stage")
check(#macros == 17, "17 macros registradas (menu mestre + 16 ferramentas): " .. #macros)
local shake
for _, m in ipairs(macros) do if m.name == "TenshoScripts/Shake" then shake = m end end
check(shake ~= nil, "macro TenshoScripts/Shake existe")
pcall(shake.fn, {}, {1}, 1)
check(type(tensho_shake_gui) == "function", "modulo carregado de stage\\automation\\tensho (tensho_shake_gui definido)")
check(type(T) == "function" and T("tool_fade") ~= "tool_fade", "i18n real carregado")
check(curl == 0, "nenhum curl (auto-update desligado no Edition)")
local f2 = io.open(user .. "\\TenshoScripts\\core\\i18n.lua", "rb")
check(f2 == nil, "nada baixado/copiado para ?user\\TenshoScripts")
if f2 then f2:close() end
os.exit(fails == 0 and 0 or 1)
