// ═══════════════ ESTOQUE POR FOTO (porta-pallets) ═══════════════
// Funcionário fotografa um módulo do porta-pallet; o Michael (Claude) lê as fotos
// 1x por dia (17:10), preenche o mapa e apaga as fotos lidas.
// Dados (fora de /data — esta página NUNCA chama saveState nem grava /data.json):
//   /estoqueMapa/posicoes/<F1-M1-A1-1> -> { estado:'ocupada'|'vazia'|'sem_folha', produto, qtd, un, obs?, em, por }
//   /estoqueMapa/leitura               -> { em, fotos, atualizadas, pendencias }   (gravado pelo Michael)
//   /estoqueFotos/<id>                 -> { fileira, modulo, img:'data:image/jpeg;base64,...', em, por }
// Layout: 5 fileiras × 3 módulos × 3 andares × 2 pallets. A1 = chão; pallet 1 = esquerda.

var FE_FIL = 5, FE_MOD = 3, FE_AND = 3, FE_PAL = 2;
var _fe = { fluxo: null, passo: 0, fil: 1, mod: 1, verFil: 1, fotos: [], enviando: false, enviado: false,
            mapa: null, leitura: null, carregando: false, erro: '', edCod: null, pendHoje: null, lidoEm: 0,
            circ: null };
// Circuito "Todos": F1M1, F1M2, ... F5M3, uma foto por módulo, enviada ao tocar em Próximo.
// circ = { i, foto, iniciado, enviadas, enviando, falhas:[{fil,mod,img}], fim, erro }

function feEsc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function feCod(f, m, a, p) { return 'F' + f + '-M' + m + '-A' + a + '-' + p; }
function feNomePos(cod) {
  var x = cod.split('-');
  return 'Fileira ' + x[0].slice(1) + ' · Módulo ' + x[1].slice(1) + ' · Andar ' + x[2].slice(1) + ' · ' + (x[3] === '1' ? 'esquerda' : 'direita');
}
function feUser() { return state.currentUser ? state.currentUser.login : ''; }

function feCss() {
  if (document.getElementById('fe-css')) return;
  var st = document.createElement('style'); st.id = 'fe-css';
  st.textContent = [
    '.fe{max-width:460px;margin:0 auto;display:flex;flex-direction:column;gap:12px}',
    '.fe-app{padding:0;overflow:hidden}',
    '.fe-topo{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:.5px solid var(--border2)}',
    '.fe-topo b{flex:1;font-size:16px;color:var(--text)}',
    '.fe-voltar{width:40px;height:40px;border-radius:10px;border:0;background:var(--input-bg);color:var(--text);cursor:pointer;font-size:18px}',
    '.fe-voltar.off{visibility:hidden}',
    '.fe-pontos{display:flex;gap:5px}',
    '.fe-pontos i{width:7px;height:7px;border-radius:50%;background:var(--border2);background:rgba(127,140,155,.3)}',
    '.fe-pontos i.on{background:var(--green);width:18px;border-radius:4px}',
    '.fe-slide{padding:16px 14px 18px;display:flex;flex-direction:column;gap:12px;min-height:420px;animation:feEntra .25s ease}',
    '@keyframes feEntra{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}',
    '@media (prefers-reduced-motion:reduce){.fe-slide{animation:none}}',
    '.fe-slide h2{margin:0;font-size:19px;color:var(--text)}',
    '.fe-sub{margin:-6px 0 0;font-size:13px;color:var(--text2)}',
    '.fe-mig{font-size:13px;color:var(--text2)} .fe-mig b{color:var(--text)}',
    '.fe-grande{flex:1;min-height:150px;border-radius:14px;border:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:700 19px inherit;color:var(--text)}',
    '.fe-grande span{font-size:40px} .fe-grande small{font-size:13px;font-weight:400;opacity:.85}',
    '.fe-grande.pri{background:var(--green);color:#fff}',
    '.fe-grande.sec{background:var(--input-bg);border:.5px solid var(--border)}',
    '.fe-ops{display:grid;gap:10px;grid-template-columns:1fr}',
    '.fe-ops.c3{grid-template-columns:repeat(3,1fr)}',
    '.fe-op{min-height:60px;border-radius:12px;border:.5px solid var(--border);background:var(--input-bg);cursor:pointer;font:700 16px inherit;color:var(--text);display:flex;align-items:center;justify-content:space-between;padding:0 16px;text-align:left}',
    '.fe-op small{font-size:12px;font-weight:400;color:var(--text2)}',
    '.fe-op:hover{border-color:var(--green)}',
    '.fe-ops.c3 .fe-op{flex-direction:column;justify-content:center;min-height:110px;gap:6px;text-align:center;padding:10px}',
    '.fe-esq{display:flex;flex-direction:column;gap:3px;width:100%} .fe-esq i{height:12px;border-radius:3px;background:rgba(127,140,155,.25)}',
    '.fe-cam{min-height:200px;border-radius:14px;border:2px dashed rgba(127,140,155,.4);background:var(--input-bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;color:var(--text2);text-align:center;padding:12px}',
    '.fe-cam span{font-size:40px} .fe-cam b{color:var(--text)}',
    '.fe-thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}',
    '.fe-thumb{position:relative;aspect-ratio:4/3;border-radius:10px;overflow:hidden;background:#2b3440}',
    '.fe-thumb img{width:100%;height:100%;object-fit:cover;display:block}',
    '.fe-thumb button{position:absolute;top:4px;right:4px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;cursor:pointer}',
    '.fe-dica{font-size:12.5px;color:var(--text2);background:var(--input-bg);padding:8px 10px;border-radius:9px}',
    '.fe-btn{width:100%;min-height:50px;border-radius:12px;border:0;font:700 15px inherit;cursor:pointer}',
    '.fe-btn.pri{background:var(--green);color:#fff}',
    '.fe-btn.sec{background:var(--input-bg);color:var(--text);border:.5px solid var(--border)}',
    '.fe-btn:disabled{opacity:.45;cursor:default}',
    '.fe-erro{font-size:13px;color:var(--red)}',
    '.fe-feito{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px}',
    '.fe-feito span{width:72px;height:72px;border-radius:50%;background:rgba(26,138,74,.12);color:var(--green);display:grid;place-items:center;font-size:36px}',
    '.fe-feito h2{margin:6px 0 0} .fe-feito p{margin:0;color:var(--text2);font-size:14px}',
    '.fe-abas{display:flex;gap:6px}',
    '.fe-abas button{flex:1;min-height:42px;border-radius:10px;border:.5px solid var(--border);background:var(--input-bg);color:var(--text);font:700 14px inherit;cursor:pointer}',
    '.fe-abas button.on{background:var(--green);border-color:var(--green);color:#fff}',
    '.fe-mod{background:var(--card2);border:.5px solid var(--border);border-radius:12px;padding:10px}',
    '.fe-mod-topo{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}',
    '.fe-mod-topo b{font-size:14px;color:var(--text)} .fe-mod-topo small{font-size:11px;color:var(--text3)}',
    '.fe-andar{display:grid;grid-template-columns:38px 1fr 1fr;gap:5px;margin-bottom:5px}',
    '.fe-andar>small{font-size:11px;color:var(--text2);display:flex;align-items:center}',
    '.fe-pos{min-height:50px;border-radius:8px;border:1px solid transparent;cursor:pointer;text-align:left;padding:5px 8px;display:flex;flex-direction:column;justify-content:center;line-height:1.2;font:inherit}',
    '.fe-pos b{font-size:12.5px;word-break:break-word} .fe-pos small{font-size:11px;opacity:.85}',
    '.fe-pos.ocupada{background:rgba(26,138,74,.13);color:var(--green)}',
    '.fe-pos.vazia{background:var(--input-bg);border:1px dashed rgba(127,140,155,.4);color:var(--text2)}',
    '.fe-pos.sem_folha{background:rgba(186,117,23,.15);color:var(--amber)}',
    '.fe-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--text2)}',
    '.fe-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}',
    '.fe-card-t{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}',
    '.fe-card-t b{font-size:15px;color:var(--text)}',
    '.fe-tag{font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:99px;background:rgba(186,117,23,.15);color:var(--amber)}',
    '.fe-tag.ok{background:rgba(26,138,74,.13);color:var(--green)}',
    '.fe-pend{padding:10px 12px;border-radius:10px;background:var(--input-bg);border-left:3px solid var(--amber);display:flex;flex-direction:column;gap:6px;margin-top:8px}',
    '.fe-pend b{font-size:13.5px;color:var(--text)} .fe-pend p{margin:0;font-size:13px;color:var(--text2)}',
    '.fe-fundo{position:fixed;inset:0;background:rgba(20,30,40,.4);display:flex;align-items:flex-end;justify-content:center;z-index:999}',
    '.fe-ed{width:100%;max-width:460px;background:var(--bg,#eef2f6);background:#f4f7fa;border-radius:18px 18px 0 0;padding:16px 14px 22px;display:flex;flex-direction:column;gap:10px;color:#1e2d3d}',
    '[data-theme=dark] .fe-ed{background:#24272a;color:#eee}',
    '[data-theme=dark] .fe-ed input,[data-theme=dark] .fe-ed select{background:#1a1c1e;color:#eee}',
    '[data-theme=dark] .fe-obs{color:var(--amber)}',
    '.fe-ed h3{margin:0;font-size:16px}',
    '.fe-ed label{display:flex;flex-direction:column;gap:4px;font-size:13px;opacity:.85}',
    '.fe-ed input,.fe-ed select{min-height:44px;padding:8px 10px;border-radius:9px;border:1px solid rgba(127,140,155,.35);background:#fff;font-size:16px;color:#1e2d3d}',
    '.fe-ed .fe-lin{display:flex;gap:8px} .fe-ed .fe-lin>*{flex:1}',
    '.fe-obs{font-size:12.5px;background:rgba(186,117,23,.15);color:#7a4c0e;padding:8px 10px;border-radius:9px}',
    '.fe-meta{font-size:11.5px;opacity:.7}',
    '.fe-fin{min-height:38px;padding:0 12px;border-radius:10px;border:.5px solid var(--border);background:var(--input-bg);color:var(--text);font:700 13px inherit;cursor:pointer;white-space:nowrap}',
    '.fe-prog{display:flex;flex-direction:column;gap:6px}',
    '.fe-prog-l{display:flex;justify-content:space-between;font-size:13px;color:var(--text2)} .fe-prog-l b{color:var(--text)}',
    '.fe-barra{height:6px;border-radius:99px;background:rgba(127,140,155,.2);overflow:hidden} .fe-barra i{display:block;height:100%;background:var(--green);border-radius:99px;transition:width .3s}',
    '.fe-alvo{font-size:26px;font-weight:800;color:var(--text);text-align:center;margin:6px 0 0} .fe-alvo small{display:block;font-size:13px;font-weight:400;color:var(--text2)}',
    '.fe-prev{border-radius:14px;overflow:hidden;background:#2b3440;aspect-ratio:4/3} .fe-prev img{width:100%;height:100%;object-fit:contain;display:block}',
    '.fe-dois{display:grid;grid-template-columns:1fr 1.6fr;gap:8px}',
    '.fe-dois .fe-btn{display:flex;align-items:center;justify-content:center;gap:6px}',
    'label.fe-btn{display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}'
  ].join('\n');
  document.head.appendChild(st);
}

// ---------------------------------------------------------------- dados
function feCarregar() {
  if (_fe.carregando) return;
  _fe.carregando = true; _fe.erro = '';
  Promise.all([
    fetch(FIREBASE_URL + '/estoqueMapa.json?x=' + Date.now()).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
    fetch(FIREBASE_URL + '/estoqueFotos.json?shallow=true&x=' + Date.now()).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; })
  ]).then(function(res) {
    var d = res[0] || {};
    _fe.mapa = d.posicoes || {};
    _fe.leitura = d.leitura || null;
    _fe.pendHoje = res[1] ? Object.keys(res[1]).length : 0;
    _fe.lidoEm = Date.now();
  }).catch(function(e) {
    _fe.erro = 'Não consegui carregar o mapa (' + e.message + ').';
    if (!_fe.mapa) _fe.mapa = {};
  }).then(function() {
    _fe.carregando = false;
    if (state.currentPage === 'fotoestoque') feDesenhar();
  });
}

function feGravarPos(cod, obj) {
  // grava SÓ a posição: /estoqueMapa/posicoes/<cod>.json
  return fetch(FIREBASE_URL + '/estoqueMapa/posicoes/' + encodeURIComponent(cod) + '.json', {
    method: obj === null ? 'DELETE' : 'PUT', body: obj === null ? undefined : JSON.stringify(obj)
  }).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); });
}

// ---------------------------------------------------------------- render
function renderFotoEstoque() {
  feCss();
  if (_fe.mapa === null || (!_fe.edCod && Date.now() - _fe.lidoEm > 60000)) feCarregar();
  return '<div class="fe" id="fe-raiz">' + feHtml() + '</div>';
}
function feDesenhar() {
  var r = document.getElementById('fe-raiz');
  if (r) r.innerHTML = feHtml();
}
function feIr(passo) {
  _fe.passo = passo;
  if (passo === 0) _fe.fluxo = null;
  if ((passo === 0 || (_fe.fluxo === 'ver' && passo === 1)) && Date.now() - _fe.lidoEm > 15000) feCarregar();
  feDesenhar(); window.scrollTo(0, 0);
}
function feVoltar() {
  if (_fe.fluxo === 'foto' && _fe.passo === 4) return feIr(2);
  if (_fe.fluxo === 'foto' && _fe.passo === 1) { _fe.fluxo = 'escolha'; return feIr(1); }
  if (_fe.fluxo === 'circuito') return feCircFinalizar();
  feIr(Math.max(0, _fe.passo - 1));
}

function feHtml() {
  var f = _fe, total = f.fluxo === 'foto' ? 5 : f.fluxo === 'ver' ? 2 : 1;
  var tit = f.passo === 0 ? 'Estoque por foto' : f.fluxo === 'ver' ? 'Mapa do estoque' : f.fluxo === 'escolha' ? 'Tirar foto' : f.fluxo === 'circuito' ? 'Todos os módulos' : ['', 'Fileira', 'Módulo', 'Foto', 'Pronto'][f.passo];
  var pontos = '';
  for (var i = 0; i < total; i++) pontos += '<i class="' + (i === f.passo ? 'on' : '') + '"></i>';
  var h = '<div class="card fe-app"><div class="fe-topo">' +
    '<button class="fe-voltar' + (f.passo === 0 ? ' off' : '') + '" onclick="feVoltar()" aria-label="Voltar">←</button>' +
    '<b>' + tit + '</b>' + (f.fluxo === 'circuito' && f.circ && !f.circ.fim ? '<button class="fe-fin" onclick="feCircFinalizar()">Salvar e finalizar</button>' : '<div class="fe-pontos">' + (total > 1 ? pontos : '') + '</div>') + '</div>';
  if (f.passo === 0) h += feSlideInicio();
  else if (f.fluxo === 'ver') h += feSlideMapa();
  else if (f.fluxo === 'escolha') h += feSlideEscolha();
  else if (f.fluxo === 'circuito') h += feSlideCircuito();
  else if (f.passo === 1) h += feSlideFileira();
  else if (f.passo === 2) h += feSlideModulo();
  else if (f.passo === 3) h += feSlideFoto();
  else h += feSlideEnviado();
  h += '</div>';
  if (f.passo === 0 && isAdmin()) h += fePainelAdmin();
  if (f.edCod) h += feEditorHtml();
  return h;
}

function feSlideInicio() {
  return '<div class="fe-slide"><h2>O que você quer fazer?</h2>' +
    '<button class="fe-grande pri" onclick="_fe.fluxo=\'escolha\';feIr(1)"><span>📷</span>Tirar foto<small>Fotografar um módulo do porta-pallet</small></button>' +
    '<button class="fe-grande sec" onclick="_fe.fluxo=\'ver\';feIr(1)"><span>👀</span>Visualizar<small>Ver e editar o que tem em cada lugar</small></button>' +
    (_fe.pendHoje ? '<div class="fe-dica">📨 ' + _fe.pendHoje + ' foto(s) esperando leitura. O Michael lê às <b>17:10</b>.</div>' : '') +
    '</div>';
}

function feSlideEscolha() {
  return '<div class="fe-slide"><h2>O que você vai fotografar?</h2>' +
    '<button class="fe-grande pri" onclick="feCircIniciar()"><span>🔁</span>Todos<small>Passa por todos os módulos, um atrás do outro</small></button>' +
    '<button class="fe-grande sec" onclick="_fe.fluxo=\'foto\';feIr(1)"><span>🎯</span>Fileira específica<small>Escolher a fileira e o módulo</small></button>' +
    '</div>';
}

// ---------------------------------------------------------------- circuito (Todos)
var FE_CIRC_TOTAL = FE_FIL * FE_MOD;
function feCircPos(i) { return { fil: Math.floor(i / FE_MOD) + 1, mod: (i % FE_MOD) + 1 }; }
function feCircIniciar() {
  _fe.circ = { i: 0, foto: null, iniciado: false, enviadas: 0, enviando: 0, falhas: [], fim: false, erro: '' };
  _fe.fluxo = 'circuito'; feIr(1);
}
function feCircCam(rotulo, cls, id) {
  return '<label class="' + cls + '"><input type="file" accept="image/*" capture="environment" hidden' + (id ? ' id="' + id + '"' : '') + ' onchange="feCircFoto(this)">' + rotulo + '</label>';
}
function feSlideCircuito() {
  var c = _fe.circ;
  if (!c) return '';
  if (c.fim) return feSlideCircFim();
  var p = feCircPos(c.i), ult = c.i === FE_CIRC_TOTAL - 1, prox = ult ? null : feCircPos(c.i + 1);
  var h = '<div class="fe-slide"><div class="fe-prog"><div class="fe-prog-l"><span>Módulo <b>' + (c.i + 1) + '</b> de ' + FE_CIRC_TOTAL + '</span><span>' + c.enviadas + ' enviada(s)</span></div>' +
    '<div class="fe-barra"><i style="width:' + Math.round(c.i / FE_CIRC_TOTAL * 100) + '%"></i></div></div>';
  h += '<div class="fe-alvo">Fileira ' + p.fil + ' · Módulo ' + p.mod + '<small>Pegue o módulo inteiro: os 3 andares e os 2 pallets</small></div>';
  if (!c.foto) {
    var rot = !c.iniciado ? '<span>▶</span><b>Iniciar: Fileira 1 · Módulo 1</b><small>Toque para abrir a câmera</small>' : '<span>📷</span><b>Abrir a câmera</b><small>Fileira ' + p.fil + ' · Módulo ' + p.mod + '</small>';
    h += feCircCam(rot, 'fe-cam', 'fe-circ-cam');
  } else {
    h += '<div class="fe-prev"><img src="' + c.foto + '" alt="Foto da Fileira ' + p.fil + ' Módulo ' + p.mod + '"></div>';
    h += '<p class="fe-sub" style="margin:0;text-align:center">Dá para ler as folhas? Se não, repita.</p>';
    h += '<div class="fe-dois">' + feCircCam('↺ Repetir', 'fe-btn sec', '') +
      '<button class="fe-btn pri" onclick="feCircProximo()">' + (ult ? '✓ Enviar e concluir' : 'Próximo: F' + prox.fil + 'M' + prox.mod + ' →') + '</button></div>';
  }
  if (c.erro) h += '<div class="fe-erro">' + feEsc(c.erro) + '</div>';
  h += '<div class="fe-dica">💡 Fique de frente, sem cortar as folhas. Cada foto é enviada quando você toca em Próximo.</div>';
  return h + '</div>';
}
function feSlideCircFim() {
  var c = _fe.circ, pend = c.enviando, fal = c.falhas.length;
  var h = '<div class="fe-slide"><div class="fe-feito"><span>' + (fal ? '!' : '✓') + '</span><h2>' + (c.i >= FE_CIRC_TOTAL ? 'Circuito completo!' : 'Fotos salvas') + '</h2>' +
    '<p>' + c.enviadas + ' foto(s) enviada(s)' + (pend ? ' · enviando ' + pend + '…' : '') + '</p>' +
    (fal ? '<p class="fe-erro">' + fal + ' foto(s) não foram enviadas. Verifique a internet.</p>' : '<p>O Michael lê todas as fotos às <b>17:10</b> e atualiza o mapa.</p>') + '</div>';
  if (fal) h += '<button class="fe-btn pri" onclick="feCircReenviar()">Tentar enviar de novo</button>';
  return h + '<button class="fe-btn sec" onclick="feIr(0)">Voltar ao início</button></div>';
}
function feReduzir(file, ok, erro) {
  var url = URL.createObjectURL(file), img = new Image();
  img.onload = function() {
    var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    ok(c.toDataURL('image/jpeg', 0.72));
  };
  img.onerror = function() { URL.revokeObjectURL(url); erro(); };
  img.src = url;
}
function feCircFoto(inp) {
  var file = inp.files && inp.files[0], c = _fe.circ;
  if (!file || !c) return;
  c.erro = '';
  feReduzir(file, function(src) { c.foto = src; c.iniciado = true; feDesenhar(); },
    function() { c.erro = 'Não consegui abrir essa foto. Tente de novo.'; feDesenhar(); });
}
function feCircEnviar(item) {
  var c = _fe.circ;
  c.enviando++;
  return fetch(FIREBASE_URL + '/estoqueFotos.json', {
    method: 'POST',
    body: JSON.stringify({ fileira: item.fil, modulo: item.mod, parte: 1, de: 1, img: item.img, em: new Date().toISOString(), por: feUser(), circuito: true })
  }).then(function(r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    c.enviadas++; _fe.pendHoje = (_fe.pendHoje || 0) + 1;
  }).catch(function() {
    c.falhas.push(item);
  }).then(function() {
    c.enviando--;
    if (state.currentPage === 'fotoestoque' && _fe.fluxo === 'circuito') feDesenhar();
  });
}
function feCircProximo() {
  var c = _fe.circ;
  if (!c || !c.foto) return;
  var p = feCircPos(c.i);
  feCircEnviar({ fil: p.fil, mod: p.mod, img: c.foto });
  c.foto = null; c.i++;
  if (c.i >= FE_CIRC_TOTAL) { feCircConcluir(); return; }
  feDesenhar(); window.scrollTo(0, 0);
  // abre a câmera do próximo módulo no mesmo toque
  var inp = document.getElementById('fe-circ-cam');
  if (inp) { try { inp.click(); } catch (e) {} }
}
function feCircFinalizar() {
  var c = _fe.circ;
  if (!c || c.fim) return feIr(0);
  if (c.foto) { var p = feCircPos(c.i); feCircEnviar({ fil: p.fil, mod: p.mod, img: c.foto }); c.foto = null; c.i++; }
  feCircConcluir();
}
function feCircConcluir() {
  var c = _fe.circ;
  c.fim = true;
  addLog('Circuito de fotos do estoque: ' + c.i + ' de ' + FE_CIRC_TOTAL + ' módulos');
  feDesenhar(); window.scrollTo(0, 0);
}
function feCircReenviar() {
  var c = _fe.circ, fila = c.falhas.slice();
  c.falhas = [];
  fila.forEach(feCircEnviar);
  feDesenhar();
}

function feContar(fil) {
  var n = 0, m = _fe.mapa || {};
  Object.keys(m).forEach(function(k){ if (k.indexOf('F' + fil + '-') === 0 && m[k] && m[k].estado === 'ocupada') n++; });
  return n;
}

function feSlideFileira() {
  var h = '<div class="fe-slide"><h2>Qual fileira?</h2><p class="fe-sub">A fileira está na placa da ponta do corredor.</p><div class="fe-ops">';
  for (var f = 1; f <= FE_FIL; f++) {
    h += '<button class="fe-op" onclick="_fe.fil=' + f + ';feIr(2)">Fileira ' + f + '<small>' + (_fe.mapa ? feContar(f) + ' pallets com estoque' : '') + '</small></button>';
  }
  return h + '</div></div>';
}

function feSlideModulo() {
  var h = '<div class="fe-slide"><div class="fe-mig">Fileira <b>' + _fe.fil + '</b></div><h2>Qual módulo?</h2>' +
    '<p class="fe-sub">Olhando de frente para a fileira, da esquerda para a direita.</p><div class="fe-ops c3">';
  for (var m = 1; m <= FE_MOD; m++) {
    h += '<button class="fe-op" onclick="_fe.mod=' + m + ';_fe.fotos=[];_fe.erro=\'\';feIr(3)"><div class="fe-esq"><i></i><i></i><i></i></div>Módulo ' + m + '</button>';
  }
  return h + '</div></div>';
}

function feSlideFoto() {
  var f = _fe, h = '<div class="fe-slide"><div class="fe-mig">Fileira <b>' + f.fil + '</b> · Módulo <b>' + f.mod + '</b></div>' +
    '<h2>' + (f.fotos.length ? 'Fotos do módulo' : 'Tire a foto do módulo') + '</h2>';
  if (f.fotos.length) {
    h += '<div class="fe-thumbs">' + f.fotos.map(function(src, i){
      return '<div class="fe-thumb"><img src="' + src + '" alt="Foto ' + (i + 1) + '"><button onclick="feTirarFoto(' + i + ')" aria-label="Remover foto">✕</button></div>';
    }).join('') + '</div>';
  }
  if (f.fotos.length < 6) {
    h += '<label class="fe-cam"' + (f.fotos.length ? ' style="min-height:90px"' : '') + '><span>📷</span><b>' +
      (f.fotos.length ? 'Adicionar outra foto (de perto)' : 'Tocar para abrir a câmera') + '</b>' +
      (f.fotos.length ? '' : '<small>Pegue o módulo inteiro: os 3 andares e os 2 pallets</small>') +
      '<input type="file" accept="image/*" capture="environment" hidden onchange="feFotoEscolhida(this)"></label>';
  }
  h += '<div class="fe-dica">💡 Fique de frente, sem cortar as folhas. Se alguma folha sair pequena ou torta, mande mais uma foto de perto.</div>';
  if (f.erro) h += '<div class="fe-erro">' + feEsc(f.erro) + '</div>';
  h += '<button class="fe-btn pri" ' + (!f.fotos.length || f.enviando ? 'disabled' : '') + ' onclick="feEnviar()">' +
    (f.enviando ? 'Enviando…' : 'Enviar ' + (f.fotos.length > 1 ? f.fotos.length + ' fotos' : 'foto')) + '</button></div>';
  return h;
}

function feSlideEnviado() {
  return '<div class="fe-slide"><div class="fe-feito"><span>✓</span><h2>Foto enviada!</h2>' +
    '<p>Fileira ' + _fe.fil + ' · Módulo ' + _fe.mod + '</p><p>O Michael lê todas as fotos às <b>17:10</b> e atualiza o mapa.</p></div>' +
    '<button class="fe-btn pri" onclick="feIr(2)">Fotografar outro módulo desta fileira</button>' +
    '<button class="fe-btn sec" onclick="feIr(0)">Voltar ao início</button></div>';
}

function feSlideMapa() {
  var f = _fe, h = '<div class="fe-slide">';
  if (!f.mapa) return h + '<p class="fe-sub" style="margin:0">⏳ Carregando o mapa…</p></div>';
  if (f.erro) h += '<div class="fe-erro">' + feEsc(f.erro) + '</div>';
  h += '<div class="fe-abas">';
  for (var x = 1; x <= FE_FIL; x++) h += '<button class="' + (x === f.verFil ? 'on' : '') + '" onclick="_fe.verFil=' + x + ';feDesenhar()">F' + x + '</button>';
  h += '</div>';
  for (var m = 1; m <= FE_MOD; m++) {
    h += '<div class="fe-mod"><div class="fe-mod-topo"><b>Módulo ' + m + '</b><small>esquerda · direita</small></div>';
    for (var a = FE_AND; a >= 1; a--) {
      h += '<div class="fe-andar"><small>A' + a + (a === 1 ? ' chão' : '') + '</small>';
      for (var p = 1; p <= FE_PAL; p++) {
        var cod = feCod(f.verFil, m, a, p), e = f.mapa[cod] || { estado: 'vazia' }, txt;
        if (e.estado === 'ocupada') txt = '<b>' + feEsc(e.produto || '?') + '</b><small>' + (e.qtd != null ? feEsc(e.qtd) + ' ' + feEsc(e.un || '') : 'sem qtd') + '</small>';
        else if (e.estado === 'sem_folha') txt = '<b>Sem folha</b><small>ver descrição</small>';
        else txt = '<small>vazia</small>';
        h += '<button class="fe-pos ' + feEsc(e.estado) + '" onclick="feEditar(\'' + cod + '\')">' + txt + '</button>';
      }
      h += '</div>';
    }
    h += '</div>';
  }
  h += '<div class="fe-leg"><span><i style="background:rgba(26,138,74,.35)"></i>Com estoque</span><span><i style="background:#fff;border:1px dashed #aaa"></i>Vazia</span><span><i style="background:rgba(186,117,23,.45)"></i>Sem folha</span></div>';
  if (f.leitura && f.leitura.em) h += '<p class="fe-sub" style="margin:0">Última leitura do Michael: ' + new Date(f.leitura.em).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) + '. Toque num lugar para editar.</p>';
  else h += '<p class="fe-sub" style="margin:0">Toque num lugar para editar.</p>';
  return h + '</div>';
}

function fePainelAdmin() {
  if (!_fe.mapa) return '';
  var pend = Object.keys(_fe.mapa).filter(function(k){ return _fe.mapa[k] && _fe.mapa[k].estado === 'sem_folha'; }).sort();
  var h = '<div class="card"><div class="fe-card-t"><b>Para você atualizar</b><span class="fe-tag' + (pend.length ? '' : ' ok') + '">' + pend.length + '</span></div>';
  if (!pend.length) h += '<p class="fe-sub" style="margin:0">Nenhum pallet sem folha. 👍</p>';
  pend.forEach(function(cod){
    var e = _fe.mapa[cod];
    h += '<div class="fe-pend"><b>' + feEsc(feNomePos(cod)) + '</b>' +
      (e.obs ? '<p>Michael: "' + feEsc(e.obs) + '"</p>' : '') +
      '<button class="fe-btn sec" style="min-height:40px" onclick="feEditar(\'' + cod + '\')">Atualizar esta posição</button></div>';
  });
  if (_fe.leitura && _fe.leitura.em) {
    var l = _fe.leitura;
    h += '<p class="fe-sub" style="margin:10px 0 0">Última leitura: ' + new Date(l.em).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) +
      (l.fotos != null ? ' · ' + l.fotos + ' foto(s)' : '') + (l.atualizadas != null ? ' · ' + l.atualizadas + ' posição(ões) atualizada(s)' : '') + '</p>';
  }
  return h + '</div>';
}

// ---------------------------------------------------------------- fotos
function feFotoEscolhida(inp) {
  var file = inp.files && inp.files[0];
  if (!file) return;
  _fe.erro = '';
  var url = URL.createObjectURL(file), img = new Image();
  img.onload = function() {
    var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    _fe.fotos.push(c.toDataURL('image/jpeg', 0.72));
    feDesenhar();
  };
  img.onerror = function() { URL.revokeObjectURL(url); _fe.erro = 'Não consegui abrir essa foto. Tente de novo.'; feDesenhar(); };
  img.src = url;
}
function feTirarFoto(i) { _fe.fotos.splice(i, 1); feDesenhar(); }

function feEnviar() {
  var f = _fe;
  if (!f.fotos.length || f.enviando) return;
  f.enviando = true; f.erro = ''; feDesenhar();
  var em = new Date().toISOString(), por = feUser();
  var envios = f.fotos.map(function(img, i) {
    return fetch(FIREBASE_URL + '/estoqueFotos.json', {
      method: 'POST',
      body: JSON.stringify({ fileira: f.fil, modulo: f.mod, parte: i + 1, de: f.fotos.length, img: img, em: em, por: por })
    }).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); });
  });
  Promise.all(envios).then(function() {
    addLog('Enviou ' + f.fotos.length + ' foto(s) do estoque: fileira ' + f.fil + ', módulo ' + f.mod);
    f.fotos = []; f.enviando = false; f.pendHoje = (f.pendHoje || 0) + envios.length;
    feIr(4);
  }).catch(function(e) {
    f.enviando = false; f.erro = 'Não foi possível enviar (' + e.message + '). Verifique a internet e tente de novo.';
    feDesenhar();
  });
}

// ---------------------------------------------------------------- edição
function feEditar(cod) { _fe.edCod = cod; feDesenhar(); }
function feFecharEd() { _fe.edCod = null; feDesenhar(); }

function feEditorHtml() {
  var cod = _fe.edCod, e = (_fe.mapa && _fe.mapa[cod]) || { estado: 'vazia' };
  var un = e.un || 'sacos', uns = ['sacos', 'caixas', 'fardos', 'un'];
  if (uns.indexOf(un) === -1) uns.push(un);
  var opt = function(v, l){ return '<option value="' + v + '"' + (e.estado === v ? ' selected' : '') + '>' + l + '</option>'; };
  return '<div class="fe-fundo" onclick="if(event.target===this)feFecharEd()"><div class="fe-ed">' +
    '<h3>' + feEsc(feNomePos(cod)) + '</h3>' +
    (e.obs ? '<div class="fe-obs">Michael: "' + feEsc(e.obs) + '"</div>' : '') +
    '<label>Situação<select id="fe-ed-est">' + opt('ocupada', 'Com estoque') + opt('vazia', 'Vazia') + opt('sem_folha', 'Tem pallet, sem folha') + '</select></label>' +
    '<label>Produto<input id="fe-ed-prod" value="' + feEsc(e.produto || '') + '" placeholder="ex.: CHIA" autocomplete="off"></label>' +
    '<div class="fe-lin"><label>Quantidade<input id="fe-ed-qtd" inputmode="decimal" value="' + feEsc(e.qtd != null ? e.qtd : '') + '"></label>' +
    '<label>Unidade<select id="fe-ed-un">' + uns.map(function(u){ return '<option' + (u === un ? ' selected' : '') + '>' + feEsc(u) + '</option>'; }).join('') + '</select></label></div>' +
    (e.em ? '<div class="fe-meta">Última alteração: ' + new Date(e.em).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) + (e.por ? ' · ' + feEsc(e.por) : '') + '</div>' : '') +
    '<button class="fe-btn pri" id="fe-ed-salvar" onclick="feSalvarEd()">Salvar</button>' +
    '<button class="fe-btn sec" onclick="feFecharEd()">Cancelar</button></div></div>';
}

function feSalvarEd() {
  var cod = _fe.edCod; if (!cod) return;
  var est = document.getElementById('fe-ed-est').value;
  var prod = document.getElementById('fe-ed-prod').value.trim();
  var qtdTxt = document.getElementById('fe-ed-qtd').value.trim();
  var un = document.getElementById('fe-ed-un').value;
  if (est === 'ocupada' && !prod) { alert('Informe o produto.'); return; }
  // valor exatamente como digitado (só troca vírgula por ponto para virar número)
  var qtd = qtdTxt === '' ? null : Number(qtdTxt.replace(',', '.'));
  if (qtdTxt !== '' && !isFinite(qtd)) { alert('Quantidade inválida.'); return; }
  var antes = (_fe.mapa && _fe.mapa[cod]) || null;
  var obj = { estado: est, em: new Date().toISOString(), por: feUser() };
  if (est !== 'vazia') { obj.produto = prod.toUpperCase(); obj.qtd = qtd; obj.un = un; }
  if (est === 'sem_folha' && antes && antes.obs) obj.obs = antes.obs;
  var b = document.getElementById('fe-ed-salvar'); if (b) { b.disabled = true; b.textContent = 'Salvando…'; }
  feGravarPos(cod, obj).then(function() {
    _fe.mapa[cod] = obj; _fe.edCod = null;
    addLog('Editou o mapa do estoque ' + cod + ': ' + (est === 'vazia' ? 'vazia' : est === 'sem_folha' ? 'sem folha' : obj.produto + (qtd != null ? ' ' + qtd + ' ' + un : '')));
    feDesenhar();
  }).catch(function(e) {
    alert('Não foi possível salvar: ' + e.message);
    if (b) { b.disabled = false; b.textContent = 'Salvar'; }
  });
}
