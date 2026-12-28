// Janela "Legendas do YouTube". Conversa com o YouTubeForm (C#) por postMessage: { id, op, ... } -> { type:'reply', id, data | error, detail }.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const lang = q.get('lang') === 'en' ? 'en' : 'pt';
  document.documentElement.dataset.theme = q.get('theme') === 'light' ? 'light' : 'dark';
  document.documentElement.lang = lang;
  const wv = window.chrome && window.chrome.webview;

  const S = {
    pt: {
      setup: 'Conecte o app ao Google', setupWhy: 'O YouTube só aceita programas registrados no Google Cloud. É grátis e você faz uma vez só:',
      s1: 'Em console.cloud.google.com, crie um projeto e ative a "YouTube Data API v3".',
      s2: 'Em "Google Auth Platform", preencha o nome do app, escolha público Externo e adicione o seu e-mail em Usuários de teste.',
      s3: 'Em Clientes, crie um cliente do tipo "App para computador" e baixe o arquivo JSON.',
      s4: 'Importe o arquivo aqui.',
      openCloud: 'Abrir o Google Cloud', importClient: 'Importar arquivo JSON',
      connect: 'Conecte um canal', connectWhy: 'O navegador vai abrir a página de login do Google. Escolha a conta e o canal; o app pede permissão para ver seus vídeos e gerenciar as legendas deles.',
      addChannel: 'Conectar canal', waiting: 'Esperando a autorização no navegador…', cancel: 'Cancelar', changeClient: 'Trocar o arquivo do Google Cloud',
      invited: 'Trabalha nas legendas de outros canais? Depois de conectar o seu, use "Adicionar canal que edito".',
      addGuest: 'Adicionar canal que edito', guestLink: 'Link do canal, @nome ou link de um vídeo dele',
      guestWhy: 'Para canais em que você é convidado no Studio (gerente, editor ou editor de legendas). O YouTube não informa quais são, então adicione cada um uma vez. Os vídeos públicos aparecem na lista e a legenda vai pelo Studio, com a sua permissão.',
      add: 'Adicionar', guestTag: 'Studio', guestNote: 'Você edita este canal pelo Studio. O app prepara a legenda e abre o vídeo lá.',
      guestTip: 'Vídeo privado ou não listado? Cole o link na busca e salve aqui.',
      saveVid: 'Salvar neste canal', saveName: 'Nome para você reconhecer', unsave: 'Tirar da lista', savedTag: 'salvo por você', savedOk: 'Vídeo salvo na lista.',
      removeGuest: 'Remover', removeQ: 'Remover {0} da lista?', removeWhy: 'Sai só desta janela, junto com os vídeos salvos nele. A sua permissão no Studio continua.',
      studioDone: 'O arquivo .ytt está aberto na pasta. No Studio, escolha o idioma, clique em Adicionar, Enviar arquivo e Com marcação de tempo.', addThis: 'Adicionar este canal',
      watch: 'Abrir no YouTube',
      approval: 'Pedir aprovação', approvalWhy: 'Você manda um link para o dono do canal. Quando ele aprovar no Google, o canal aparece aqui com controle total das legendas. O link vale 7 dias e para um canal só.',
      approvalFrom: 'Ele vai ver que o pedido é de: {0}', approvalName: 'Nome do artista (só você vê)', makeLink: 'Criar link',
      linkReady: 'Link de aprovação', linkWhy: 'Mande só para o dono do canal, em particular: o canal de quem aprovar aparece aqui.', copy: 'Copiar link', copied: 'Link copiado.',
      waitingFor: 'Aguardando', cancelAsk: 'Cancelar pedido', cancelAskQ: 'Cancelar o pedido para {0}?', cancelAskWhy: 'O link para de funcionar.', noName: 'sem nome',
      approvedNow: '{0} aprovou. O canal já está na lista.', askGone: 'O pedido para {0} venceu ou foi recusado pelo Google. Crie outro link.',
      guestAsk: 'Para enviar direto daqui, peça a aprovação do dono do canal.', approvedTag: 'aprovado',
      e_own_channel: 'Conecte primeiro o seu próprio canal: é ele que o artista vê no pedido.', e_approval_off: 'Os links de aprovação ainda não foram ativados no servidor.',
      e_approval_down: 'O servidor de aprovação não respondeu. Tente de novo em instantes.', e_approval_many: 'Há pedidos demais em aberto. Cancele alguns antes de criar outro.',
      e_approval_gone: 'Esse pedido não existe mais.', e_approval: 'O servidor recusou o pedido. Desconecte o seu canal, conecte de novo e tente outra vez.',
      e_bad_channel: 'Não achei esse canal. Use o link do canal, o @nome ou o link de um vídeo público dele.', e_private_link: 'Esse vídeo é privado e não mostra o canal. Use o link do canal ou o @nome.',
      disconnect: 'Desconectar', disconnectQ: 'Desconectar este canal?', disconnectWhy: 'A autorização é retirada da conta Google e apagada deste computador. Nada muda nos vídeos.',
      find: 'Buscar vídeo ou colar um link', more: 'Mostrar mais', noVideos: 'Nenhum vídeo neste canal.', noMatch: 'Nenhum vídeo carregado com esse nome.', loading: 'Carregando…',
      pick: 'Escolha um vídeo para ver as legendas.', refresh: 'Atualizar', addTrack: 'Adicionar idioma', noTracks: 'Este vídeo ainda não tem legendas.', tracksFailed: 'Não foi possível carregar as legendas deste vídeo.',
      hidden: 'Vídeo privado ou de outro canal', hiddenWhy: 'O YouTube não mostra este vídeo para o canal conectado. Se você tem acesso a ele no Studio, envie por lá.',
      foreign: 'Este vídeo é do canal {0}, que não está conectado.', studio: 'Enviar pelo Studio', studioWhy: 'Abre o YouTube Studio no navegador e mostra o .ytt pronto para você arrastar.',
      auto: 'automática', live: 'Publicada', draft: 'Rascunho', syncing: 'Processando', failed: 'Falhou',
      edit: 'Editar', replace: 'Atualizar arquivo', download: 'Baixar', del: 'Excluir', publish: 'Publicar',
      language: 'Idioma', name: 'Nome da faixa (opcional)', file: 'Arquivo', current: 'Legenda aberta no Aegisub ({0})', noCurrent: 'Nenhuma legenda aberta no Aegisub',
      other: 'Outro arquivo…', asDraft: 'Enviar como rascunho', send: 'Enviar', save: 'Salvar', close: 'Fechar',
      delQ: 'Excluir a legenda {0}?', delWhy: 'Ela sai do YouTube na hora e não dá para desfazer. Baixe antes se quiser guardar uma cópia.',
      repQ: 'Atualizar {0}', editQ: 'Editar {0}', editWhy: 'O YouTube não deixa mudar o nome nem o idioma direto: o app envia uma cópia com os dados novos e apaga a antiga.',
      unstyledQ: 'O YouTube devolveu a legenda sem os estilos', unstyledWhy: 'Cores, posições e efeitos se perderiam na cópia. Nada foi mudado ainda.', useCurrent: 'Usar a legenda aberta', keepPlain: 'Continuar sem estilos',
      sent: 'Legenda enviada. O YouTube pode levar alguns minutos para mostrá-la.', saved: 'Alterações salvas.', deleted: 'Legenda excluída.', linked: 'Canal conectado.',
      quota: 'Usado hoje neste computador: {0}', quotaTip: 'O Google dá 10.000 unidades por dia, divididas entre todos que usam o app. Enviar gasta 400, atualizar 450, baixar 200 e abrir um vídeo 50. Aqui aparece só o que este computador gastou. Enviar pelo Studio não gasta.',
      e_no_client: 'Importe o arquivo do Google Cloud primeiro.', e_bad_client: 'Esse arquivo não é de um cliente do tipo "App para computador".', e_auth: 'O Google recusou o login.', e_denied: 'A autorização foi negada no navegador.',
      e_scope: 'A permissão das legendas não foi marcada no login. Conecte de novo e marque a caixa.', e_cancelled: 'Login cancelado.', e_expired: 'A autorização deste canal venceu. Conecte-o de novo.',
      e_network: 'Sem conexão com o YouTube.', e_quota: 'A cota de hoje, dividida entre todos que usam o app, acabou. Ela volta de madrugada (meia-noite do Pacífico). Se você tem acesso ao canal no Studio, use Enviar pelo Studio, que não gasta cota.', e_exists: 'Já existe uma legenda com esse idioma e nome.',
      e_api_off: 'Ative a "YouTube Data API v3" no projeto do Google Cloud.', e_no_channel: 'Essa conta não tem canal no YouTube.', e_forbidden: 'O YouTube não permite mexer nas legendas deste vídeo com esta conta.',
      e_not_found: 'Vídeo ou legenda não encontrado.', e_bad_link: 'Não reconheci esse link de vídeo.', e_no_subtitle: 'Abra e salve uma legenda .ass no Aegisub primeiro.', e_too_big: 'O arquivo passa de 20 MB.',
      e_convert: 'Não foi possível converter a legenda para YTT.', e_old_left: 'A legenda nova foi enviada, mas a antiga não pôde ser apagada. Exclua-a na lista.', e_api: 'O YouTube recusou o pedido.',
      public: 'público', unlisted: 'não listado', private: 'privado',
    },
    en: {
      setup: 'Connect the app to Google', setupWhy: 'YouTube only accepts programs registered in Google Cloud. It is free and you do it once:',
      s1: 'At console.cloud.google.com, create a project and enable the "YouTube Data API v3".',
      s2: 'In "Google Auth Platform", fill in the app name, choose the External audience and add your e-mail under Test users.',
      s3: 'In Clients, create a "Desktop app" client and download the JSON file.',
      s4: 'Import the file here.',
      openCloud: 'Open Google Cloud', importClient: 'Import JSON file',
      connect: 'Connect a channel', connectWhy: 'Your browser will open the Google sign-in page. Choose the account and the channel; the app asks to see your videos and manage their subtitles.',
      addChannel: 'Connect channel', waiting: 'Waiting for the authorization in the browser…', cancel: 'Cancel', changeClient: 'Change the Google Cloud file',
      invited: 'Do you subtitle for other channels? Connect yours first, then use "Add a channel I edit".',
      addGuest: 'Add a channel I edit', guestLink: 'Channel link, @handle or a link to one of its videos',
      guestWhy: 'For channels where you are invited in Studio (manager, editor or subtitle editor). YouTube does not tell apps which ones they are, so add each one once. Public videos show up in the list and the subtitle goes through Studio, with your permission.',
      add: 'Add', guestTag: 'Studio', guestNote: 'You edit this channel through Studio. The app prepares the subtitle and opens the video there.',
      guestTip: 'Private or unlisted video? Paste its link in the search box and save it here.',
      saveVid: 'Save to this channel', saveName: 'A name you will recognise', unsave: 'Remove from list', savedTag: 'saved by you', savedOk: 'Video saved to the list.',
      removeGuest: 'Remove', removeQ: 'Remove {0} from the list?', removeWhy: 'It only leaves this window, along with the videos you saved in it. Your Studio permission stays.',
      studioDone: 'The .ytt file is open in its folder. In Studio, pick the language, then Add, Upload file and With timing.', addThis: 'Add this channel',
      watch: 'Open on YouTube',
      approval: 'Ask for approval', approvalWhy: 'You send a link to the owner of the channel. Once they approve at Google, the channel appears here with full control of its subtitles. The link lasts 7 days and works for one channel.',
      approvalFrom: 'They will see that the request comes from: {0}', approvalName: 'Artist name (only you see it)', makeLink: 'Create link',
      linkReady: 'Approval link', linkWhy: 'Send it only to the channel owner, in private: the channel of whoever approves appears here.', copy: 'Copy link', copied: 'Link copied.',
      waitingFor: 'Waiting for', cancelAsk: 'Cancel request', cancelAskQ: 'Cancel the request to {0}?', cancelAskWhy: 'The link stops working.', noName: 'no name',
      approvedNow: '{0} approved. The channel is in the list.', askGone: 'The request to {0} expired or was refused by Google. Create another link.',
      guestAsk: 'To send straight from here, ask the channel owner for approval.', approvedTag: 'approved',
      e_own_channel: 'Connect your own channel first: it is what the artist sees in the request.', e_approval_off: 'Approval links are not enabled on the server yet.',
      e_approval_down: 'The approval server did not answer. Try again in a moment.', e_approval_many: 'There are too many open requests. Cancel some before creating another.',
      e_approval_gone: 'That request no longer exists.', e_approval: 'The server refused the request. Disconnect your channel, connect it again and retry.',
      e_bad_channel: 'I could not find that channel. Use the channel link, the @handle or a link to one of its public videos.', e_private_link: 'That video is private and does not show its channel. Use the channel link or the @handle.',
      disconnect: 'Disconnect', disconnectQ: 'Disconnect this channel?', disconnectWhy: 'The authorization is removed from the Google account and from this computer. Nothing changes in the videos.',
      find: 'Search a video or paste a link', more: 'Show more', noVideos: 'No videos on this channel.', noMatch: 'No loaded video with that name.', loading: 'Loading…',
      pick: 'Choose a video to see its subtitles.', refresh: 'Refresh', addTrack: 'Add language', noTracks: 'This video has no subtitles yet.', tracksFailed: 'Could not load the subtitles of this video.',
      hidden: 'Private video or another channel', hiddenWhy: 'YouTube does not show this video to the connected channel. If you can open it in Studio, send the subtitle there.',
      foreign: 'This video belongs to {0}, which is not connected.', studio: 'Send through Studio', studioWhy: 'Opens YouTube Studio in the browser and shows the .ytt ready for you to drag.',
      auto: 'automatic', live: 'Published', draft: 'Draft', syncing: 'Processing', failed: 'Failed',
      edit: 'Edit', replace: 'Update file', download: 'Download', del: 'Delete', publish: 'Publish',
      language: 'Language', name: 'Track name (optional)', file: 'File', current: 'Subtitle open in Aegisub ({0})', noCurrent: 'No subtitle open in Aegisub',
      other: 'Another file…', asDraft: 'Send as draft', send: 'Send', save: 'Save', close: 'Close',
      delQ: 'Delete the {0} subtitle?', delWhy: 'It leaves YouTube right away and cannot be undone. Download it first if you want a copy.',
      repQ: 'Update {0}', editQ: 'Edit {0}', editWhy: 'YouTube does not allow changing the name or language directly: the app sends a copy with the new details and deletes the old one.',
      unstyledQ: 'YouTube returned the subtitle without its styles', unstyledWhy: 'Colours, positions and effects would be lost in the copy. Nothing has changed yet.', useCurrent: 'Use the open subtitle', keepPlain: 'Continue without styles',
      sent: 'Subtitle sent. YouTube can take a few minutes to show it.', saved: 'Changes saved.', deleted: 'Subtitle deleted.', linked: 'Channel connected.',
      quota: 'Used on this computer today: {0}', quotaTip: 'Google gives 10,000 units a day, shared by everyone who uses the app. Sending costs 400, updating 450, downloading 200 and opening a video 50. This shows only what this computer used. Sending through Studio costs nothing.',
      e_no_client: 'Import the Google Cloud file first.', e_bad_client: 'That file is not from a "Desktop app" client.', e_auth: 'Google refused the sign-in.', e_denied: 'The authorization was denied in the browser.',
      e_scope: 'The subtitles permission was not ticked at sign-in. Connect again and tick the box.', e_cancelled: 'Sign-in cancelled.', e_expired: 'This channel\'s authorization expired. Connect it again.',
      e_network: 'No connection to YouTube.', e_quota: 'Today\'s quota, shared by everyone who uses the app, is used up. It resets at midnight Pacific time. If you can open the channel in Studio, use Send through Studio, which costs nothing.', e_exists: 'There is already a subtitle with that language and name.',
      e_api_off: 'Enable the "YouTube Data API v3" in the Google Cloud project.', e_no_channel: 'That account has no YouTube channel.', e_forbidden: 'YouTube does not allow changing this video\'s subtitles with this account.',
      e_not_found: 'Video or subtitle not found.', e_bad_link: 'I did not recognise that video link.', e_no_subtitle: 'Open and save an .ass subtitle in Aegisub first.', e_too_big: 'The file is over 20 MB.',
      e_convert: 'Could not convert the subtitle to YTT.', e_old_left: 'The new subtitle was sent, but the old one could not be deleted. Delete it in the list.', e_api: 'YouTube refused the request.',
      public: 'public', unlisted: 'unlisted', private: 'private',
    },
  }[lang];
  const t = (k, ...a) => (S[k] || k).replace(/\{(\d)\}/g, (_, n) => a[n]);

  /* ---------- ponte ---------- */
  let seq = 0;
  const waiting = new Map();
  const call = (op, args) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); wv.postMessage({ id, op, ...args }); });
  wv.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'state') { setState(m.data); return; }
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.error) w.reject(Object.assign(new Error(m.detail || ''), { code: m.error })); else w.resolve(m.data);
  });

  /* ---------- utilidades ---------- */
  /** Elemento; todo texto entra como texto (títulos e nomes vêm do YouTube). */
  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat().filter((x) => x != null && x !== false));
    return e;
  };
  const $ = (id) => document.getElementById(id);
  let toastTimer;
  const toast = (text, bad, ms) => { const el = $('toast'); el.textContent = text; el.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = ''; }, ms || (bad ? 9000 : 4000)); };
  const fail = (e) => {
    if (e.code === 'cancelled') return;
    const known = S['e_' + e.code];
    toast(known ? known + (['api', 'auth', 'convert', 'network'].includes(e.code) && e.message ? ' (' + e.message + ')' : '') : e.message || S.e_api, true, e.code === 'quota' ? 14000 : undefined);
  };
  const names = new Intl.DisplayNames([lang === 'pt' ? 'pt-BR' : 'en'], { type: 'language' });
  const langName = (c) => { try { const n = names.of(c); return n.charAt(0).toUpperCase() + n.slice(1); } catch { return c; } };
  const CODES = ('pt-BR pt-PT en en-US en-GB es es-419 es-ES ja ko fr fr-CA de it ru zh-Hans zh-Hant zh-HK ar hi id tr pl nl uk vi th sv no da fi cs el he hu ro bg hr sr sk sl lt lv et ' +
    'ca gl eu fil ms bn ta te mr gu kn ml pa ur fa sw af is ka hy az kk uz mn my km lo ne si am zu').split(' ');

  /* ---------- estado ---------- */
  let state = null, channel = '', videos = [], next = null, filter = '', video = null, tracks = null, tracksFailed = false, signing = false;
  let videosRun = 0, tracksRun = 0;

  function setState(s) {
    state = s;
    if (!s.channels.some((c) => c.id === channel)) { channel = s.channels.length ? s.channels[0].id : ''; resetChannel(); if (channel) loadVideos(); }
    render();
  }
  function resetChannel() { videos = []; next = null; video = null; tracks = null; filter = ''; videosRun++; tracksRun++; if ($('find')) $('find').value = ''; }

  async function loadVideos(more) {
    const run = ++videosRun;
    if (!more) { videos = null; renderVideos(); }
    try {
      const r = await call('videos', { channel, page: more ? next : '' });
      if (run !== videosRun) return;
      videos = (more ? videos : []).concat(r.videos); next = r.next;
    } catch (e) { if (run !== videosRun) return; if (!more) videos = []; fail(e); }
    renderVideos();
  }
  const guest = () => state.channels.find((c) => c.id === channel && c.guest);
  async function openVideo(v) {
    if (guest()) v.mine = false;
    video = v; tracks = null;
    renderVideos(); renderDetail();
    if (v.mine !== false) await loadTracks();
  }
  async function loadTracks() {
    const run = ++tracksRun;
    tracks = null; tracksFailed = false; renderDetail();
    try {
      const r = await call('tracks', { channel, video: video.id });
      if (run !== tracksRun) return;
      tracks = r.tracks; state.quota = r.quota;
    } catch (e) { if (run !== tracksRun) return; tracks = []; tracksFailed = true; fail(e); }
    renderTop(); renderDetail();
  }
  async function openLink(link) {
    try { await openVideo(await call('video', { channel, link })); } catch (e) { fail(e); }
  }
  async function signIn() {
    signing = true; render();
    try { const s = await call('signIn'); channel = s.added; resetChannel(); state = s; toast(t('linked')); loadVideos(); } catch (e) { fail(e); }
    signing = false; render();
  }

  async function addGuest(btn, link) {
    if (!link) {
      const i = h('input', { type: 'text', maxLength: 300, spellcheck: false });
      if (await ask(t('addGuest'), h('div', { className: 'fields' }, h('p', { className: 'muted' }, t('guestWhy')), field(t('guestLink'), i)), [{ id: 'ok', label: t('add') }]) !== 'ok' || !i.value.trim()) return;
      link = i.value.trim();
    }
    await busy(btn, async () => { const s = await call('addGuest', { link }); channel = s.added; resetChannel(); state = s; render(); loadVideos(); });
  }
  async function askApproval(btn, name) {
    const mine = state.channels.filter((c) => !c.guest && !c.approved), from = mine.find((c) => c.id === channel) || mine[0];
    if (!from) { fail({ code: 'own_channel' }); return; }
    const i = h('input', { type: 'text', maxLength: 80, value: name || '' });
    if (await ask(t('approval'), h('div', { className: 'fields' }, h('p', { className: 'muted' }, t('approvalWhy')), field(t('approvalName'), i), h('p', null, t('approvalFrom', from.title))),
      [{ id: 'ok', label: t('makeLink') }]) !== 'ok') return;
    await busy(btn, async () => { const s = await call('askApproval', { channel: from.id, label: i.value.trim() }); state = s; render(); watch(); showLink(s.requests.find((r) => r.id === s.asked)); });
  }
  async function showLink(r) {
    const i = h('input', { type: 'text', readOnly: true, value: r.link, onfocus: (e) => e.target.select() });
    if (await ask(r.label || t('linkReady'), h('div', { className: 'fields' }, h('p', { className: 'muted' }, t('linkWhy')), field(t('linkReady'), i)), [{ id: 'copy', label: t('copy') }]) !== 'copy') return;
    try { await navigator.clipboard.writeText(r.link); toast(t('copied')); } catch { toast(r.link, false, 20000); }
  }
  async function cancelAsk(r) {
    if (await ask(t('cancelAskQ', r.label || t('noName')), h('p', null, t('cancelAskWhy')), [{ id: 'ok', label: t('cancelAsk') }]) !== 'ok') return;
    try { state = await call('cancelApproval', { request: r.id }); render(); } catch (e) { fail(e); }
  }
  // enquanto houver pedido em aberto, pergunta ao servidor a cada 20 s (só com a janela à vista)
  let watching = 0, checking = false;
  async function check() {
    if (checking || document.hidden || !state.requests.length) return;
    checking = true;
    try {
      const s = await call('checkApprovals');
      if (s.approved.length || s.gone.length) {
        const now = s.approved[0];
        if (now && channel === now.id) resetChannel();   // era um canal acompanhado e estava aberto
        state = s; render();
        if (now) { toast(t('approvedNow', now.title)); if (channel === now.id) loadVideos(); } else toast(t('askGone', s.gone[0] || t('noName')), true);
      }
    } catch { /* sem conexão: a próxima tentativa resolve */ }
    checking = false;
  }
  function watch() {
    clearInterval(watching);
    if (state.requests.length) watching = setInterval(() => { if (state.requests.length) check(); else clearInterval(watching); }, 20000);
  }
  document.addEventListener('visibilitychange', check);

  async function saveVideo(btn) {
    const i = h('input', { type: 'text', maxLength: 150, value: video.title || '' });
    if (await ask(t('saveVid'), field(t('saveName'), i), [{ id: 'ok', label: t('save') }]) !== 'ok') return;
    await busy(btn, async () => { const v = { ...video, title: i.value.trim() || video.id, saved: true }; await call('saveVideo', { channel, video: v.id, title: v.title }); video = v; $('find').value = ''; filter = ''; toast(t('savedOk')); renderDetail(); await loadVideos(); });
  }
  const unsaveVideo = (btn) => busy(btn, async () => { await call('saveVideo', { channel, video: video.id }); video = null; renderDetail(); await loadVideos(); });

  /* ---------- diálogos ---------- */
  /** Abre o diálogo; resolve com o value do botão ('' ao cancelar). */
  function ask(title, body, buttons) {
    const d = $('dlg');
    return new Promise((resolve) => {
      const form = h('form', { method: 'dialog' }, h('h2', null, title), body,
        h('div', { className: 'foot' }, h('button', { value: '', formNoValidate: true }, t('cancel')), buttons.map((b) => h('button', { value: b.id, className: b.cls || 'primary', disabled: b.disabled }, b.label))));
      // Enter num campo = o último botão (o principal), não o Cancelar
      form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[type=text], select')) { e.preventDefault(); const b = form.querySelector('.foot button:last-child'); if (!b.disabled) b.click(); } });
      d.replaceChildren(form);
      d.returnValue = '';
      d.onclose = () => resolve(d.returnValue);
      d.showModal();
    });
  }
  function langSelect(value) {
    const codes = CODES.includes(value) || !value ? CODES : [value, ...CODES];
    return h('select', null, codes.map((c) => h('option', { value: c, selected: c === value }, langName(c))));
  }
  const field = (label, control) => h('label', { className: 'field' }, h('span', null, label), control);
  /** Escolha do arquivo: a legenda aberta ou outro. `get()` devolve o caminho ('' = a aberta). */
  function source(onchange) {
    let file = '';
    const cur = h('input', { type: 'radio', name: 'src', checked: !!state.ass, disabled: !state.ass });
    const oth = h('input', { type: 'radio', name: 'src' });
    const label = h('span', null, t('other'));
    const pick = async () => {
      const r = await call('pickSubtitle');
      if (r.file) { file = r.file; label.textContent = r.name; } else if (!file) { oth.checked = false; cur.checked = !!state.ass; }
      onchange();
    };
    oth.addEventListener('click', pick);
    cur.addEventListener('change', onchange);
    return {
      el: h('div', { className: 'field' }, h('span', null, t('file')), h('div', { className: 'src' },
        h('label', { className: 'opt' }, cur, h('span', null, state.ass ? t('current', state.ass) : t('noCurrent'))), h('label', { className: 'opt' }, oth, label))),
      get: () => (oth.checked ? file : ''), ok: () => (cur.checked && !!state.ass) || (oth.checked && !!file),
    };
  }

  const busy = async (btn, work) => { btn.disabled = true; try { await work(); } catch (e) { fail(e); } finally { btn.disabled = false; } };
  const title = (tr) => langName(tr.lang) + (tr.name ? ' (' + tr.name + ')' : '');

  async function addTrack(btn) {
    const l = langSelect(lang === 'pt' ? 'pt-BR' : 'en'), n = h('input', { type: 'text', maxLength: 150 }), dr = h('input', { type: 'checkbox' });
    const src = source(() => { $('dlg').querySelector('button[value=ok]').disabled = !src.ok(); });
    const r = await ask(t('addTrack'), h('div', { className: 'fields' }, field(t('language'), l), field(t('name'), n), src.el, h('label', { className: 'opt' }, dr, t('asDraft'))),
      [{ id: 'ok', label: t('send'), disabled: !src.ok() }]);
    if (r !== 'ok') return;
    await busy(btn, async () => { await call('add', { channel, video: video.id, lang: l.value, name: n.value.trim(), draft: dr.checked, file: src.get() }); toast(t('sent')); await loadTracks(); });
  }
  async function replaceTrack(tr, btn) {
    const src = source(() => { $('dlg').querySelector('button[value=ok]').disabled = !src.ok(); });
    if (await ask(t('repQ', title(tr)), src.el, [{ id: 'ok', label: t('send'), disabled: !src.ok() }]) !== 'ok') return;
    await busy(btn, async () => { await call('replace', { channel, track: tr.id, file: src.get() }); toast(t('sent')); await loadTracks(); });
  }
  async function editTrack(tr, btn) {
    const l = langSelect(tr.lang), n = h('input', { type: 'text', maxLength: 150, value: tr.name }), dr = h('input', { type: 'checkbox', checked: tr.draft });
    const r = await ask(t('editQ', title(tr)), h('div', { className: 'fields' }, field(t('language'), l), field(t('name'), n), h('label', { className: 'opt' }, dr, t('draft')), h('p', { className: 'muted' }, t('editWhy'))),
      [{ id: 'ok', label: t('save') }]);
    if (r !== 'ok') return;
    const args = { channel, video: video.id, track: tr.id, lang: l.value, name: n.value.trim(), draft: dr.checked };
    await busy(btn, async () => {
      if (args.lang === tr.lang && args.name === tr.name) {
        if (args.draft === tr.draft) return;
        await call('draft', args);
      } else {
        const res = await call('rename', args);
        if (res.unstyled) {
          const c = await ask(t('unstyledQ'), h('p', null, t('unstyledWhy')), [{ id: 'plain', label: t('keepPlain'), cls: ' ' }, { id: 'cur', label: t('useCurrent'), disabled: !state.ass }]);
          if (!c) return;
          await call('rename', { ...args, force: c === 'plain', useCurrent: c === 'cur' });
        }
      }
      toast(t('saved')); await loadTracks();
    });
  }
  async function deleteTrack(tr, btn) {
    if (await ask(t('delQ', title(tr)), h('p', null, t('delWhy')), [{ id: 'ok', label: t('del') }]) !== 'ok') return;
    await busy(btn, async () => { await call('delete', { channel, track: tr.id }); toast(t('deleted')); await loadTracks(); });
  }
  async function disconnect() {
    const g = guest();
    if (g) {
      if (await ask(t('removeQ', g.title), h('p', null, t('removeWhy')), [{ id: 'ok', label: t('removeGuest') }]) !== 'ok') return;
      try { setState(await call('removeGuest', { channel })); } catch (e) { fail(e); }
      return;
    }
    if (await ask(t('disconnectQ'), h('p', null, t('disconnectWhy')), [{ id: 'ok', label: t('disconnect') }]) !== 'ok') return;
    try { setState(await call('signOut', { channel })); } catch (e) { fail(e); }
  }

  /* ---------- telas ---------- */
  const linked = () => state.channels.some((c) => !c.guest);
  function renderTop() {
    const top = $('top');
    if (!state.hasClient || !linked()) { top.replaceChildren(); return; }
    top.replaceChildren(...[
      h('div', { className: 'chans' }, state.channels.map((c) => h('button', {
        className: 'chan', 'aria-pressed': String(c.id === channel), title: c.title,
        onclick: () => { if (c.id === channel) return; channel = c.id; resetChannel(); render(); loadVideos(); },
      }, c.thumb ? h('img', { src: c.thumb, alt: '' }) : h('i'), h('span', null, c.title), c.guest ? h('small', null, t('guestTag')) : c.approved && h('small', null, t('approvedTag'))))),
      state.requests.length && h('div', { className: 'asks' }, h('span', { className: 'muted' }, t('waitingFor')), state.requests.map((r) => h('span', { className: 'ask' },
        h('button', { className: 'small', title: t('linkReady'), onclick: () => showLink(r) }, r.label || t('noName')), h('button', { className: 'small', title: t('cancelAsk'), 'aria-label': t('cancelAsk') + ': ' + (r.label || t('noName')), onclick: () => cancelAsk(r) }, '\u00d7')))),
      signing ? h('button', { onclick: () => call('cancelSignIn') }, t('cancel')) : [h('button', { onclick: (e) => askApproval(e.currentTarget) }, t('approval')), h('button', { onclick: (e) => addGuest(e.currentTarget) }, t('addGuest')), h('button', { onclick: signIn }, t('addChannel'))],
      h('span', { className: 'muted' }, signing ? t('waiting') : ''),
      h('span', { className: 'sp' }), h('span', { className: 'quota', title: t('quotaTip') }, t('quota', state.quota.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en'))),
      h('button', { className: 'small', onclick: disconnect }, t(guest() ? 'removeGuest' : 'disconnect'))].flat().filter(Boolean));
  }
  const importClient = async () => { try { setState(await call('importClient')); } catch (e) { fail(e); } };

  function render() {
    renderTop();
    const main = $('main');
    if (!state.hasClient) {
      main.replaceChildren(h('div', { className: 'center' }, h('h1', null, t('setup')), h('p', null, t('setupWhy')),
        h('ol', null, ['s1', 's2', 's3', 's4'].map((k) => h('li', null, t(k)))),
        h('div', { className: 'row' }, h('button', { className: 'primary', onclick: importClient }, t('importClient')), h('button', { onclick: () => call('cloud') }, t('openCloud')))));
      return;
    }
    if (!linked()) {
      main.replaceChildren(h('div', { className: 'center' }, h('h1', null, t('connect')), h('p', null, signing ? t('waiting') : t('connectWhy')),
        h('div', { className: 'row' }, signing ? h('button', { onclick: () => call('cancelSignIn') }, t('cancel')) : h('button', { className: 'primary', onclick: signIn }, t('addChannel')),
          signing ? null : h('button', { onclick: importClient }, t('changeClient'))),
        h('p', { className: 'muted' }, t('invited'))));
      return;
    }
    if (!$('list')) {
      const find = h('input', { type: 'text', id: 'find', placeholder: t('find'), 'aria-label': t('find'), spellcheck: false });
      const isLink = (v) => /youtu\.?be|^https?:/.test(v);
      find.addEventListener('input', () => { filter = isLink(find.value) ? '' : find.value; renderVideos(); });
      find.addEventListener('paste', () => setTimeout(() => { if (isLink(find.value)) openLink(find.value); }));
      find.addEventListener('keydown', (e) => { if (e.key === 'Enter' && isLink(find.value)) openLink(find.value); });
      main.replaceChildren(h('section', { className: 'videos' }, h('div', { className: 'find' }, find), h('div', { className: 'list', id: 'list' })), h('section', { className: 'detail', id: 'detail' }));
    }
    renderVideos(); renderDetail();
  }

  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function renderVideos() {
    const list = $('list');
    if (!list) return;
    if (videos === null) { list.replaceChildren(h('p', { className: 'muted' }, t('loading'))); return; }
    const shown = videos.filter((v) => plain(v.title || '').includes(plain(filter)));
    list.replaceChildren(...shown.map((v) => h('div', { className: 'row' }, h('button', { className: 'vid', 'aria-current': String(!!video && video.id === v.id), onclick: () => openVideo(v) },
      v.thumb ? h('img', { src: v.thumb, alt: '', loading: 'lazy' }) : h('i'),
      h('div', null, h('b', null, v.title || ''), h('small', null, [v.saved && t('savedTag'), v.date ? new Date(v.date).toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en') : '', S[v.privacy] || ''].filter(Boolean).join(' · ')))),
      h('button', { className: 'go', title: t('watch'), 'aria-label': t('watch') + ': ' + (v.title || ''), onclick: () => call('watch', { video: v.id }).catch(fail) }, '\u2197'))));
    if (!shown.length) list.append(h('p', { className: 'muted' }, t(videos.length ? 'noMatch' : 'noVideos')));
    if (next) { const b = h('button', { onclick: () => { b.disabled = true; loadVideos(true); } }, t('more')); list.append(b); }
  }

  function status(tr) {
    if (tr.status === 'failed') return h('span', { className: 'st fail', title: tr.reason }, t('failed'));
    if (tr.status === 'syncing') return h('span', { className: 'st' }, t('syncing'));
    return tr.draft ? h('span', { className: 'st draft' }, t('draft')) : h('span', { className: 'st live' }, t('live'));
  }
  function renderDetail() {
    const d = $('detail');
    if (!d) return;
    if (!video) { d.replaceChildren(...[h('p', { className: 'muted' }, t('pick')), guest() && h('p', { className: 'muted' }, t('guestTip'))].filter(Boolean)); return; }
    const studio = h('button', { title: t('studioWhy'), onclick: (e) => busy(e.currentTarget, () => call('studio', { video: video.id }).then(() => { if (state.ass) toast(t('studioDone'), false, 14000); })) }, t('studio'));
    const watchBtn = h('button', { onclick: (e) => busy(e.currentTarget, () => call('watch', { video: video.id })) }, t('watch'));
    if (video.mine === false) {
      const own = !!guest() && (video.saved || !video.channelId || video.channelId === channel);   // do canal acompanhado que está aberto
      const known = state.channels.some((c) => c.id === video.channelId);
      studio.className = 'primary';
      d.replaceChildren(h('h1', null, video.title || t('hidden')), h('div', { className: 'note' },
        h('p', null, own ? t('guestNote') : video.channel ? t('foreign', video.channel) : t('hiddenWhy')), h('p', { className: 'muted' }, t('studioWhy')), own && h('p', { className: 'muted' }, t('guestAsk')),
        h('div', { className: 'bar' }, studio, watchBtn,
          own && h('button', { onclick: (e) => askApproval(e.currentTarget, guest().title) }, t('approval')),
          own && video.saved && h('button', { onclick: (e) => unsaveVideo(e.currentTarget) }, t('unsave')),
          own && !video.saved && !(videos || []).some((v) => v.id === video.id) && h('button', { onclick: (e) => saveVideo(e.currentTarget) }, t('saveVid')),
          !own && video.channelId && !known && h('button', { onclick: (e) => addGuest(e.currentTarget, video.id) }, t('addThis')))));
      return;
    }
    const act = (label, fn, cls) => h('button', { className: 'small ' + (cls || ''), onclick: (e) => fn(e.currentTarget) }, label);
    d.replaceChildren(h('div', { className: 'head' }, h('h1', null, video.title), act(t('refresh'), loadTracks)),
      h('div', { className: 'bar' }, h('button', { className: 'primary', disabled: !tracks, onclick: (e) => addTrack(e.currentTarget) }, t('addTrack')), studio, watchBtn),
      h('div', null, tracks === null ? h('p', { className: 'muted' }, t('loading')) : !tracks.length ? h('p', { className: 'muted' }, t(tracksFailed ? 'tracksFailed' : 'noTracks')) : tracks.map((tr) => h('div', { className: 'track' },
        h('div', { className: 'who' }, h('b', null, langName(tr.lang)), tr.name ? h('span', null, tr.name) : null, tr.auto ? h('span', { className: 'st' }, t('auto')) : status(tr)),
        h('div', { className: 'acts' },
          !tr.auto && tr.draft ? act(t('publish'), (b) => busy(b, async () => { await call('draft', { channel, track: tr.id, draft: false }); toast(t('saved')); await loadTracks(); })) : null,
          tr.auto ? null : act(t('replace'), (b) => replaceTrack(tr, b)), tr.auto ? null : act(t('edit'), (b) => editTrack(tr, b)),
          act(t('download'), (b) => busy(b, () => call('download', { channel, track: tr.id, title: video.title + ' ' + tr.lang }))),
          tr.auto ? null : act(t('del'), (b) => deleteTrack(tr, b), 'danger'))))));
  }

  // esta janela não tem menu: Esc fecha o diálogo (nativo) e nada mais
  call('state').then((s) => { setState(s); watch(); check(); }, fail);
})();
