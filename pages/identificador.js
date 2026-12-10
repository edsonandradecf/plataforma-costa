// Estoque > Gerar Identificador
// Gera a etiqueta (térmica 10x15) ou folha A4 para colar no pallet.
// Código curto que o Michael lê nas fotos do estoque:
//   M = matéria prima, P = produto acabado, I = insumo; depois as letras do produto;
//   no acabado, o tamanho do SKU; depois do traço, a quantidade digitada.
//   Ex.: MC-500 (matéria prima chia, 500), PC1-40 (acabado chia 1 kg, 40), ICO3-12 (insumo caixa óleo 3 L, 12).
// Só lê o estado. NÃO grava nada no Firebase.

var _idf = { fmt: 'etq', tipo: 'mp', idx: '', qtd: '', un: '' };

var IDF_LETRAS = {
  // [trecho do nome sem acento em MAIÚSCULAS, letras]: o mais específico primeiro
  mp: [['PSYLLIUM HUSK','PH'], ['ARROZ CACAU','AC'], ['ARROZ NATURAL','AR'], ['CHA VERDE','CV'], ['CHIPS','CH'], ['CAMOMILA','CM'],
       ['GIRASSOL','GI'], ['CHIA','C'], ['ABOBORA','A'], ['OLEO','O'], ['SAL','S'], ['BETERRABA','B'], ['LINHACA','L'], ['NOZES','N'],
       ['UVA','U'], ['PSYLLIUM','P'], ['ERVILHA','E'], ['GERGELIM','G'], ['HIBISCO','H'], ['FRUTAS','F']],
  ins: [['PAPEL HIGIENICO','PH'], ['PAPEL SULFITE','PS'], ['PAPEL TOALHA','PT'], ['CAIXA ETIQUETA GRANDE','CEG'], ['ETIQUETA PEQUENA','EP'],
        ['AGUA SANITARIA','AS'], ['ALCOOL','A'], ['DESINFETANTE','DE'], ['DETERGENTE','D'], ['SAPOLIO','S'], ['SABONETE','SB'],
        ['PANO PERFEX','PP'], ['SACO DE LIXO','SL'], ['CAIXA OLEO 3L','CO3'], ['CAIXA OLEO 1L','CO1'], ['CAIXA OLEO 500ML','CO500'],
        ['CAIXA MALETA','CM'], ['CAIXA CEREAIS','CC'], ['FITA ADESIVA','CF'], ['STRETCH','ST'], ['EMBALAGEM CEREAIS','EC']]
};
// SKU do acabado (sem o número) -> mesmas letras da matéria prima
var IDF_SKU = { chia:'C', abobora:'A', oleo:'O', sal:'S', beterraba:'B', linhaca:'L', nozes:'N', uva:'U', arroz:'AR', cacau:'AC', psy:'P' };

function idfSemAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); }

function idfLista(tipo) {
  var e = (state && state.estoque) || {};
  var L = tipo === 'mp' ? e.produtos : tipo === 'pa' ? e.acabados : (typeof estoqueInsumos === 'function' ? estoqueInsumos() : e.insumos);
  if (!L) return [];
  return Array.isArray(L) ? L.filter(Boolean) : Object.keys(L).map(function (k) { return L[k]; }).filter(Boolean);
}

// Letras de um item. Produto que não está na tabela ganha as iniciais das palavras (sem repetir códigos da mesma lista).
function idfLetras(tipo, p, usadas) {
  if (tipo === 'pa' && p.sku) {
    var base = String(p.sku).toLowerCase().replace(/\d+$/, '');
    if (IDF_SKU[base]) return IDF_SKU[base];
  }
  var t = idfSemAcento(p.nome);
  var tab = IDF_LETRAS[tipo === 'ins' ? 'ins' : 'mp'];
  for (var i = 0; i < tab.length; i++) if (t.indexOf(tab[i][0]) !== -1) return tab[i][1];
  var pal = t.replace(/[^A-Z0-9 ]/g, ' ').split(' ').filter(function (w) {
    return w && !/^\d/.test(w) && !/^(DE|DA|DO|DAS|DOS|EM|E|PARA|COM|SEMENTE|SEMENTES|FLOCOS|PEPITA|PO|KG|G|ML|L)$/.test(w);
  });
  if (!pal.length) pal = ['X'];
  var cod = pal.map(function (w) { return w[0]; }).join('').slice(0, 3);
  var ocupado = function (c) { return (usadas || []).indexOf(c) !== -1 || tab.some(function (x) { return x[1] === c; }); };
  for (var n = 1; ocupado(cod) && n < pal[0].length; n++) cod = pal[0].slice(0, n + 1) + pal.slice(1).map(function (w) { return w[0]; }).join('');
  // tamanho no nome entra no código, para "Pote de 500ml" e "Pote de 1Litro" não virarem os dois "P"
  var num = (t.match(/(\d+)/) || [])[1];
  return num ? cod + num : cod;
}

function idfCodigo(tipo, p, qtd) {
  var pre = tipo === 'mp' ? 'M' : tipo === 'pa' ? 'P' : 'I';
  var tam = '';
  if (tipo === 'pa') { var m = String(p.sku || '').match(/(\d+)$/); tam = m ? m[1] : ''; }
  // Unidade "VARIÁVEL": a quantidade muda sempre; o Michael estima pela foto em %. O código termina em "-V".
  var q = _idf.un === 'VARIÁVEL' ? 'V' : String(qtd || '').trim().replace('.', ',');
  return pre + idfLetras(tipo, p) + tam + '-' + (q || '?');
}
function idfVariavel() { return _idf.un === 'VARIÁVEL'; }

function idfTipoNome(tipo, maiusc) {
  var n = tipo === 'mp' ? 'Matéria prima' : tipo === 'pa' ? 'Produto acabado' : 'Insumo';
  return maiusc ? n.toUpperCase() : n;
}

function idfItem() {
  if (_idf.idx === '') return null;
  return idfLista(_idf.tipo)[+_idf.idx] || null;
}

// Tamanho da letra (em "u" = 1% da largura do papel) para o texto caber na largura
var _idfCv = null;
function idfCabe(txt, larg, max) {
  if (!_idfCv) _idfCv = document.createElement('canvas').getContext('2d');
  _idfCv.font = "100px Impact,'Arial Narrow Bold','Arial Black',sans-serif";
  var w = _idfCv.measureText(txt).width || 1;
  return Math.min(max, larg * 100 / w);
}

function idfPapelHTML() {
  var p = idfItem(), tipo = _idf.tipo;
  var tit = '<div class="idf-tipo">' + idfTipoNome(tipo, true) + '</div>';
  if (!p) return tit + '<div class="idf-cod idf-vazio" style="font-size:calc(var(--u)*' + (_idf.fmt === 'etq' ? 7 : 3) + ')">Escolha o produto</div>';
  var cod = idfCodigo(tipo, p, _idf.qtd), partes = cod.split('-');
  var hoje = new Date().toLocaleDateString('pt-BR');
  var quem = (state.currentUser && state.currentUser.login) || '';
  var desc = idfTipoNome(tipo) + ': <b>' + esc(p.nome) + '</b> — <b>' +
    (idfVariavel() ? 'quantidade variável' : esc(_idf.qtd || '—') + ' ' + esc((_idf.un || '').toLowerCase())) + '</b>';
  if (_idf.fmt === 'etq') {
    // 10x15 em pé: código em duas linhas enormes ("MC" em cima, "500" embaixo)
    var a = idfCabe(partes[0], 90, 95), b = idfCabe(partes[1], 90, 95), k = Math.min(1, 112 / (a + b));
    return tit +
      '<div class="idf-cod"><span style="font-size:calc(var(--u)*' + (a * k).toFixed(2) + ')">' + esc(partes[0]) + '</span>' +
      '<span style="font-size:calc(var(--u)*' + (b * k).toFixed(2) + ')">' + esc(partes[1]) + '</span></div>' +
      '<div class="idf-desc">' + desc + '<br>Código <b>' + esc(cod) + '</b> · ' + hoje + ' · ' + esc(quem) + '</div>';
  }
  return tit +
    '<div class="idf-cod"><span style="font-size:calc(var(--u)*' + idfCabe(cod, 90, 34).toFixed(2) + ')">' + esc(cod) + '</span></div>' +
    '<div class="idf-desc"><span>' + desc + '</span><span>' + hoje + ' · ' + esc(quem) + '</span></div>';
}

var IDF_CSS =
  '.idf-papel{background:#fff;color:#000;display:flex;flex-direction:column;overflow:hidden}' +
  '.idf-papel.etq{aspect-ratio:100/150;padding:calc(var(--u)*4) calc(var(--u)*4) calc(var(--u)*3)}' +
  '.idf-papel.a4{aspect-ratio:297/210;padding:calc(var(--u)*3.5) calc(var(--u)*4) calc(var(--u)*2.5)}' +
  '.idf-tipo{align-self:stretch;text-align:center;font-weight:900;letter-spacing:.12em;border:calc(var(--u)*.8) solid #000;border-radius:calc(var(--u)*1.6);font-family:-apple-system,"Segoe UI",sans-serif}' +
  '.etq .idf-tipo{font-size:calc(var(--u)*7);padding:calc(var(--u)*.8) 0}' +
  '.a4 .idf-tipo{font-size:calc(var(--u)*2.6);padding:calc(var(--u)*.3) 0;border-width:calc(var(--u)*.35);border-radius:calc(var(--u)*.8)}' +
  '.idf-cod{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;line-height:.95;font-family:Impact,"Arial Narrow Bold","Arial Black",sans-serif;font-weight:400;white-space:nowrap;letter-spacing:.01em;color:#000}' +
  '.idf-cod span{display:block}' +
  '.idf-desc{border-top:calc(var(--u)*.5) solid #000;padding-top:calc(var(--u)*1.6);line-height:1.3;color:#111;font-family:-apple-system,"Segoe UI",sans-serif}' +
  '.etq .idf-desc{font-size:calc(var(--u)*4.2)}' +
  '.a4 .idf-desc{font-size:calc(var(--u)*1.7);border-top-width:calc(var(--u)*.25);padding-top:calc(var(--u)*1);display:flex;justify-content:space-between;gap:calc(var(--u)*2)}' +
  '.idf-desc b{font-weight:800}.idf-vazio{color:#c2c8d0;font-weight:600}';

function idfSeg(grupo, val, label, ativo) {
  return '<button type="button" onclick="idfSet(\'' + grupo + '\',\'' + val + '\')" style="padding:12px 8px;border-radius:11px;border:1.5px solid ' +
    (ativo ? 'var(--green);background:rgba(26,138,74,.1);color:var(--green);font-weight:700' : 'var(--border2);background:var(--bg3);color:var(--text)') +
    ';font-size:.9rem;cursor:pointer">' + label + '</button>';
}

function renderIdentificador() {
  if (!document.getElementById('idf-css')) {
    var st = document.createElement('style'); st.id = 'idf-css'; st.textContent = IDF_CSS; document.head.appendChild(st);
  }
  var lista = idfLista(_idf.tipo).map(function (p, i) { return { p: p, i: i }; })
    .filter(function (o) { return o.p && o.p.nome; })
    .sort(function (a, b) { return String(a.p.nome).localeCompare(String(b.p.nome), 'pt-BR'); });
  var lbl = function (t) { return '<div style="font-size:.75rem;color:var(--text2);margin:14px 0 6px;font-weight:600;text-transform:uppercase;letter-spacing:.04em">' + t + '</div>'; };
  var campo = 'width:100%;padding:.7rem .9rem;border:0.5px solid var(--border2);border-radius:9px;background:var(--input-bg);color:var(--text);font-size:1rem;outline:none';
  var uns = ['SACOS', 'CAIXAS', 'FARDOS', 'UNIDADES', 'KG', 'TAMBORES', 'GALÕES', 'PACOTES', 'ROLOS', 'VARIÁVEL'];

  var html =
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:20px;align-items:start">' +
    '<div>' +
      '<div class="card" style="padding:18px">' +
        '<div style="font-weight:700;font-size:1rem">Identificador do pallet</div>' +
        lbl('1. Onde vai imprimir') +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
          idfSeg('fmt', 'etq', '🏷️ Etiqueta térmica 10×15', _idf.fmt === 'etq') + idfSeg('fmt', 'a4', '📄 Folha A4', _idf.fmt === 'a4') +
        '</div>' +
        lbl('2. O que é') +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">' +
          idfSeg('tipo', 'mp', '🌾 Matéria Prima', _idf.tipo === 'mp') + idfSeg('tipo', 'pa', '📦 Produto Acabado', _idf.tipo === 'pa') +
          idfSeg('tipo', 'ins', '🧴 Insumo', _idf.tipo === 'ins') +
        '</div>' +
        lbl('3. Produto') +
        '<select style="' + campo + '" onchange="_idf.idx=this.value;idfAtualiza()">' +
          '<option value="">Escolha…</option>' +
          lista.map(function (o) { return '<option value="' + o.i + '"' + (String(o.i) === String(_idf.idx) ? ' selected' : '') + '>' + esc(o.p.nome) + '</option>'; }).join('') +
        '</select>' +
        lbl('4. Quantidade no pallet') +
        '<div style="display:grid;grid-template-columns:1fr 1.1fr;gap:8px">' +
          '<input id="idf-qtd" type="number" inputmode="decimal" min="0" placeholder="Ex.: 40" value="' + esc(_idf.qtd) + '" style="' + campo + '" oninput="_idf.qtd=this.value;idfAtualiza()">' +
          '<select style="' + campo + '" onchange="_idf.un=this.value;idfAtualiza()"><option value="">Unidade…</option>' +
            uns.map(function (u) { return '<option' + (_idf.un === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') +
          '</select>' +
        '</div>' +
        '<div style="font-size:.76rem;color:var(--text3);margin-top:8px">A quantidade sai exatamente como foi digitada; a plataforma não converte nada.</div>' +
        '<button id="idf-imp" class="btn btn-green" style="width:100%;margin-top:16px;padding:13px;font-size:1rem;font-weight:700" onclick="idfImprimir()" disabled>🖨️ Imprimir</button>' +
      '</div>' +
      '<div style="margin-top:12px;font-size:.8rem;color:var(--text2);line-height:1.55;padding:12px 14px;border-radius:12px;background:var(--bg3);border:0.5px solid var(--border2)">' +
        'Como ler o código: <b>MC-500</b> = <b>M</b>atéria prima · <b>C</b>hia · <b>500</b> (quantidade).<br>' +
        '<b>PC1-40</b> = <b>P</b>roduto acabado · <b>C</b>hia · <b>1</b> kg · <b>40</b>. <b>I</b> = insumo (ex.: <b>ICO3-12</b> caixa óleo 3 L).<br><b>-V</b> no fim (unidade Variável) = quantidade que muda sempre; o Michael estima pela foto em %.' +
      '</div>' +
    '</div>' +
    '<div>' +
      '<div id="idf-prevtit" style="font-size:.75rem;color:var(--text2);font-weight:600;text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px"></div>' +
      '<div id="idf-papel" class="idf-papel ' + _idf.fmt + '" style="box-shadow:0 6px 24px rgba(15,23,42,.18);border-radius:4px;margin:0 auto;width:' + (_idf.fmt === 'etq' ? 'min(100%,340px)' : '100%') + '"></div>' +
    '</div>' +
    '</div>';
  setTimeout(idfAtualiza, 0);
  return html;
}

function idfSet(grupo, val) {
  if (grupo === 'tipo' && _idf.tipo !== val) _idf.idx = '';
  _idf[grupo] = val;
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
}

function idfAtualiza() {
  var el = document.getElementById('idf-papel');
  if (!el) return;
  el.style.setProperty('--u', (el.getBoundingClientRect().width / 100) + 'px');
  el.innerHTML = idfPapelHTML();
  var t = document.getElementById('idf-prevtit');
  if (t) t.textContent = _idf.fmt === 'etq' ? 'Como a etiqueta vai sair (10 × 15 cm, em pé)' : 'Como a folha vai sair (A4 deitada)';
  var b = document.getElementById('idf-imp');
  if (b) b.disabled = !(idfItem() && _idf.un && (idfVariavel() || (_idf.qtd && Number(String(_idf.qtd).replace(',', '.')) > 0)));
  var q = document.getElementById('idf-qtd');
  if (q) { q.disabled = idfVariavel(); q.placeholder = idfVariavel() ? 'Variável' : 'Ex.: 40'; if (idfVariavel()) q.value = ''; }
}

function idfImprimir() {
  var pag = _idf.fmt === 'etq'
    ? '@page{size:100mm 150mm;margin:0} .idf-papel{width:100mm;height:150mm;aspect-ratio:auto;--u:1mm}'
    : '@page{size:A4 landscape;margin:0} .idf-papel{width:297mm;height:210mm;aspect-ratio:auto;--u:2.97mm}';
  var w = window.open('', '_blank');
  if (!w) { alert('O navegador bloqueou a janela de impressão. Permita pop-ups para a plataforma.'); return; }
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(idfCodigo(_idf.tipo, idfItem(), _idf.qtd)) + '</title><style>' +
    IDF_CSS + ' html,body{background:#fff;margin:0} ' + pag + '</style></head><body><div class="idf-papel ' + _idf.fmt + '">' + idfPapelHTML() +
    '</div><script>setTimeout(function(){print()},300)<\/script></body></html>');
  w.document.close();
}
