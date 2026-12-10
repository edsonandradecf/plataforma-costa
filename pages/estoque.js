// --- ESTOQUE ------------------------------------------------------------------
var _estoqueTab = 'estoque';
var _estoqueBuscaPa = '';
var _estoqueOrdem = 'az';
var _estoqueBusca = '';
var _estoqueOrdemAberto = false;
var _estoqueHistProduto = null;
var _estoqueHistOrdemAlfa = false;
var _estoqueCustoProdSel = null;
var _estoqueCustoCarregando = false;

// ─────────────────────────────────────────────────────────────
// MAPEAMENTO SKU → palavras-chave no histórico de preços
// Para adicionar um novo produto:
//   1. Adicione o objeto em PRODUTOS_CUSTO (nome, sku, peso)
//   2. Adicione o SKU aqui com as palavras que aparecem no nome
//      do produto no histórico de compras (matéria-prima)
// ─────────────────────────────────────────────────────────────
var SKU_HIST_KEYWORDS = {
  // SKU (sem número)  → palavras que identificam a matéria-prima no histórico
  'chia':       ['chia'],
  'aveia':      ['aveia'],
  'oleo':       ['oleo', 'óleo', 'coco'],          // óleo de coco
  'psy':        ['psyll', 'psyllium'],
  'nozes':      ['nozes', 'noz'],
  'linhaca':    ['linha', 'linhaca', 'linhaça'],
  'beterraba':  ['beter', 'beterraba'],
  'abobora':    ['abob', 'abóbora', 'abobora'],
  'frutas':     ['fruta', 'tropical', 'mix de fruta'],
  'chips':      ['vegetal', 'chips vegeta'],        // chips vegetais
  'sal':        ['flor de sal', 'sal'],
  'caju':       ['caju', 'castanha'],
  'uva':        ['uva', 'passa'],
  'coco':       ['coco chips', 'chips de coco'],    // chips de coco (≠ óleo)
  'arroz':      ['arroz'],
  'cacau':      ['cacau'],
};

// Associa um SKU a um nome de produto do histórico
// Retorna true se o nome contém alguma das palavras-chave do SKU base
function skuMatchHist(sku, nomeLow) {
  // Extrai a "raiz" do SKU (remove números do final: chia100→chia, oleo3→oleo)
  var base = sku.replace(/[0-9]+$/, '');
  var keywords = SKU_HIST_KEYWORDS[base];
  if (!keywords) return false;
  // Casos especiais: coco e oleo compartilham "coco" — diferenciar
  if (base === 'coco' && nomeLow.indexOf('oleo') !== -1) return false;
  if (base === 'oleo' && nomeLow.indexOf('chips') !== -1) return false;
  if (base === 'sal'  && nomeLow.indexOf('flor') === -1 && nomeLow.indexOf('sal') !== -1 &&
      (nomeLow.indexOf('abob') !== -1 || nomeLow.indexOf('semi') !== -1)) return false;
  return keywords.some(function(kw){ return nomeLow.indexOf(kw) !== -1; });
}

// Catálogo fixo de produtos com SKU para custo
// PRODUTOS_CUSTO agora é gerado dinamicamente a partir de state.produtos
// Mantém compatibilidade com todo o código existente (Radar, Estoque, etc.)
// Os 33 produtos originais servem como fallback enquanto o Firebase não carregou
var PRODUTOS_CUSTO_FALLBACK = [
  {nome:'Óleo de coco - 3 Litros - Full',    sku:'oleo3',       peso:2700},
  {nome:'Óleo de coco - 1000 mL',            sku:'oleo1',       peso:900},
  {nome:'Óleo de coco - 500 mL',             sku:'oleo500',     peso:450},
  {nome:'Aveia - Flocos Finos (500g)',        sku:'aveia500',    peso:500},
  {nome:'Aveia - Flocos Finos (1Kg)',         sku:'aveia1',      peso:1000},
  {nome:'Chips de Vegetais (50g)',            sku:'chips50',     peso:50},
  {nome:'Chips de Vegetais (500g)',           sku:'chips500',    peso:500},
  {nome:'Semente de Chia (100g)',             sku:'chia100',     peso:100},
  {nome:'Semente de Chia (1Kg)',             sku:'chia1',       peso:1000},
  {nome:'Castanha de Caju - Banda (100g)',    sku:'caju100',     peso:100},
  {nome:'Castanha de Caju - Banda (1Kg)',     sku:'caju1',       peso:1000},
  {nome:'Uva Passa Preta (100g)',             sku:'uva100',      peso:100},
  {nome:'Uva Passa Preta (1kg)',              sku:'uva1',        peso:1000},
  {nome:'Flor de Sal (100g)',                 sku:'sal100',      peso:100},
  {nome:'Flor de Sal (1kg)',                  sku:'sal1',        peso:1000},
  {nome:'Frutas Tropicais (50g)',             sku:'frutas50',    peso:50},
  {nome:'Frutas Tropicais (500g)',            sku:'frutas500',   peso:500},
  {nome:'Psyllium (100g)',                    sku:'psy100',      peso:100},
  {nome:'Psyllium (1kg)',                     sku:'psy1',        peso:1000},
  {nome:'Nozes Quartz (100g)',                sku:'nozes100',    peso:100},
  {nome:'Nozes Quartz (1Kg)',                 sku:'nozes1',      peso:1000},
  {nome:'Linhaça Dourada (100g)',             sku:'linhaca100',  peso:100},
  {nome:'Linhaça Dourada (1Kg)',              sku:'linhaca1',    peso:1000},
  {nome:'Beterraba em pó (100g)',             sku:'beterraba100',peso:100},
  {nome:'Beterraba em pó (1Kg)',              sku:'beterraba1',  peso:1000},
  {nome:'Semente de abóbora (100g)',          sku:'abobora100',  peso:100},
  {nome:'Semente de abóbora (1Kg)',           sku:'abobora1',    peso:1000},
  {nome:'Flocos de Arroz Natural (200g)',     sku:'arroz200',    peso:200},
  {nome:'Flocos de Arroz Natural (400g)',     sku:'arroz400',    peso:400},
  {nome:'Flocos de Arroz Cacau (200g)',       sku:'cacau200',    peso:200},
  {nome:'Flocos de Arroz Cacau (500g)',       sku:'cacau500',    peso:500},
  {nome:'Chips de Coco (400g)',               sku:'coco400',     peso:400},
  {nome:'Chips de Coco (100g)',               sku:'coco100',     peso:100},
];

// Getter dinâmico: usa state.produtos se já carregado, senão usa fallback
Object.defineProperty(window, 'PRODUTOS_CUSTO', {
  get: function() {
    var prods = (typeof state !== 'undefined' && state.produtos && state.produtos.length)
      ? state.produtos.filter(function(p) { return p.ativo !== false; })
      : PRODUTOS_CUSTO_FALLBACK;
    return prods;
  },
  configurable: true,
});

function isAdmin() {
  return state.currentUser && state.currentUser.role === 'admin';
}

function renderEstoque() {
  var tab = _estoqueTab;
  var isMp   = tab === 'estoque';
  var isPa   = tab === 'acabado';
  var isIns  = tab === 'insumos';
  var isMov  = tab === 'movimentacao';
  var isHist = tab === 'historico';
  var isCust = tab === 'custo';

  function tabBtn(id, label, active) {
    return '<button onclick="estoqueSetTab(\'' + id + '\')" style="padding:0.65rem 1.25rem;background:none;border:none;border-bottom:' + (active ? '3px solid var(--green);color:var(--green);font-weight:600' : 'none;color:var(--text2)') + ';cursor:pointer;font-size:0.92rem;margin-bottom:-2px;transition:all 0.15s">' + label + '</button>';
  }

  var tabBar =
    '<div style="display:flex;border-bottom:2px solid var(--border);margin-bottom:1.5rem;flex-wrap:wrap">' +
      tabBtn('estoque',      '🌾 Matéria Prima',    isMp)  +
      tabBtn('acabado',      '📦 Produto Acabado',  isPa)  +
      tabBtn('insumos',      '🧴 Insumos',          isIns) +
      tabBtn('movimentacao', '↕ Entrada / Saída',   isMov) +
      tabBtn('identificador','🏷️ Gerar Identificador', tab === 'identificador') +
    '</div>';

  if (isMp)    return tabBar + renderEstoqueLista();
  if (isPa)    return tabBar + renderEstoqueAcabado();
  if (isIns)   return tabBar + renderEstoqueInsumos();
  if (isMov)   return tabBar + renderEstoqueMovimentacao();
  if (tab === 'identificador') return tabBar + (typeof renderIdentificador === 'function' ? renderIdentificador() : '<div class="empty-state"><p>Não carregou. Atualize a página (Ctrl+F5).</p></div>');
  if (isHist)  return tabBar + (estoqueLiberado() ? renderEstoqueHistorico() : '<div class="empty-state">'+iconEmpty()+'<p>Acesso restrito.</p></div>');
  if (isCust)  return tabBar + (estoqueLiberado() ? renderEstoqueCusto() : '<div class="empty-state">'+iconEmpty()+'<p>Acesso restrito.</p></div>');
  return tabBar + renderEstoqueLista();
}

// ── MATÉRIA PRIMA — listagem ────────────────────────────────────────────────
function renderEstoqueLista() {
  var busca = (typeof _estoqueBusca !== 'undefined') ? _estoqueBusca.toLowerCase() : '';
  var ordem = (typeof _estoqueOrdem !== 'undefined') ? _estoqueOrdem : 'az';

  var produtos = state.estoque.produtos.slice().map(function(p, i){ return { p:p, i:i }; });

  if (busca) produtos = produtos.filter(function(o){ return o.p.nome.toLowerCase().indexOf(busca) !== -1; });

  function nivel(p){ return p.qtd <= 0 ? 0 : (p.qtd <= (p.minimo||0) ? 1 : 2); }

  if (ordem === 'az')            produtos.sort(function(a,b){ return a.p.nome.localeCompare(b.p.nome, 'pt-BR'); });
  else if (ordem === 'za')       produtos.sort(function(a,b){ return b.p.nome.localeCompare(a.p.nome, 'pt-BR'); });
  else if (ordem === 'qtd-asc')  produtos.sort(function(a,b){ return a.p.qtd - b.p.qtd; });
  else if (ordem === 'qtd-desc') produtos.sort(function(a,b){ return b.p.qtd - a.p.qtd; });
  else if (ordem === 'status')   produtos.sort(function(a,b){ return nivel(a.p) - nivel(b.p); });
  else if (ordem === 'valor')    produtos.sort(function(a,b){ return ((b.p.qtd||0)*(b.p.cmp||0)) - ((a.p.qtd||0)*(a.p.cmp||0)); });

  var ordemOpts = [
    ['az','Nome (A → Z)'], ['za','Nome (Z → A)'],
    ['qtd-asc','Quantidade ↑'], ['qtd-desc','Quantidade ↓'],
    ['status','Zerado primeiro'], ['valor','Maior valor em estoque'],
  ];

  // Totais
  var totalValor = 0, nZerado = 0, nBaixo = 0;
  state.estoque.produtos.forEach(function(p) {
    if (typeof p.cmp === 'number') totalValor += (p.qtd||0) * p.cmp;
    var n = nivel(p);
    if (n === 0) nZerado++; else if (n === 1) nBaixo++;
  });

  var html =
    '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:1rem">' +
      '<input type="text" placeholder="Buscar matéria prima..." value="' + esc(_estoqueBusca || '') + '" ' +
        'oninput="estoqueSetBusca(this.value)" ' +
        'style="flex:1;min-width:200px;padding:0.6rem 0.9rem;border:0.5px solid var(--border2);border-radius:9px;background:var(--input-bg);color:var(--text);font-size:0.9rem;outline:none">' +
      '<select onchange="estoqueSetOrdem(this.value)" ' +
        'style="padding:0.6rem 0.9rem;border:0.5px solid var(--border2);border-radius:9px;background:var(--input-bg);color:var(--text);font-size:0.88rem;outline:none">' +
        ordemOpts.map(function(o) {
          return '<option value="' + o[0] + '"' + (ordem === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') +
      '</select>' +
      (estoqueLiberado() ? '<button class="btn btn-green" onclick="estoqueAbrirModalProduto(null)">+ Nova Matéria Prima</button>' : '') +
    '</div>';

  // Resumo
  if (state.estoque.produtos.length) {
    html += '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:1rem">' +
      '<div style="padding:8px 16px;background:var(--bg3);border-radius:9px;font-size:0.82rem">' +
        '<span style="color:var(--text3)">Itens: </span><strong>' + state.estoque.produtos.length + '</strong></div>' +
      (totalValor > 0 ? '<div style="padding:8px 16px;background:var(--bg3);border-radius:9px;font-size:0.82rem">' +
        '<span style="color:var(--text3)">Valor em estoque: </span><strong>R$ ' +
        totalValor.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}) + '</strong></div>' : '') +
      (nBaixo ? '<div style="padding:8px 16px;background:rgba(224,124,0,0.12);border-radius:9px;font-size:0.82rem;color:var(--amber)">' +
        '<strong>' + nBaixo + '</strong> abaixo do mínimo</div>' : '') +
      (nZerado ? '<div style="padding:8px 16px;background:rgba(192,57,43,0.12);border-radius:9px;font-size:0.82rem;color:var(--red)">' +
        '<strong>' + nZerado + '</strong> zerado' + (nZerado>1?'s':'') + '</div>' : '') +
    '</div>';
  }

  if (!produtos.length) {
    return html + '<div class="empty-state">' + iconEmpty() +
      '<p>' + (busca ? 'Nenhuma matéria prima encontrada.' : 'Nenhuma matéria prima cadastrada.') + '</p></div>';
  }

  // Tabela
  html += '<div class="card" style="padding:0;overflow:hidden">' +
    '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.86rem">' +
    '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">' +
      '<th style="text-align:left;padding:10px 14px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Matéria Prima</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Estoque</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Mínimo</th>' +
      '<th style="text-align:right;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Custo médio</th>' +
      '<th style="text-align:right;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Valor total</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Status</th>' +
      '<th style="padding:10px 14px"></th>' +
    '</tr></thead><tbody>';

  produtos.forEach(function(o, k) {
    var p = o.p, i = o.i;
    var n = nivel(p);
    var cor   = n === 0 ? 'var(--red)' : (n === 1 ? 'var(--amber)' : 'var(--green)');
    var badge = n === 0 ? 'Zerado'     : (n === 1 ? 'Baixo'        : 'OK');
    var temCmp = typeof p.cmp === 'number' && p.cmp > 0;

    html += '<tr style="border-bottom:0.5px solid var(--border);' + (k % 2 ? 'background:var(--bg3)' : '') + '">' +
      '<td style="padding:9px 14px;font-weight:600">' + esc(p.nome) +
        (p.unidade ? '<span style="font-weight:400;color:var(--text3);font-size:0.78rem"> · ' + esc(p.unidade) + '</span>' : '') +
      '</td>' +
      '<td style="padding:9px 12px;text-align:center;font-weight:700;font-size:1rem;color:' + cor + '">' + p.qtd + '</td>' +
      '<td style="padding:9px 12px;text-align:center;color:var(--text3)">' + (p.minimo || '—') + '</td>' +
      '<td style="padding:9px 12px;text-align:right">' + (temCmp ? 'R$ ' + p.cmp.toFixed(4) : '<span style="color:var(--text3)">—</span>') + '</td>' +
      '<td style="padding:9px 12px;text-align:right;font-weight:600">' +
        (temCmp ? 'R$ ' + (p.qtd * p.cmp).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}) : '<span style="color:var(--text3)">—</span>') +
      '</td>' +
      '<td style="padding:9px 12px;text-align:center">' +
        '<span style="font-size:0.72rem;font-weight:700;padding:2px 10px;border-radius:20px;background:' + cor + '18;color:' + cor + '">' + badge + '</span>' +
      '</td>' +
      '<td style="padding:9px 14px;text-align:right;white-space:nowrap">' +
        (podeOperarEstoque() ? '<button onclick="estoqueAbrirModalMov(' + i + ',\'entrada\')" title="Entrada" style="background:none;border:0.5px solid var(--border2);border-radius:7px;padding:3px 9px;color:var(--green);cursor:pointer;font-size:0.8rem;margin-right:4px">+</button>' +
                              '<button onclick="estoqueAbrirModalMov(' + i + ',\'saida\')" title="Saída" style="background:none;border:0.5px solid var(--border2);border-radius:7px;padding:3px 9px;color:var(--red);cursor:pointer;font-size:0.8rem;margin-right:4px">−</button>' : '') +
        (estoqueLiberado() ? '<button onclick="estoqueAbrirModalProduto(' + i + ')" title="Editar" style="background:none;border:none;cursor:pointer;font-size:0.85rem;padding:2px 5px">✏️</button>' +
                     '<button onclick="estoqueExcluirProduto(' + i + ')" title="Excluir" style="background:none;border:none;color:var(--red);cursor:pointer;font-size:0.9rem;padding:2px 5px">×</button>' : '') +
      '</td>' +
    '</tr>';
  });

  html += '</tbody></table></div></div>';
  return html;
}

function estoqueSetBusca(v) {
  _estoqueBusca = v;
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
  var inp = document.querySelector('input[placeholder^="Buscar matéria"]');
  if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
}

function estoqueSetOrdem(v) {
  _estoqueOrdem = v;
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
}

// Estoque com acesso livre: qualquer usuario logado pode cadastrar, editar,
// excluir e movimentar. isAdmin() continua existindo para as outras paginas.
function estoqueLiberado() {
  return !!(state && state.currentUser);
}
function podeOperarEstoque() {
  return estoqueLiberado();
}

// ── PRODUÇÃO: saída de matéria prima que vira produto acabado ───────────────

// Produtos acabados vinculados a uma matéria prima
function estoqueAcabadosDaMp(nomeMp) {
  return estoqueAcabados().map(function(p, i){ return { p:p, i:i }; })
    .filter(function(o){ return o.p.materiaPrima === nomeMp; });
}

function estoqueMovProdutoChange() {
  var box  = document.getElementById('est-mov-producao');
  var selP = document.getElementById('est-mov-produto');
  var selT = document.getElementById('est-mov-tipo');
  if (!box || !selP) return;

  var tipo = selT ? selT.value : 'saida';
  var idx  = selP.value;

  if (tipo !== 'saida' || idx === '') { box.style.display = 'none'; box.innerHTML = ''; return; }

  var mp = state.estoque.produtos[parseInt(idx)];
  if (!mp) { box.style.display = 'none'; return; }

  var acabados = estoqueAcabadosDaMp(mp.nome);
  if (!acabados.length) {
    box.style.display = 'block';
    box.innerHTML = '<div style="font-size:0.83rem;color:var(--text3)">' +
      'Nenhum produto acabado vinculado a <strong>' + esc(mp.nome) + '</strong>. ' +
      'A saída será registrada apenas como baixa de estoque.</div>';
    return;
  }

  box.style.display = 'block';
  box.innerHTML =
    '<div style="font-weight:700;font-size:0.88rem;margin-bottom:0.3rem">🏭 Produção</div>' +
    '<div style="font-size:0.8rem;color:var(--text2);margin-bottom:0.8rem">' +
      'Informe quanto foi produzido de cada item. A baixa de <strong>' + esc(mp.nome) + '</strong> é o valor que você digitar no campo Quantidade acima.' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;gap:7px">' +
      acabados.map(function(o) {
        var p = o.p;
        return '<div style="display:flex;align-items:center;gap:10px">' +
          '<div style="flex:1;min-width:0">' +
            '<div style="font-size:0.85rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(p.nome) + '</div>' +
            '<div style="font-size:0.72rem;color:var(--text3)">' + esc(p.sku||'') + ' · ' + p.peso + ' ' + esc(p.unidade||'kg') + ' · estoque atual: ' + (p.qtd || 0) + '</div>' +
          '</div>' +
          '<input type="number" min="0" step="1" value="0" data-pa="' + o.i + '" data-nome="' + esc(p.nome) + '" ' +
            'class="est-prod-qtd" oninput="estoqueCalcProducao()" ' +
            'style="width:90px;padding:0.45rem 0.6rem;border:1px solid var(--border);border-radius:7px;background:var(--input-bg);color:var(--text);font-size:0.9rem;text-align:center">' +
        '</div>';
      }).join('') +
    '</div>' +
    '<div id="est-prod-resumo" style="margin-top:0.8rem;padding-top:0.7rem;border-top:1px solid var(--border);font-size:0.83rem;color:var(--text2)"></div>';

  estoqueCalcProducao();
}

// Apenas informa o que sera lancado. Nao altera a quantidade da materia prima.
function estoqueCalcProducao() {
  var inputs = document.querySelectorAll('.est-prod-qtd');
  var resumo = document.getElementById('est-prod-resumo');
  if (!inputs.length || !resumo) return;

  var itens = [], totalUn = 0;
  Array.prototype.forEach.call(inputs, function(inp) {
    var q = parseFloat(String(inp.value).replace(',','.')) || 0;
    if (q > 0) {
      totalUn += q;
      itens.push(q + 'x ' + (inp.getAttribute('data-nome') || ''));
    }
  });

  var qtdEl = document.getElementById('est-mov-qtd');
  var saida = qtdEl ? (parseFloat(String(qtdEl.value).replace(',','.')) || 0) : 0;

  var selP = document.getElementById('est-mov-produto');
  var mp = (selP && selP.value !== '') ? state.estoque.produtos[parseInt(selP.value)] : null;
  var disponivel = mp ? mp.qtd : 0;
  var unMp = mp ? (mp.unidade || 'un') : '';

  if (!totalUn) {
    resumo.innerHTML = '<span style="color:var(--text3)">Sem produção informada — será registrada apenas a baixa de estoque.</span>';
    return;
  }

  resumo.innerHTML =
    '<div>Entrada no produto acabado: <strong>' + itens.join(', ') + '</strong></div>' +
    '<div style="margin-top:4px">Baixa em ' + esc(mp ? mp.nome : '') + ': <strong>' + saida + ' ' + esc(unMp) + '</strong>' +
      ' <span style="color:var(--text3)">(o valor que você digitou no campo Quantidade)</span></div>' +
    (saida > disponivel
      ? '<div style="color:var(--red);font-weight:600;margin-top:4px">⚠ Estoque insuficiente: disponível ' + disponivel + '</div>'
      : '<div style="color:var(--text3);margin-top:4px">Saldo após a baixa: ' + (Math.round((disponivel - saida) * 1000) / 1000) + '</div>');
}

// Le o que foi produzido no painel
function estoqueLerProducao() {
  var inputs = document.querySelectorAll('.est-prod-qtd');
  var out = [];
  Array.prototype.forEach.call(inputs, function(inp) {
    var q = parseFloat(inp.value) || 0;
    if (q > 0) out.push({ idx: parseInt(inp.getAttribute('data-pa')), qtd: q });
  });
  return out;
}


// ── PRODUTO ACABADO ─────────────────────────────────────────────────────────

function estoqueAcabados() {
  if (!state.estoque.acabados) state.estoque.acabados = [];
  return state.estoque.acabados;
}

function renderEstoqueAcabado() {
  var lista = estoqueAcabados().slice().map(function(p,i){ return {p:p,i:i}; });
  var busca = (_estoqueBuscaPa || '').toLowerCase();
  if (busca) lista = lista.filter(function(o){
    return (o.p.nome||'').toLowerCase().indexOf(busca) !== -1 || (o.p.sku||'').toLowerCase().indexOf(busca) !== -1;
  });
  lista.sort(function(a,b){ return (a.p.nome||'').localeCompare(b.p.nome||'', 'pt-BR'); });

  var html =
    '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:1rem">' +
      '<input type="text" placeholder="Buscar produto ou SKU..." value="' + esc(_estoqueBuscaPa || '') + '" ' +
        'oninput="estoqueSetBuscaPa(this.value)" ' +
        'style="flex:1;min-width:200px;padding:0.6rem 0.9rem;border:0.5px solid var(--border2);border-radius:9px;background:var(--input-bg);color:var(--text);font-size:0.9rem;outline:none">' +
      (estoqueLiberado() ? '<button class="btn btn-green" onclick="estoqueAbrirModalAcabado(null)">+ Novo Produto</button>' : '') +
    '</div>';

  if (!lista.length) {
    return html + '<div class="empty-state">' + iconEmpty() +
      '<p>' + (busca ? 'Nenhum produto encontrado.' : 'Nenhum produto acabado cadastrado.') + '</p></div>';
  }

  html += '<div class="card" style="padding:0;overflow:hidden">' +
    '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.86rem">' +
    '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">' +
      '<th style="text-align:left;padding:10px 14px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Produto</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">SKU</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Peso</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Estoque</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Matéria Prima</th>' +
      '<th style="text-align:right;padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Custo do insumo</th>' +
      '<th style="padding:10px 14px"></th>' +
    '</tr></thead><tbody>';

  lista.forEach(function(o, k) {
    var p = o.p, i = o.i;
    var mp = estoqueAchaMp(p.materiaPrima);
    var custo = (mp && typeof mp.cmp === 'number' && p.peso) ? mp.cmp * p.peso : null;

    html += '<tr style="border-bottom:0.5px solid var(--border);' + (k % 2 ? 'background:var(--bg3)' : '') + '">' +
      '<td style="padding:9px 14px;font-weight:600">' + esc(p.nome) + '</td>' +
      '<td style="padding:9px 12px"><code style="font-size:0.8rem;background:var(--bg3);padding:1px 7px;border-radius:5px">' + esc(p.sku || '—') + '</code></td>' +
      '<td style="padding:9px 12px;text-align:center">' + (p.peso ? p.peso + ' ' + esc(p.unidade || 'kg') : '—') + '</td>' +
      '<td style="padding:9px 12px;text-align:center;font-weight:700;font-size:1rem;color:' +
        ((p.qtd||0) <= 0 ? 'var(--red)' : 'var(--green)') + '">' + (p.qtd || 0) + '</td>' +
      '<td style="padding:9px 12px">' +
        (p.materiaPrima
          ? esc(p.materiaPrima) + (mp ? '' : '<span style="color:var(--amber);font-size:0.75rem"> (não encontrada)</span>')
          : '<span style="color:var(--text3)">—</span>') +
      '</td>' +
      '<td style="padding:9px 12px;text-align:right;font-weight:600">' +
        (custo !== null ? 'R$ ' + custo.toFixed(2) : '<span style="color:var(--text3)">—</span>') +
      '</td>' +
      '<td style="padding:9px 14px;text-align:right;white-space:nowrap">' +
        (podeOperarEstoque() ? '<button onclick="estoqueMovAcabado(' + i + ',\'entrada\')" title="Entrada" style="background:none;border:0.5px solid var(--border2);border-radius:7px;padding:3px 9px;color:var(--green);cursor:pointer;font-size:0.8rem;margin-right:4px">+</button>' +
                              '<button onclick="estoqueMovAcabado(' + i + ',\'saida\')" title="Saída" style="background:none;border:0.5px solid var(--border2);border-radius:7px;padding:3px 9px;color:var(--red);cursor:pointer;font-size:0.8rem;margin-right:4px">−</button>' : '') +
        (estoqueLiberado() ? '<button onclick="estoqueAbrirModalAcabado(' + i + ')" title="Editar" style="background:none;border:none;cursor:pointer;font-size:0.85rem;padding:2px 5px">✏️</button>' +
                     '<button onclick="estoqueExcluirAcabado(' + i + ')" title="Excluir" style="background:none;border:none;color:var(--red);cursor:pointer;font-size:0.9rem;padding:2px 5px">×</button>' : '') +
      '</td>' +
    '</tr>';
  });

  html += '</tbody></table></div></div>';
  return html;
}

// Entrada / saida manual no estoque do produto acabado
function estoqueMovAcabado(idx, tipo) {
  var p = estoqueAcabados()[idx];
  if (!p) return;
  var modal = document.getElementById('modal');
  var mc    = document.getElementById('modal-content');
  if (!modal || !mc) return;

  var ehEntrada = tipo === 'entrada';
  mc.innerHTML =
    '<div style="padding:1.5rem;min-width:320px;max-width:400px">' +
      '<div style="font-size:1.1rem;font-weight:700;margin-bottom:4px">' +
        (ehEntrada ? '📥 Entrada' : '📤 Saída') + ' — Produto Acabado</div>' +
      '<div style="font-size:0.85rem;color:var(--text3);margin-bottom:1.25rem">' +
        esc(p.nome) + ' · estoque atual: <strong>' + (p.qtd || 0) + '</strong></div>' +

      '<div style="margin-bottom:12px">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Quantidade *</label>' +
        '<input id="pa-mov-qtd" type="number" min="1" step="1" value="1" class="tn-input" style="width:100%;margin:0">' +
      '</div>' +

      '<div style="margin-bottom:1.25rem">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Observação</label>' +
        '<input id="pa-mov-obs" class="tn-input" placeholder="' +
          (ehEntrada ? 'Ex: ajuste de inventário' : 'Ex: venda, perda, avaria') + '" style="width:100%;margin:0">' +
      '</div>' +

      '<div style="display:flex;gap:8px">' +
        '<button class="btn" style="flex:1" onclick="closeModal()">Cancelar</button>' +
        '<button class="btn ' + (ehEntrada ? 'btn-green' : 'btn-red') + '" style="flex:1" ' +
          'onclick="estoqueSalvarMovAcabado(' + idx + ',\'' + tipo + '\')">✓ Confirmar</button>' +
      '</div>' +
      '<div id="pa-mov-status" style="font-size:0.82rem;color:var(--red);text-align:center;margin-top:8px;min-height:1.2em"></div>' +
    '</div>';

  modal.style.display = 'flex';
  setTimeout(function(){ var e = document.getElementById('pa-mov-qtd'); if (e) { e.focus(); e.select(); } }, 50);
}

function estoqueSalvarMovAcabado(idx, tipo) {
  var p = estoqueAcabados()[idx];
  if (!p) return;
  var qtd = parseFloat(((document.getElementById('pa-mov-qtd')||{}).value || '0').replace(',','.')) || 0;
  var obs = ((document.getElementById('pa-mov-obs')||{}).value || '').trim();
  var st  = document.getElementById('pa-mov-status');

  if (qtd <= 0) { if (st) st.textContent = '⚠ Informe uma quantidade válida.'; return; }
  var atual = p.qtd || 0;
  if (tipo === 'saida' && qtd > atual) {
    if (st) st.textContent = '⚠ Quantidade maior que o estoque (' + atual + ').';
    return;
  }

  p.qtd = tipo === 'entrada' ? atual + qtd : atual - qtd;

  var now = new Date();
  state.estoque.movimentacoes.push({
    id: Date.now(),
    data: now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'}),
    dataISO: now.toISOString().slice(0,10),
    produto: p.nome,
    tipo: tipo,
    qtd: qtd,
    saldoApos: p.qtd,
    usuario: state.currentUser ? state.currentUser.login : '--',
    obs: obs,
    acabado: true,
  });

  addLog((tipo === 'entrada' ? 'Entrada' : 'Saída') + ' de produto acabado: ' + qtd + 'x ' + p.nome +
    ' (antes: ' + atual + ' → agora: ' + p.qtd + ')');
  saveState();
  closeModal();
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
}

function estoqueAchaMp(nome) {
  if (!nome) return null;
  return (state.estoque.produtos || []).find(function(p){ return p.nome === nome; }) || null;
}

function estoqueSetBuscaPa(v) {
  _estoqueBuscaPa = v;
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
  var inp = document.querySelector('input[placeholder^="Buscar produto"]');
  if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
}

function estoqueAbrirModalAcabado(idx) {
  var p = (idx !== null && idx !== undefined) ? estoqueAcabados()[idx] : null;
  var modal = document.getElementById('modal');
  var mc    = document.getElementById('modal-content');
  if (!modal || !mc) return;

  var mps = (state.estoque.produtos || []);

  mc.innerHTML =
    '<div style="padding:1.5rem;min-width:340px;max-width:440px">' +
      '<div style="font-size:1.1rem;font-weight:700;margin-bottom:1.25rem">' +
        (p ? '✏️ Editar Produto Acabado' : '+ Novo Produto Acabado') + '</div>' +

      '<div style="margin-bottom:12px">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Nome *</label>' +
        '<input id="pa-nome" class="tn-input" placeholder="Ex: Semente de Chia 1kg" value="' + esc(p ? p.nome : '') + '" style="width:100%;margin:0">' +
      '</div>' +

      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">' +
        '<div>' +
          '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">SKU *</label>' +
          '<input id="pa-sku" class="tn-input" placeholder="chia1" value="' + esc(p ? (p.sku||'') : '') + '" style="width:100%;margin:0">' +
        '</div>' +
        '<div>' +
          '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Peso *</label>' +
          '<div style="display:flex;gap:6px">' +
            '<input id="pa-peso" type="number" step="0.001" class="tn-input" placeholder="1" value="' + (p && p.peso ? p.peso : '') + '" style="flex:1;margin:0">' +
            '<input id="pa-unidade" class="tn-input" placeholder="kg" value="' + esc(p ? (p.unidade||'kg') : 'kg') + '" style="width:60px;margin:0">' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div style="margin-bottom:12px">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Matéria Prima *</label>' +
        '<select id="pa-mp" class="tn-input" style="width:100%;margin:0">' +
          '<option value="">Selecione...</option>' +
          mps.map(function(m) {
            var sel = (p && p.materiaPrima === m.nome) ? ' selected' : '';
            var cmpTxt = (typeof m.cmp === 'number' && m.cmp > 0) ? ' — CMP R$ ' + m.cmp.toFixed(4) : '';
            return '<option value="' + esc(m.nome) + '"' + sel + '>' + esc(m.nome) + cmpTxt + '</option>';
          }).join('') +
        '</select>' +
        (mps.length ? '' : '<div style="font-size:0.75rem;color:var(--amber);margin-top:4px">Cadastre uma matéria prima primeiro.</div>') +
      '</div>' +

      '<div style="margin-bottom:12px">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Estoque mínimo (aviso na TV)</label>' +
        '<input id="pa-minimo" type="number" min="0" class="tn-input" placeholder="0 = sem aviso" value="' + (p && p.minimo ? p.minimo : '') + '" style="width:100%;margin:0">' +
      '</div>' +

      '<div style="display:flex;gap:8px">' +
        '<button class="btn" style="flex:1" onclick="closeModal()">Cancelar</button>' +
        '<button class="btn btn-green" style="flex:1" onclick="estoqueSalvarAcabado(' + (idx !== null && idx !== undefined ? idx : 'null') + ')">💾 Salvar</button>' +
      '</div>' +
      '<div id="pa-status" style="font-size:0.82rem;color:var(--red);text-align:center;margin-top:8px;min-height:1.2em"></div>' +
    '</div>';

  modal.style.display = 'flex';
  setTimeout(function(){ var e = document.getElementById('pa-nome'); if (e) e.focus(); }, 50);
}

function estoqueSalvarAcabado(idx) {
  var nome    = ((document.getElementById('pa-nome')    ||{}).value || '').trim();
  var sku     = ((document.getElementById('pa-sku')     ||{}).value || '').trim().toLowerCase();
  var peso    = parseFloat((document.getElementById('pa-peso')||{}).value || 0);
  var unidade = ((document.getElementById('pa-unidade') ||{}).value || 'kg').trim();
  var mp      = ((document.getElementById('pa-mp')      ||{}).value || '');
  var minimo  = parseFloat((document.getElementById('pa-minimo')||{}).value || 0) || 0;
  var st      = document.getElementById('pa-status');
  function erro(t){ if (st) st.textContent = t; }

  if (!nome) return erro('⚠ Informe o nome do produto.');
  if (!sku)  return erro('⚠ Informe o SKU.');
  if (!peso || peso <= 0) return erro('⚠ Informe o peso.');
  if (!mp)   return erro('⚠ Selecione a matéria prima.');

  var lista = estoqueAcabados();
  var dup = lista.some(function(p, i){ return p.sku === sku && i !== idx; });
  if (dup) return erro('⚠ Já existe um produto com o SKU "' + sku + '".');

  var reg = { nome:nome, sku:sku, peso:peso, unidade:unidade, materiaPrima:mp, qtd:0, minimo:minimo };

  if (idx !== null && idx !== 'null' && lista[idx]) {
    // Preserva o estoque e quaisquer outros campos já gravados no produto
    reg = Object.assign({}, lista[idx], reg, { qtd: lista[idx].qtd || 0 });
    lista[idx] = reg;
    addLog('Editou produto acabado: "' + nome + '"');
  } else {
    lista.push(reg);
    addLog('Cadastrou produto acabado: "' + nome + '" (' + sku + ')');
  }

  saveState();
  closeModal();
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
}

function estoqueExcluirAcabado(idx) {
  var lista = estoqueAcabados();
  var p = lista[idx];
  if (!p) return;
  if (!confirm('Excluir o produto acabado "' + p.nome + '"?')) return;
  lista.splice(idx, 1);
  addLog('Excluiu produto acabado: "' + p.nome + '"');
  saveState();
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
}

// ── INSUMOS (limpeza, escritório, embalagens) ───────────────────────────────
// Lista simples: nome, quantidade, unidade e mínimo — tudo digitado pelo usuário.
// Não mexe em matéria prima nem em produto acabado.

var _estoqueBuscaIns = '';

var INSUMOS_INICIAIS = [
  'Pacote de Papel Higiênico', 'Papel Sulfite', 'Detergente', 'Caixa Etiqueta Grande', 'Álcool',
  'Etiqueta Pequena', 'Água Sanitária', 'Papel Toalha', 'Sapólio', 'Desinfetante', 'Sabonete',
  'Pano Perfex', 'Saco de Lixo', 'Caixa Óleo 3L', 'Caixa Óleo 1L', 'Caixa Óleo 500ml',
  'Caixa Maleta', 'Caixa Cereais', 'Caixa de Fita Adesiva', 'Stretch Transparente', 'Embalagem Cereais'
];

function estoqueInsumos() {
  if (!Array.isArray(state.estoque.insumos)) state.estoque.insumos = [];
  return state.estoque.insumos;
}

// Cadastra a lista inicial uma única vez (a flag impede recriar se o usuário apagar tudo)
function estoqueSemearInsumos() {
  if (state.estoque.insumosIniciado || estoqueInsumos().length) return false;
  INSUMOS_INICIAIS.forEach(function(n) { state.estoque.insumos.push({ nome: n, qtd: 0, unidade: '', minimo: 0 }); });
  state.estoque.insumosIniciado = true;
  addLog('Cadastrou a lista inicial de insumos (' + INSUMOS_INICIAIS.length + ' itens)');
  return true;
}

function renderEstoqueInsumos() {
  var lista = estoqueInsumos().slice().map(function(p,i){ return {p:p,i:i}; });
  var busca = (_estoqueBuscaIns || '').toLowerCase();
  if (busca) lista = lista.filter(function(o){ return (o.p.nome||'').toLowerCase().indexOf(busca) !== -1; });
  lista.sort(function(a,b){ return (a.p.nome||'').localeCompare(b.p.nome||'', 'pt-BR'); });

  function nivel(p){ var q = Number(p.qtd)||0; return q <= 0 ? 0 : (q <= (Number(p.minimo)||0) ? 1 : 2); }
  var nZerado = 0, nBaixo = 0;
  estoqueInsumos().forEach(function(p){ var n = nivel(p); if (n === 0) nZerado++; else if (n === 1) nBaixo++; });

  var html =
    '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:1rem">' +
      '<input type="text" placeholder="Buscar insumo..." value="' + esc(_estoqueBuscaIns || '') + '" ' +
        'oninput="estoqueSetBuscaIns(this.value)" ' +
        'style="flex:1;min-width:200px;padding:0.6rem 0.9rem;border:0.5px solid var(--border2);border-radius:9px;background:var(--input-bg);color:var(--text);font-size:0.9rem;outline:none">' +
      (estoqueLiberado() ? '<button class="btn btn-green" onclick="estoqueAbrirModalInsumo(null)">+ Novo Insumo</button>' : '') +
    '</div>';

  if (estoqueInsumos().length) {
    html += '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:1rem">' +
      '<div style="padding:8px 16px;background:var(--bg3);border-radius:9px;font-size:0.82rem">' +
        '<span style="color:var(--text3)">Itens: </span><strong>' + estoqueInsumos().length + '</strong></div>' +
      (nBaixo ? '<div style="padding:8px 16px;background:rgba(224,124,0,0.12);border-radius:9px;font-size:0.82rem;color:var(--amber)">' +
        '<strong>' + nBaixo + '</strong> abaixo do mínimo</div>' : '') +
      (nZerado ? '<div style="padding:8px 16px;background:rgba(192,57,43,0.12);border-radius:9px;font-size:0.82rem;color:var(--red)">' +
        '<strong>' + nZerado + '</strong> zerado' + (nZerado>1?'s':'') + '</div>' : '') +
    '</div>';
  }

  if (!lista.length) {
    return html + '<div class="empty-state">' + iconEmpty() +
      '<p>' + (busca ? 'Nenhum insumo encontrado.' : 'Nenhum insumo cadastrado.') + '</p></div>';
  }

  var th = 'padding:10px 12px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)';
  html += '<div class="card" style="padding:0;overflow:hidden">' +
    '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.86rem">' +
    '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">' +
      '<th style="text-align:left;' + th + ';padding-left:14px">Insumo</th>' +
      '<th style="text-align:center;' + th + '">Estoque</th>' +
      '<th style="text-align:center;' + th + '">Mínimo</th>' +
      '<th style="text-align:center;' + th + '">Status</th>' +
      '<th style="padding:10px 14px"></th>' +
    '</tr></thead><tbody>';

  lista.forEach(function(o, k) {
    var p = o.p, i = o.i, n = nivel(p);
    var cor   = n === 0 ? 'var(--red)' : (n === 1 ? 'var(--amber)' : 'var(--green)');
    var badge = n === 0 ? 'Zerado'     : (n === 1 ? 'Baixo'        : 'OK');
    html += '<tr style="border-bottom:0.5px solid var(--border);' + (k % 2 ? 'background:var(--bg3)' : '') + '">' +
      '<td style="padding:9px 14px;font-weight:600">' + esc(p.nome) +
        (p.unidade ? '<span style="font-weight:400;color:var(--text3);font-size:0.78rem"> · ' + esc(p.unidade) + '</span>' : '') +
      '</td>' +
      '<td style="padding:9px 12px;text-align:center;font-weight:700;font-size:1rem;color:' + cor + '">' + (Number(p.qtd)||0) + '</td>' +
      '<td style="padding:9px 12px;text-align:center;color:var(--text3)">' + (p.minimo || '—') + '</td>' +
      '<td style="padding:9px 12px;text-align:center">' +
        '<span style="font-size:0.72rem;font-weight:700;padding:2px 10px;border-radius:20px;background:' + cor + '18;color:' + cor + '">' + badge + '</span>' +
      '</td>' +
      '<td style="padding:9px 14px;text-align:right;white-space:nowrap">' +
        (podeOperarEstoque() ? '<button onclick="estoqueMovInsumo(' + i + ',\'entrada\')" title="Entrada" style="background:none;border:0.5px solid var(--border2);border-radius:7px;padding:3px 9px;color:var(--green);cursor:pointer;font-size:0.8rem;margin-right:4px">+</button>' +
                              '<button onclick="estoqueMovInsumo(' + i + ',\'saida\')" title="Saída" style="background:none;border:0.5px solid var(--border2);border-radius:7px;padding:3px 9px;color:var(--red);cursor:pointer;font-size:0.8rem;margin-right:4px">−</button>' : '') +
        (estoqueLiberado() ? '<button onclick="estoqueAbrirModalInsumo(' + i + ')" title="Editar" style="background:none;border:none;cursor:pointer;font-size:0.85rem;padding:2px 5px">✏️</button>' +
                     '<button onclick="estoqueExcluirInsumo(' + i + ')" title="Excluir" style="background:none;border:none;color:var(--red);cursor:pointer;font-size:0.9rem;padding:2px 5px">×</button>' : '') +
      '</td>' +
    '</tr>';
  });

  html += '</tbody></table></div></div>';
  return html;
}

function estoqueRedesenhar() {
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
}

function estoqueSetBuscaIns(v) {
  _estoqueBuscaIns = v;
  estoqueRedesenhar();
  var inp = document.querySelector('input[placeholder^="Buscar insumo"]');
  if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
}

function estoqueMovInsumo(idx, tipo) {
  var p = estoqueInsumos()[idx];
  if (!p) return;
  var modal = document.getElementById('modal');
  var mc    = document.getElementById('modal-content');
  if (!modal || !mc) return;
  var ehEntrada = tipo === 'entrada';
  mc.innerHTML =
    '<div style="padding:1.5rem;min-width:320px;max-width:400px">' +
      '<div style="font-size:1.1rem;font-weight:700;margin-bottom:4px">' +
        (ehEntrada ? '📥 Entrada' : '📤 Saída') + ' — Insumo</div>' +
      '<div style="font-size:0.85rem;color:var(--text3);margin-bottom:1.25rem">' +
        esc(p.nome) + ' · estoque atual: <strong>' + (Number(p.qtd)||0) + (p.unidade ? ' ' + esc(p.unidade) : '') + '</strong></div>' +
      '<div style="margin-bottom:12px">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Quantidade *</label>' +
        '<input id="ins-mov-qtd" type="number" min="0" step="any" value="1" class="tn-input" style="width:100%;margin:0">' +
      '</div>' +
      '<div style="margin-bottom:1.25rem">' +
        '<label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600">Observação</label>' +
        '<input id="ins-mov-obs" class="tn-input" placeholder="' + (ehEntrada ? 'Ex: compra' : 'Ex: uso na expedição') + '" style="width:100%;margin:0">' +
      '</div>' +
      '<div style="display:flex;gap:8px">' +
        '<button class="btn" style="flex:1" onclick="closeModal()">Cancelar</button>' +
        '<button class="btn ' + (ehEntrada ? 'btn-green' : 'btn-red') + '" style="flex:1" ' +
          'onclick="estoqueSalvarMovInsumo(' + idx + ',\'' + tipo + '\')">✓ Confirmar</button>' +
      '</div>' +
      '<div id="ins-mov-status" style="font-size:0.82rem;color:var(--red);text-align:center;margin-top:8px;min-height:1.2em"></div>' +
    '</div>';
  modal.style.display = 'flex';
  setTimeout(function(){ var e = document.getElementById('ins-mov-qtd'); if (e) { e.focus(); e.select(); } }, 50);
}

function estoqueSalvarMovInsumo(idx, tipo) {
  var p = estoqueInsumos()[idx];
  if (!p) return;
  var qtd = parseFloat(((document.getElementById('ins-mov-qtd')||{}).value || '0').replace(',','.')) || 0;
  var obs = ((document.getElementById('ins-mov-obs')||{}).value || '').trim();
  var st  = document.getElementById('ins-mov-status');
  if (qtd <= 0) { if (st) st.textContent = '⚠ Informe uma quantidade válida.'; return; }
  var atual = Number(p.qtd) || 0;
  if (tipo === 'saida' && qtd > atual) { if (st) st.textContent = '⚠ Quantidade maior que o estoque (' + atual + ').'; return; }

  p.qtd = Math.round((tipo === 'entrada' ? atual + qtd : atual - qtd) * 1000) / 1000;

  var now = new Date();
  state.estoque.movimentacoes.push({
    id: Date.now(),
    data: now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'}),
    dataISO: now.toISOString().slice(0,10),
    produto: p.nome,
    tipo: tipo,
    qtd: qtd,
    saldoApos: p.qtd,
    usuario: state.currentUser ? state.currentUser.login : '--',
    obs: obs,
    insumo: true,
  });
  addLog((tipo === 'entrada' ? 'Entrada' : 'Saída') + ' de insumo: ' + qtd + ' ' + p.nome +
    ' (antes: ' + atual + ' → agora: ' + p.qtd + ')');
  saveState();
  closeModal();
  estoqueRedesenhar();
}

function estoqueAbrirModalInsumo(idx) {
  var p = (idx !== null && idx !== undefined) ? estoqueInsumos()[idx] : null;
  var modal = document.getElementById('modal');
  var mc    = document.getElementById('modal-content');
  if (!modal || !mc) return;
  var lbl = 'font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px;font-weight:600';
  mc.innerHTML =
    '<div style="padding:1.5rem;min-width:320px;max-width:420px">' +
      '<div style="font-size:1.1rem;font-weight:700;margin-bottom:1.25rem">' + (p ? '✏️ Editar Insumo' : '+ Novo Insumo') + '</div>' +
      '<div style="margin-bottom:12px"><label style="' + lbl + '">Nome *</label>' +
        '<input id="ins-nome" class="tn-input" placeholder="Ex: Detergente" value="' + esc(p ? p.nome : '') + '" style="width:100%;margin:0"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">' +
        '<div><label style="' + lbl + '">Unidade</label>' +
          '<input id="ins-unidade" class="tn-input" placeholder="Ex: un, pacote, rolo" value="' + esc(p ? (p.unidade||'') : '') + '" style="width:100%;margin:0"></div>' +
        '<div><label style="' + lbl + '">Estoque mínimo</label>' +
          '<input id="ins-minimo" type="number" min="0" step="any" class="tn-input" placeholder="0 = sem aviso" value="' + (p && p.minimo ? p.minimo : '') + '" style="width:100%;margin:0"></div>' +
      '</div>' +
      (p ? '' : '<div style="margin-bottom:12px"><label style="' + lbl + '">Estoque inicial</label>' +
        '<input id="ins-qtd" type="number" min="0" step="any" class="tn-input" placeholder="0" style="width:100%;margin:0"></div>') +
      '<div style="display:flex;gap:8px;margin-top:0.5rem">' +
        '<button class="btn" style="flex:1" onclick="closeModal()">Cancelar</button>' +
        '<button class="btn btn-green" style="flex:1" onclick="estoqueSalvarInsumo(' + (p ? idx : 'null') + ')">💾 Salvar</button>' +
      '</div>' +
      '<div id="ins-status" style="font-size:0.82rem;color:var(--red);text-align:center;margin-top:8px;min-height:1.2em"></div>' +
    '</div>';
  modal.style.display = 'flex';
  setTimeout(function(){ var e = document.getElementById('ins-nome'); if (e) e.focus(); }, 50);
}

function estoqueSalvarInsumo(idx) {
  var nome    = ((document.getElementById('ins-nome')   ||{}).value || '').trim();
  var unidade = ((document.getElementById('ins-unidade')||{}).value || '').trim();
  var minimo  = parseFloat(((document.getElementById('ins-minimo')||{}).value || '0').replace(',','.')) || 0;
  var qtdEl   = document.getElementById('ins-qtd');
  var st      = document.getElementById('ins-status');
  if (!nome) { if (st) st.textContent = '⚠ Informe o nome do insumo.'; return; }

  var lista = estoqueInsumos();
  var dup = lista.some(function(p, i){ return (p.nome||'').toLowerCase() === nome.toLowerCase() && i !== idx; });
  if (dup) { if (st) st.textContent = '⚠ Já existe um insumo com esse nome.'; return; }

  if (idx !== null && lista[idx]) {
    lista[idx] = Object.assign({}, lista[idx], { nome: nome, unidade: unidade, minimo: minimo });
    addLog('Editou insumo: "' + nome + '"');
  } else {
    var qtd = qtdEl ? (parseFloat(String(qtdEl.value || '0').replace(',','.')) || 0) : 0;
    lista.push({ nome: nome, qtd: qtd, unidade: unidade, minimo: minimo });
    state.estoque.insumosIniciado = true;
    addLog('Cadastrou insumo: "' + nome + '"');
  }
  saveState();
  closeModal();
  estoqueRedesenhar();
}

function estoqueExcluirInsumo(idx) {
  var lista = estoqueInsumos();
  var p = lista[idx];
  if (!p) return;
  if (!confirm('Excluir o insumo "' + p.nome + '"?')) return;
  lista.splice(idx, 1);
  addLog('Excluiu insumo: "' + p.nome + '"');
  saveState();
  estoqueRedesenhar();
}

function renderEstoqueMovimentacao() {
  var produtos = state.estoque.produtos;
  var movs = state.estoque.movimentacoes;
  var isAdm = estoqueLiberado();
  var html = '';

  // Formulário de movimentação
  html +=
    '<div class="card" style="padding:1.25rem;margin-bottom:1.5rem">' +
      '<div class="card-header" style="margin-bottom:1rem"><span class="card-title">Registrar Movimentação</span></div>' +
      '<div style="display:grid;grid-template-columns:' + (isAdm ? '1.5fr 1fr 90px 100px 100px 1fr' : '1fr 100px 1fr') + ';gap:10px;align-items:end">' +
        '<div><label style="font-size:0.78rem;color:var(--text2);margin-bottom:4px;display:block">Produto</label>' +
          '<select id="est-mov-produto" onchange="estoqueMovProdutoChange()" style="width:100%;padding:0.6rem 0.8rem;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">' +
            '<option value="">Selecione...</option>' +
            produtos.map(function(p,i){ return '<option value="' + i + '">' + esc(p.nome) + ' (' + p.qtd + ' ' + esc(p.unidade||'un') + ')</option>'; }).join('') +
          '</select>' +
        '</div>' +
        (isAdm ?
          '<div><label style="font-size:0.78rem;color:var(--text2);margin-bottom:4px;display:block">Tipo</label>' +
            '<select id="est-mov-tipo" onchange="estoqueMovProdutoChange()" style="width:100%;padding:0.6rem 0.8rem;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">' +
              '<option value="entrada">📥 Entrada</option>' +
              '<option value="saida">📤 Saída</option>' +
            '</select>' +
          '</div>'
        : '<input type="hidden" id="est-mov-tipo" value="saida">') +
        '<div><label style="font-size:0.78rem;color:var(--text2);margin-bottom:4px;display:block">Quantidade</label>' +
          '<input type="number" id="est-mov-qtd" min="0" step="any" value="1" oninput="estoqueCalcProducao()" style="width:100%;padding:0.6rem 0.8rem;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">' +
        '</div>' +
        (isAdm ?
          '<div><label style="font-size:0.78rem;color:var(--text2);margin-bottom:4px;display:block">Custo R$/kg</label>' +
            '<input type="number" id="est-mov-custo" min="0" step="0.01" placeholder="0,00" style="width:100%;padding:0.6rem 0.8rem;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">' +
          '</div>' +
          '<div><label style="font-size:0.78rem;color:var(--text2);margin-bottom:4px;display:block">Frete R$/kg</label>' +
            '<input type="number" id="est-mov-frete" min="0" step="0.01" placeholder="0,00" style="width:100%;padding:0.6rem 0.8rem;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">' +
          '</div>'
        : '') +
        '<div><label style="font-size:0.78rem;color:var(--text2);margin-bottom:4px;display:block">Observação</label>' +
          '<input type="text" id="est-mov-obs" placeholder="Opcional" style="width:100%;padding:0.6rem 0.8rem;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">' +
        '</div>' +
      '</div>' +
      // Painel de producao: aparece na saida quando a MP tem produtos acabados
      '<div id="est-mov-producao" style="display:none;margin-top:1rem;padding:1rem;background:var(--bg3);border-radius:10px;border-left:4px solid var(--green)"></div>' +
      '<div style="margin-top:10px;display:flex;gap:8px;align-items:center">' +
        '<button class="btn btn-green" onclick="estoqueRegistrarMov()">✓ Registrar</button>' +
        '<span id="est-mov-status" style="font-size:0.85rem;color:var(--text2)"></span>' +
      '</div>' +
    '</div>';

  // Lista de movimentações
  html += '<div class="card" style="padding:1.25rem">';
  html += '<div class="card-header"><span class="card-title">Histórico de Movimentações</span>';
  if (movs.length) html += '<button class="btn btn-sm btn-red" onclick="estoqueLimparHistorico()">Limpar histórico</button>';
  html += '</div>';

  if (!movs.length) {
    html += '<div class="empty-state" style="padding:2rem 0">' + iconEmpty() + '<p>Nenhuma movimentação registrada ainda.</p></div>';
  } else {
    html += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.82rem">' +
      '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">' +
        '<th style="text-align:left;padding:8px 10px">Data/Hora</th>' +
        '<th style="text-align:left;padding:8px 10px">Produto</th>' +
        '<th style="text-align:center;padding:8px 10px">Tipo</th>' +
        '<th style="text-align:center;padding:8px 10px">Qtd</th>' +
        '<th style="text-align:left;padding:8px 10px">Saldo</th>' +
        '<th style="text-align:left;padding:8px 10px">Usuário</th>' +
        '<th style="text-align:left;padding:8px 10px">Obs.</th>' +
      '</tr></thead><tbody>';
    movs.slice().reverse().forEach(function(m, ri) {
      var isEnt = m.tipo === 'entrada';
      html += '<tr style="border-bottom:1px solid var(--border)' + (ri % 2 === 1 ? ';background:var(--bg3)' : '') + '">' +
        '<td style="padding:7px 10px;color:var(--text3);white-space:nowrap">' + esc(m.data) + '</td>' +
        '<td style="padding:7px 10px;font-weight:600">' + esc(m.produto) + '</td>' +
        '<td style="padding:7px 10px;text-align:center">' +
          '<span style="padding:2px 8px;border-radius:12px;font-size:0.75rem;font-weight:700;background:' + (isEnt ? 'var(--green)' : 'var(--red)') + '18;color:' + (isEnt ? 'var(--green)' : 'var(--red)') + '">' +
            (isEnt ? '📥 Entrada' : '📤 Saída') +
          '</span>' +
        '</td>' +
        '<td style="padding:7px 10px;text-align:center;font-weight:700;color:' + (isEnt ? 'var(--green)' : 'var(--red)') + '">' + (isEnt ? '+' : '-') + m.qtd + '</td>' +
        '<td style="padding:7px 10px;color:var(--text2)">' + (m.saldoApos !== undefined ? m.saldoApos : '--') + '</td>' +
        '<td style="padding:7px 10px;color:var(--text3)">' + esc(m.usuario || '--') + '</td>' +
        '<td style="padding:7px 10px;color:var(--text2)">' + esc(m.obs || '--') + '</td>' +
      '</tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';
  return html;
}

function renderEstoqueHistorico() {
  // Entradas reais com custo + registros manuais
  var movs = (state.estoque.movimentacoes || []).filter(function(m) {
    return m.tipo === 'entrada' && m.totalKg > 0;
  });
  var manuais = state.estoque.historicoManual || [];

  // Agrupa por produto
  var porProduto = {};
  function addReg(r) {
    if (!porProduto[r.produto]) porProduto[r.produto] = [];
    porProduto[r.produto].push(r);
  }
  movs.forEach(addReg);
  manuais.forEach(addReg);

  // Todos os produtos do estoque aparecem na lista mesmo sem histórico
  (state.estoque.produtos || []).forEach(function(p) {
    if (!porProduto[p.nome]) porProduto[p.nome] = [];
  });

  var nomes = Object.keys(porProduto);
  if (_estoqueHistOrdemAlfa) {
    nomes.sort(function(a,b){ return a.localeCompare(b,'pt-BR'); });
  } else {
    nomes.sort(function(a,b){
      var ta = porProduto[a].length, tb = porProduto[b].length;
      if (ta && !tb) return -1; if (!ta && tb) return 1;
      return a.localeCompare(b,'pt-BR');
    });
  }

  // ── DETALHE de um produto ──────────────────────────────────
  if (_estoqueHistProduto !== null) {
    var nomeProd = _estoqueHistProduto;
    var regsAll  = (porProduto[nomeProd] || []).slice().sort(function(a,b){
      return (a.dataISO||'') < (b.dataISO||'') ? -1 : 1;
    });

    // ── Form de compra manual ────────────────────────────────
    var formManual =
      '<div class="card" style="padding:1.25rem;margin-bottom:1.25rem">' +
        '<div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text3);margin-bottom:1rem">+ Registrar compra histórica</div>' +
        '<div style="display:grid;grid-template-columns:1fr 120px 120px 120px auto;gap:8px;align-items:end;flex-wrap:wrap">' +
          '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:3px">Data da compra</label>' +
            '<input type="date" id="hist-data" style="width:100%;padding:8px 10px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.88rem"></div>' +
          '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:3px">Qtd (kg)</label>' +
            '<input type="number" id="hist-qtd" min="0" step="0.1" placeholder="0" style="width:100%;padding:8px 10px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.88rem"></div>' +
          '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:3px">Custo R$/kg</label>' +
            '<input type="number" id="hist-custo" min="0" step="0.01" placeholder="0,00" style="width:100%;padding:8px 10px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.88rem"></div>' +
          '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:3px">Frete R$/kg</label>' +
            '<input type="number" id="hist-frete" min="0" step="0.01" placeholder="0,00" style="width:100%;padding:8px 10px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.88rem"></div>' +
          '<button onclick="estoqueHistSalvarManual()" style="padding:8px 18px;background:var(--green);color:#fff;border:none;border-radius:8px;font-size:0.88rem;font-weight:600;cursor:pointer;white-space:nowrap;height:36px">Salvar</button>' +
        '</div>' +
        '<div id="hist-status" style="font-size:0.82rem;color:var(--text3);margin-top:6px"></div>' +
      '</div>';

    // ── Gráfico SVG ─────────────────────────────────────────
    var chartHtml = '';
    if (regsAll.length > 0) {
      var vals = regsAll.map(function(r){ return r.totalKg || 0; });
      var minV = Math.min.apply(null, vals);
      var maxV = Math.max.apply(null, vals);
      var range = maxV - minV || 1;
      var W = 620, H = 190, padL = 58, padR = 20, padT = 24, padB = 38;
      var chartW = W - padL - padR, chartH = H - padT - padB;
      var n = vals.length;
      function px(i){ return padL + (n < 2 ? chartW/2 : (i/(n-1))*chartW); }
      function py(v){ return padT + chartH - ((v-minV)/range)*chartH; }

      var yLabels = '';
      for (var yi = 0; yi <= 4; yi++) {
        var yv = minV + (range/4)*yi;
        var yy = padT + chartH - (yi/4)*chartH;
        yLabels += '<text x="'+(padL-6)+'" y="'+(yy+4)+'" text-anchor="end" font-size="10" fill="var(--text3)">R$'+yv.toFixed(2)+'</text>';
        yLabels += '<line x1="'+padL+'" y1="'+yy+'" x2="'+(W-padR)+'" y2="'+yy+'" stroke="var(--border2)" stroke-dasharray="3,3"/>';
      }
      var pts = regsAll.map(function(r,i){ return px(i)+','+py(r.totalKg); }).join(' ');
      var area = 'M'+px(0)+','+(padT+chartH)+' L'+regsAll.map(function(r,i){ return px(i)+','+py(r.totalKg); }).join(' L')+' L'+px(n-1)+','+(padT+chartH)+' Z';
      var dots = '', xLabs = '';
      regsAll.forEach(function(r,i){
        var x=px(i), y=py(r.totalKg);
        var isManu = r.manual ? ' opacity="0.7"' : '';
        dots += '<circle cx="'+x+'" cy="'+y+'" r="5" fill="var(--green)" stroke="var(--card)" stroke-width="2"'+isManu+'/>';
        dots += '<text x="'+x+'" y="'+(y-11)+'" text-anchor="middle" font-size="10" fill="var(--text2)" font-weight="600">R$'+r.totalKg.toFixed(2)+'</text>';
        if (n<=10 || i%Math.ceil(n/10)===0 || i===n-1) {
          var lbl = (r.dataISO||'').slice(5).replace('-','/');
          xLabs += '<text x="'+x+'" y="'+(H-4)+'" text-anchor="middle" font-size="10" fill="var(--text3)">'+lbl+'</text>';
        }
      });
      chartHtml =
        '<div style="background:var(--bg3);border:0.5px solid var(--border);border-radius:10px;padding:1rem;margin-bottom:1.25rem">'+
          '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block;overflow:visible">'+
            yLabels+
            '<path d="'+area+'" fill="var(--green)" opacity="0.08"/>'+
            '<polyline points="'+pts+'" fill="none" stroke="var(--green)" stroke-width="2.5" stroke-linejoin="round"/>'+
            dots+xLabs+
          '</svg>'+
        '</div>';
    }

    // ── KPIs ────────────────────────────────────────────────
    var kpis = '';
    if (regsAll.length) {
      var vals2 = regsAll.map(function(r){ return r.totalKg||0; });
      var minK = Math.min.apply(null,vals2), maxK = Math.max.apply(null,vals2);
      var avgK = vals2.reduce(function(s,v){return s+v;},0)/vals2.length;
      var ultimo = regsAll[regsAll.length-1];
      kpis =
        '<div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:1.25rem">'+
          '<div style="background:var(--bg3);border:0.5px solid var(--border);border-radius:10px;padding:10px 16px;min-width:100px">'+
            '<div style="font-size:0.68rem;color:var(--text3);text-transform:uppercase;letter-spacing:0.5px">Menor</div>'+
            '<div style="font-size:1.1rem;font-weight:800;color:var(--green)">R$ '+minK.toFixed(2)+'</div>'+
          '</div>'+
          '<div style="background:var(--bg3);border:0.5px solid var(--border);border-radius:10px;padding:10px 16px;min-width:100px">'+
            '<div style="font-size:0.68rem;color:var(--text3);text-transform:uppercase;letter-spacing:0.5px">Maior</div>'+
            '<div style="font-size:1.1rem;font-weight:800;color:var(--red)">R$ '+maxK.toFixed(2)+'</div>'+
          '</div>'+
          '<div style="background:var(--bg3);border:0.5px solid var(--border);border-radius:10px;padding:10px 16px;min-width:100px">'+
            '<div style="font-size:0.68rem;color:var(--text3);text-transform:uppercase;letter-spacing:0.5px">Média</div>'+
            '<div style="font-size:1.1rem;font-weight:800;color:var(--text)">R$ '+avgK.toFixed(2)+'</div>'+
          '</div>'+
          '<div style="background:var(--bg3);border:0.5px solid var(--border);border-radius:10px;padding:10px 16px;min-width:100px">'+
            '<div style="font-size:0.68rem;color:var(--text3);text-transform:uppercase;letter-spacing:0.5px">Último</div>'+
            '<div style="font-size:1.1rem;font-weight:800;color:var(--green)">R$ '+(ultimo.totalKg||0).toFixed(2)+'</div>'+
            '<div style="font-size:0.68rem;color:var(--text3)">'+(ultimo.dataISO||'')+'</div>'+
          '</div>'+
        '</div>';
    }

    // ── Tabela de registros ──────────────────────────────────
    var tabela = '';
    if (regsAll.length) {
      tabela =
        '<table style="width:100%;border-collapse:collapse;font-size:0.83rem">'+
          '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">'+
            '<th style="padding:8px 10px;text-align:left">Data</th>'+
            '<th style="padding:8px 10px;text-align:right">Qtd</th>'+
            '<th style="padding:8px 10px;text-align:right">Custo R$/kg</th>'+
            '<th style="padding:8px 10px;text-align:right">Frete R$/kg</th>'+
            '<th style="padding:8px 10px;text-align:right;color:var(--green)">Total R$/kg</th>'+
            '<th style="padding:8px 10px;text-align:center">Tipo</th>'+
            '<th style="padding:8px 10px"></th>'+
          '</tr></thead><tbody>'+
          regsAll.slice().reverse().map(function(r,ri){
            var isManu = !!r.manual;
            return '<tr style="border-bottom:1px solid var(--border)'+(ri%2===1?';background:var(--bg3)':'')+'">' +
              '<td style="padding:7px 10px;color:var(--text3)">'+(r.dataISO||r.data||'')+'</td>'+
              '<td style="padding:7px 10px;text-align:right">'+(r.qtd||'—')+'</td>'+
              '<td style="padding:7px 10px;text-align:right">R$ '+(r.custoKg||0).toFixed(2)+'</td>'+
              '<td style="padding:7px 10px;text-align:right">R$ '+(r.freteKg||0).toFixed(2)+'</td>'+
              '<td style="padding:7px 10px;text-align:right;font-weight:700;color:var(--green)">R$ '+(r.totalKg||0).toFixed(2)+'</td>'+
              '<td style="padding:7px 10px;text-align:center"><span style="font-size:0.7rem;padding:2px 7px;border-radius:12px;background:'+(isManu?'rgba(186,117,23,0.12)':'rgba(26,138,74,0.1)')+';color:'+(isManu?'var(--amber)':'var(--green)')+';">'+(isManu?'Manual':'Entrada')+'</span></td>'+
              '<td style="padding:7px 10px;text-align:center">'+(isManu?'<button onclick="estoqueHistExcluirManual(\''+r.id+'\')" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:0.85rem" title="Excluir">🗑</button>':'')+'</td>'+
            '</tr>';
          }).join('')+
        '</tbody></table>';
    } else {
      tabela = '<div style="text-align:center;padding:2rem;color:var(--text3);font-size:0.9rem">Nenhuma compra registrada ainda. Use o formulário acima.</div>';
    }

    return '' +
      '<button onclick="_estoqueHistProduto=null;var c=document.getElementById(\'page-content\');if(c)c.innerHTML=(state.currentPage===\'produtos\'?renderProdutos():renderEstoque());" '+
        'style="display:inline-flex;align-items:center;gap:6px;margin-bottom:1.25rem;background:none;border:0.5px solid var(--border2);border-radius:8px;padding:6px 14px;color:var(--text2);cursor:pointer;font-size:0.85rem">← Voltar</button>' +
      '<div style="font-size:1.1rem;font-weight:700;margin-bottom:1.25rem">' + esc(nomeProd) + '</div>' +
      formManual +
      '<div class="card" style="padding:1.5rem">' +
        kpis + chartHtml + tabela +
      '</div>';
  }

  // ── LISTA de produtos (formato lista, não cards) ────────────
  var alfaAtivo = _estoqueHistOrdemAlfa;
  var html =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.25rem;flex-wrap:wrap;gap:8px">' +
      '<div style="font-size:0.82rem;color:var(--text3)">' + nomes.length + ' produto(s)</div>' +
      '<button onclick="_estoqueHistOrdemAlfa=!' + alfaAtivo + ';var c=document.getElementById(\'page-content\');if(c)c.innerHTML=(state.currentPage===\'produtos\'?renderProdutos():renderEstoque());" ' +
        'style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border:0.5px solid var(--border2);border-radius:8px;background:var(--card);color:' + (alfaAtivo?'var(--green)':'var(--text2)') + ';cursor:pointer;font-size:0.85rem">' +
        'A → Z' + (alfaAtivo?' ✓':'') +
      '</button>' +
    '</div>' +
    '<div class="card" style="padding:0;overflow:hidden">' +
      '<table style="width:100%;border-collapse:collapse;font-size:0.88rem">' +
        '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">' +
          '<th style="padding:10px 16px;text-align:left;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Produto</th>' +
          '<th style="padding:10px 16px;text-align:center;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Compras</th>' +
          '<th style="padding:10px 16px;text-align:right;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Último preço</th>' +
          '<th style="padding:10px 16px;text-align:right;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Variação</th>' +
          '<th style="padding:10px 16px;width:48px"></th>' +
        '</tr></thead><tbody>';

  nomes.forEach(function(nome, ni) {
    var regs = (porProduto[nome]||[]).slice().sort(function(a,b){
      return (a.dataISO||'') < (b.dataISO||'') ? -1 : 1;
    });
    var temHist = regs.length > 0;
    var ultimo  = temHist ? regs[regs.length-1] : null;
    var primeiro = temHist ? regs[0] : null;
    var variacao = (regs.length > 1) ? ((ultimo.totalKg - primeiro.totalKg) / primeiro.totalKg * 100) : null;
    var corVar  = variacao === null ? 'var(--text3)' : (variacao > 0 ? 'var(--red)' : 'var(--green)');
    var sinalVar = variacao === null ? '—' : ((variacao > 0 ? '▲ ' : '▼ ') + Math.abs(variacao).toFixed(1) + '%');

    html += '<tr style="border-bottom:0.5px solid var(--border);cursor:pointer;transition:background 0.12s" ' +
      'onclick="_estoqueHistProduto=\'' + esc(nome) + '\';var c=document.getElementById(\'page-content\');if(c)c.innerHTML=(state.currentPage===\'produtos\'?renderProdutos():renderEstoque());" ' +
      'onmouseover="this.style.background=\'var(--bg3)\'" onmouseout="this.style.background=\'\'">'+
      '<td style="padding:12px 16px;font-weight:500">' + esc(nome) + '</td>' +
      '<td style="padding:12px 16px;text-align:center">' +
        (temHist
          ? '<span style="font-size:0.8rem;padding:2px 8px;border-radius:12px;background:rgba(26,138,74,0.1);color:var(--green);font-weight:600">' + regs.length + '</span>'
          : '<span style="font-size:0.8rem;color:var(--text3)">—</span>') +
      '</td>' +
      '<td style="padding:12px 16px;text-align:right;font-weight:700;color:' + (temHist?'var(--green)':'var(--text3)') + '">' +
        (temHist ? 'R$ ' + (ultimo.totalKg||0).toFixed(2) + '<span style="font-size:0.7rem;font-weight:400;color:var(--text3)">/kg</span>' : '—') +
      '</td>' +
      '<td style="padding:12px 16px;text-align:right;font-weight:600;font-size:0.85rem;color:' + corVar + '">' + sinalVar + '</td>' +
      '<td style="padding:12px 16px;text-align:right" onclick="event.stopPropagation()">' +
        '<button onclick="estoqueHistExcluirProduto(\'' + esc(nome) + '\')" ' +
          'style="background:none;border:0.5px solid var(--border2);border-radius:6px;color:var(--text3);cursor:pointer;padding:4px 8px;font-size:0.75rem;transition:all 0.15s" ' +
          'onmouseover="this.style.borderColor=\'var(--red)\';this.style.color=\'var(--red)\'" ' +
          'onmouseout="this.style.borderColor=\'var(--border2)\';this.style.color=\'var(--text3)\'">🗑</button>' +
      '</td>' +
    '</tr>';
  });

  html += '</tbody></table></div>';
  return html;
}

function estoqueHistSalvarManual() {
  var dataEl  = document.getElementById('hist-data');
  var qtdEl   = document.getElementById('hist-qtd');
  var custoEl = document.getElementById('hist-custo');
  var freteEl = document.getElementById('hist-frete');
  var status  = document.getElementById('hist-status');

  var dataISO = dataEl  ? dataEl.value.trim()                          : '';
  var qtd     = qtdEl   ? parseFloat(qtdEl.value.replace(',','.')) ||0 : 0;
  var custo   = custoEl ? parseFloat(custoEl.value.replace(',','.'))||0 : 0;
  var frete   = freteEl ? parseFloat(freteEl.value.replace(',','.'))||0 : 0;

  if (!dataISO) { if(status) status.textContent='⚠ Informe a data.'; return; }
  if (custo<=0 && frete<=0) { if(status) status.textContent='⚠ Informe ao menos custo ou frete.'; return; }

  if (!state.estoque.historicoManual) state.estoque.historicoManual = [];
  state.estoque.historicoManual.push({
    id: 'hm_'+Date.now(),
    produto: _estoqueHistProduto,
    dataISO: dataISO,
    qtd: qtd||null,
    custoKg: custo,
    freteKg: frete,
    totalKg: custo + frete,
    manual: true,
  });

  saveState();
  // Salva também no nó separado do Firebase para persistência garantida
  estoqueHistPushFirebase();
  if(status){ status.textContent='✓ Compra salva!'; setTimeout(function(){ status.textContent=''; },2000); }
  var c = document.getElementById('page-content');
  if(c) c.innerHTML = (state.currentPage==='produtos'?renderProdutos():renderEstoque());
}

function estoqueHistExcluirManual(id) {
  if (!confirm('Remover este registro?')) return;
  state.estoque.historicoManual = (state.estoque.historicoManual||[]).filter(function(r){ return r.id !== id; });
  saveState();
  estoqueHistPushFirebase();
  var c = document.getElementById('page-content');
  if(c) c.innerHTML = (state.currentPage==='produtos'?renderProdutos():renderEstoque());
}

function estoqueHistExcluirProduto(nome) {
  if (!confirm('Remover TODO o histórico de "' + nome + '"?\nIsso não afeta o estoque.')) return;
  state.estoque.historicoManual = (state.estoque.historicoManual||[]).filter(function(r){ return r.produto !== nome; });
  saveState();
  estoqueHistPushFirebase();
  var c = document.getElementById('page-content');
  if(c) c.innerHTML = (state.currentPage==='produtos'?renderProdutos():renderEstoque());
}

function estoqueHistPushFirebase() {
  var data = state.estoque.historicoManual || [];
  fetch(FIREBASE_URL + '/historicoManual.json', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).catch(function(e){ console.warn('[HistoricoPush] erro:', e); });
}

function estoqueHistLoadFirebase() {
  fetch(FIREBASE_URL + '/historicoManual.json')
    .then(function(r){ return r.json(); })
    .then(function(data){
      if (!Array.isArray(data) || data.length === 0) return;
      // Mescla sem duplicar
      var existentes = state.estoque.historicoManual || [];
      var ids = new Set(existentes.map(function(r){ return r.id; }));
      var novos = data.filter(function(r){ return !ids.has(r.id); });
      if (novos.length > 0) {
        state.estoque.historicoManual = existentes.concat(novos);
        console.log('[HistoricoLoad] Carregados ' + novos.length + ' registros do Firebase separado');
      }
    })
    .catch(function(e){ console.warn('[HistoricoLoad] erro:', e); });
}

function renderEstoqueCusto() {
  var custos = state.financeiro.custoProdutos || {};

  // Se custoProdutos estiver vazio, tenta carregar do Firebase
  if (Object.keys(custos).length === 0 && !_estoqueCustoCarregando) {
    _estoqueCustoCarregando = true;
    fetch(FIREBASE_URL + '/financeiro/meta.json')
      .then(function(r){ return r.json(); })
      .then(function(meta){
        _estoqueCustoCarregando = false;
        if (meta && meta.custoProdutos) {
          state.financeiro.custoProdutos = meta.custoProdutos;
          if (meta.despesas) {
            var raw = meta.despesas;
            state.financeiro.despesas = Array.isArray(raw) ? {'sem-mes': raw} : (raw || {});
          }
          if (meta.aliquota !== undefined) state.financeiro.aliquota = meta.aliquota;
          var c = document.getElementById('page-content');
          if (c && state.currentPage === 'produtos') c.innerHTML = renderProdutos();
          else if (c && _estoqueTab === 'custo') c.innerHTML = renderEstoque();
        }
      })
      .catch(function(){ _estoqueCustoCarregando = false; });
  }
  var sel = _estoqueCustoProdSel;

  // ── DETALHE: formulário de edição ───────────────────────────
  if (sel) {
    var prod = PRODUTOS_CUSTO.find(function(p){ return p.sku === sel; });
    if (!prod) { _estoqueCustoProdSel = null; }
    else {
      var c = custos[sel] || {};
      // Busca último preço do kg deste produto no histórico
      var ultimoKg = '';
      var hist = (state.estoque.historicoManual || []).concat(
        (state.estoque.movimentacoes||[]).filter(function(m){ return m.tipo==='entrada'&&m.totalKg>0; })
      );
      // tenta associar por nome do produto no histórico — heurística por palavras-chave do SKU
      var skuWords = sel.replace(/[0-9]/g,'').split(/(?=[A-Z])/).join(' ').toLowerCase();
      var maisRecente = null;
      hist.forEach(function(r){
        if (!r.totalKg) return;
        var nomeLow = (r.produto||'').toLowerCase();
        var match = skuMatchHist(sel, nomeLow);
        if (match) {
          if (!maisRecente || (r.dataISO||'') > (maisRecente.dataISO||'')) maisRecente = r;
        }
      });
      if (maisRecente) ultimoKg = maisRecente.totalKg;

      // Custo calculado automaticamente se preço/kg disponível
      var ultimoKgNum = parseFloat(ultimoKg) || 0;
      var custoProduto = c.custoManual !== undefined ? parseFloat(c.custoManual) :
        (ultimoKgNum ? round4((ultimoKgNum * prod.peso / 1000) + (parseFloat(c.embalagem)||0) + (parseFloat(c.caixa)||0)) : '');

      return '' +
        '<button onclick="_estoqueCustoProdSel=null;var el=document.getElementById(\'page-content\');if(el)el.innerHTML=(state.currentPage===\'produtos\'?renderProdutos():renderEstoque());" ' +
          'style="display:inline-flex;align-items:center;gap:6px;margin-bottom:1.25rem;background:none;border:0.5px solid var(--border2);border-radius:8px;padding:6px 14px;color:var(--text2);cursor:pointer;font-size:0.85rem">← Voltar</button>' +
        '<div class="card" style="padding:1.5rem;max-width:520px">' +
          '<div style="font-size:1rem;font-weight:700;margin-bottom:1.5rem">' + esc(prod.nome) + ' <span style="font-size:0.75rem;color:var(--text3);font-weight:400">SKU: '+prod.sku+'</span></div>' +
          (ultimoKgNum ? '<div style="background:rgba(26,138,74,0.08);border:0.5px solid rgba(26,138,74,0.2);border-radius:8px;padding:10px 14px;margin-bottom:1.25rem;font-size:0.83rem;color:var(--text2)">'+
            '📈 Último preço/kg no histórico: <strong style="color:var(--green)">'+finFmt(ultimoKgNum)+'/kg</strong> → custo ingrediente: <strong>'+finFmt(ultimoKgNum*prod.peso/1000)+'</strong> ('+prod.peso+'g)'+
            (custoProduto !== '' ? '<br>💰 Custo final do produto (ingrediente + embalagem + caixa): <strong style="color:var(--green);font-size:0.95rem">'+finFmt(custoProduto)+'</strong>' : '') +
          '</div>' : '<div style="background:rgba(186,117,23,0.08);border:0.5px solid rgba(186,117,23,0.2);border-radius:8px;padding:10px 14px;margin-bottom:1.25rem;font-size:0.83rem;color:var(--text2)">'+
            '⚠️ Nenhum preço/kg encontrado no Histórico de Preços para este produto. Informe o custo manualmente.'+
          '</div>') +
          '<div style="display:flex;flex-direction:column;gap:12px">' +
            '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:4px">Embalagem (R$)</label>' +
              '<input type="number" id="cp-emb" min="0" step="0.01" value="'+(c.embalagem||'')+'" placeholder="0,00" '+
              'style="width:100%;padding:9px 12px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">'+
            '</div>' +
            '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:4px">Caixa / Rateio (R$)</label>' +
              '<input type="number" id="cp-caixa" min="0" step="0.01" value="'+(c.caixa||'')+'" placeholder="0,00" '+
              'style="width:100%;padding:9px 12px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">'+
            '</div>' +
            '<div><label style="font-size:0.75rem;color:var(--text2);display:block;margin-bottom:4px">Custo do produto (R$) <span style="color:var(--text3);font-weight:400">— deixe em branco para calcular automaticamente</span></label>' +
              '<input type="number" id="cp-custo" min="0" step="0.0001" value="'+(c.custoManual !== undefined ? c.custoManual : '')+'" placeholder="Calculado automaticamente" '+
              'style="width:100%;padding:9px 12px;border:0.5px solid var(--border2);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:0.9rem">'+
            '</div>' +
          '</div>' +
          '<div id="cp-status" style="font-size:0.82rem;margin-top:10px;min-height:1.2em"></div>' +
          '<button onclick="estoqueSalvarCusto(\''+sel+'\')" ' +
            'style="margin-top:1rem;width:100%;padding:10px;background:var(--green);color:#fff;border:none;border-radius:9px;font-size:0.9rem;font-weight:600;cursor:pointer">Salvar</button>' +
        '</div>';
    }
  }

  // ── LISTA de produtos ────────────────────────────────────────
  var custoProdTotal = 0;
  var comCusto = 0;
  PRODUTOS_CUSTO.forEach(function(p){
    var custoDin = mgvCustoAtual(p.sku);
    if (custoDin !== null) { custoProdTotal += custoDin; comCusto++; }
  });

  var html =
    '<div style="margin-bottom:1rem;font-size:0.82rem;color:var(--text3)">' +
      comCusto + ' de ' + PRODUTOS_CUSTO.length + ' produtos com custo cadastrado' +
    '</div>' +
    '<div class="card" style="padding:0;overflow:hidden">' +
      '<table style="width:100%;border-collapse:collapse;font-size:0.87rem">' +
        '<thead><tr style="background:var(--bg3);border-bottom:2px solid var(--border)">' +
          '<th style="padding:10px 16px;text-align:left;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Produto</th>' +
          '<th style="padding:10px 16px;text-align:center;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">SKU</th>' +
          '<th style="padding:10px 16px;text-align:right;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Embalagem</th>' +
          '<th style="padding:10px 16px;text-align:right;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3)">Caixa</th>' +
          '<th style="padding:10px 16px;text-align:right;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text3);color:var(--green)">Custo Unit.</th>' +
          '<th style="padding:10px 16px;width:40px"></th>' +
        '</tr></thead><tbody>';

  PRODUTOS_CUSTO.forEach(function(p) {
    var c = custos[p.sku] || {};
    var custoDinamico = mgvCustoAtual(p.sku);
    html += '<tr style="border-bottom:0.5px solid var(--border);cursor:pointer;transition:background 0.12s" '+
      'onclick="_estoqueCustoProdSel=\''+p.sku+'\';var el=document.getElementById(\'page-content\');if(el)el.innerHTML=(state.currentPage===\'produtos\'?renderProdutos():renderEstoque());" '+
      'onmouseover="this.style.background=\'var(--bg3)\'" onmouseout="this.style.background=\'\'">'+
      '<td style="padding:11px 16px;font-weight:500">'+esc(p.nome)+'</td>'+
      '<td style="padding:11px 16px;text-align:center;font-size:0.78rem;color:var(--text3);font-family:monospace">'+p.sku+'</td>'+
      '<td style="padding:11px 16px;text-align:right;color:var(--text2)">'+(c.embalagem !== undefined ? 'R$ '+parseFloat(c.embalagem).toFixed(2) : '—')+'</td>'+
      '<td style="padding:11px 16px;text-align:right;color:var(--text2)">'+(c.caixa !== undefined ? 'R$ '+parseFloat(c.caixa).toFixed(2) : '—')+'</td>'+
      '<td style="padding:11px 16px;text-align:right;font-weight:700;color:'+(custoDinamico!==null?'var(--green)':'var(--text3)')+'">'+(custoDinamico!==null ? finFmt(custoDinamico) : '—')+'</td>'+
      '<td style="padding:11px 16px;text-align:right;color:var(--text3);font-size:0.8rem">→</td>'+
    '</tr>';
  });

  html += '</tbody></table></div>';
  return html;
}

function estoqueSalvarCusto(sku) {
  var embEl   = document.getElementById('cp-emb');
  var caixaEl = document.getElementById('cp-caixa');
  var custoEl = document.getElementById('cp-custo');
  var status  = document.getElementById('cp-status');

  var emb   = parseFloat((embEl  ?embEl.value:'').replace(',','.'))||0;
  var caixa = parseFloat((caixaEl?caixaEl.value:'').replace(',','.'))||0;
  var custoManualStr = (custoEl?custoEl.value:'').trim();
  var custoManual = custoManualStr !== '' ? parseFloat(custoManualStr.replace(',','.'))||0 : undefined;

  if (!state.financeiro.custoProdutos) state.financeiro.custoProdutos = {};

  // Calcula custo final: manual ou automático
  var prod = PRODUTOS_CUSTO.find(function(p){ return p.sku === sku; });
  var custoFinal = custoManual;
  if (custoFinal === undefined) {
    // tenta pegar do histórico
    var hist = (state.estoque.historicoManual||[]).concat(
      (state.estoque.movimentacoes||[]).filter(function(m){ return m.tipo==='entrada'&&m.totalKg>0; })
    );
    var maisRecente = null;
    hist.forEach(function(r){
      if (!r.totalKg) return;
      var nomeLow = (r.produto||'').toLowerCase();
      var match = skuMatchHist(sku, nomeLow);
      if (match && (!maisRecente||(r.dataISO||'')>(maisRecente.dataISO||''))) maisRecente = r;
    });
    if (maisRecente && prod) {
      custoFinal = maisRecente.totalKg * prod.peso / 1000 + emb + caixa;
    }
  }

  state.financeiro.custoProdutos[sku] = {
    embalagem: emb,
    caixa: caixa,
    custoManual: custoManual,
    custoFinal: custoFinal !== undefined ? round4(custoFinal) : undefined,
  };

  finSaveFirebase().then(function(){
    if(status){ status.textContent='✓ Salvo!'; status.style.color='var(--green)'; setTimeout(function(){ status.textContent=''; },2000); }
  });
}

function round4(v){ return Math.round(v*10000)/10000; }

function setupEstoque() {}

function estoqueSetTab(tab) {
  _estoqueTab = tab;
  _estoqueOrdemAberto = false;
  // Primeira vez que alguém abre Insumos: cadastra a lista inicial (ação do usuário, não em segundo plano)
  if (tab === 'insumos' && estoqueSemearInsumos()) saveState();
  navigate('estoque');
}

function estoqueToggleOrdem() {
  _estoqueOrdemAberto = !_estoqueOrdemAberto;
  var c = document.getElementById('page-content');
  if (c) c.innerHTML = renderEstoque();
  // Fecha se clicar fora
  if (_estoqueOrdemAberto) {
    setTimeout(function() {
      document.addEventListener('click', function fechar(e) {
        if (!e.target.closest || !e.target.closest('[data-est-ordem]')) {
          _estoqueOrdemAberto = false;
          var c2 = document.getElementById('page-content');
          if (c2) c2.innerHTML = renderEstoque();
          document.removeEventListener('click', fechar);
        }
      });
    }, 50);
  }
}

function estoqueRegistrarMov() {
  var idxEl   = document.getElementById('est-mov-produto');
  var tipoEl  = document.getElementById('est-mov-tipo');
  var qtdEl   = document.getElementById('est-mov-qtd');
  var obsEl   = document.getElementById('est-mov-obs');
  var custoEl = document.getElementById('est-mov-custo');
  var freteEl = document.getElementById('est-mov-frete');
  var status  = document.getElementById('est-mov-status');

  var idx   = idxEl  ? parseInt(idxEl.value)  : -1;
  var tipo  = tipoEl ? tipoEl.value           : 'saida';
  var qtd   = qtdEl  ? (parseFloat(String(qtdEl.value).replace(',','.')) || 0) : 0;
  var obs   = obsEl  ? obsEl.value.trim()     : '';
  var custo = custoEl ? parseFloat(custoEl.value.replace(',','.')) || 0 : 0;
  var frete = freteEl ? parseFloat(freteEl.value.replace(',','.')) || 0 : 0;

  if (isNaN(idx) || idx < 0 || !state.estoque.produtos[idx]) { if(status) status.textContent = '⚠ Selecione um produto.'; return; }
  if (!qtd || qtd <= 0) { if(status) status.textContent = '⚠ Informe uma quantidade válida.'; return; }

  // Producao informada no painel (saida que vira produto acabado)
  var producao = (tipo === 'saida' && typeof estoqueLerProducao === 'function') ? estoqueLerProducao() : [];

  var p = state.estoque.produtos[idx];
  if (tipo === 'saida' && qtd > p.qtd) { if(status) status.textContent = '⚠ Quantidade maior que o estoque (' + p.qtd + ').'; return; }

  var anterior = p.qtd;
  p.qtd = tipo === 'entrada' ? p.qtd + qtd : p.qtd - qtd;

  // --- Custo Medio Ponderado (CMP) ---
  // Recalculado somente na entrada com custo informado. Saida nao altera o CMP.
  var cmpAntes = (typeof p.cmp === 'number') ? p.cmp : null;
  var cmpNovo  = cmpAntes;
  var custoEntradaUn = custo + frete;   // frete da compra integra o custo de aquisicao

  if (tipo === 'entrada' && custoEntradaUn > 0) {
    var qtdBase = Math.max(0, anterior);
    if (cmpAntes === null || qtdBase <= 0) {
      cmpNovo = custoEntradaUn;                        // primeiro lote com custo
    } else {
      cmpNovo = ((qtdBase * cmpAntes) + (qtd * custoEntradaUn)) / (qtdBase + qtd);
    }
    p.cmp = Math.round(cmpNovo * 10000) / 10000;       // 4 casas, evita erro acumulado
    p.cmpAtualizadoEm = Date.now();
  }

  var now = new Date();
  var dataStr = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'});
  var dataISO = now.toISOString().slice(0,10); // para o gráfico

  var mov = {
    id: Date.now(),
    data: dataStr,
    dataISO: dataISO,
    produto: p.nome,
    tipo: tipo,
    qtd: qtd,
    saldoApos: p.qtd,
    usuario: state.currentUser ? state.currentUser.login : '--',
    obs: obs,
  };
  if (tipo === 'entrada' && (custo > 0 || frete > 0)) {
    mov.custoKg  = custo;
    mov.freteKg  = frete;
    mov.totalKg  = custo + frete;
    mov.qtdAntes      = anterior;
    mov.cmpAntes      = cmpAntes;
    mov.cmpResultante = p.cmp;     // snapshot para auditoria
  }

  // Producao: da entrada no estoque dos produtos acabados
  var produzidos = [];
  if (producao.length) {
    var acab = estoqueAcabados();
    producao.forEach(function(item) {
      var pa = acab[item.idx];
      if (!pa) return;
      pa.qtd = (pa.qtd || 0) + item.qtd;
      produzidos.push(item.qtd + 'x ' + pa.nome);
      state.estoque.movimentacoes.push({
        id: Date.now() + item.idx + 1,
        data: dataStr,
        dataISO: dataISO,
        produto: pa.nome,
        tipo: 'entrada',
        qtd: item.qtd,
        saldoApos: pa.qtd,
        usuario: state.currentUser ? state.currentUser.login : '--',
        obs: 'Produção a partir de ' + p.nome,
        acabado: true,
      });
    });
    mov.producao = produzidos.join(', ');
  }

  state.estoque.movimentacoes.push(mov);
  addLog((tipo === 'entrada' ? 'Entrada' : 'Saída') + ' de estoque: ' + qtd + 'x ' + p.nome +
    ' (antes: ' + anterior + ' → agora: ' + p.qtd + ')' +
    (produzidos.length ? ' | Produziu: ' + produzidos.join(', ') : ''));
  saveState();
  if (status) {
    status.textContent = produzidos.length
      ? '✓ Registrado! Produzido: ' + produzidos.join(', ')
      : '✓ Registrado!';
    setTimeout(function(){ status.textContent=''; }, 3000);
  }
  navigate('estoque');
}

function estoqueAbrirModalMov(idx, tipo) {
  _estoqueTab = 'movimentacao';
  navigate('estoque');
  setTimeout(function() {
    var idxEl  = document.getElementById('est-mov-produto');
    var tipoEl = document.getElementById('est-mov-tipo');
    if (idxEl)  idxEl.value  = idx;
    if (tipoEl) tipoEl.value = tipo;
    var qtdEl = document.getElementById('est-mov-qtd');
    if (qtdEl) { qtdEl.focus(); qtdEl.select(); }
  }, 80);
}

function estoqueAbrirModalProduto(idx) {
  var p = idx !== null ? state.estoque.produtos[idx] : null;
  var modal = document.getElementById('modal');
  var modalContent = document.getElementById('modal-content');
  if (!modal || !modalContent) return;
  modalContent.innerHTML =
    '<div style="padding:1.5rem;min-width:300px;max-width:400px">' +
      '<div style="font-size:1.1rem;font-weight:700;margin-bottom:1.25rem">' + (p ? '✏️ Editar Produto' : '+ Novo Produto') + '</div>' +
      '<div style="margin-bottom:10px"><label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px">Nome do Produto *</label>' +
        '<input id="est-p-nome" class="tn-input" placeholder="Ex: Granola Crunchy" value="' + esc(p ? p.nome : '') + '" style="width:100%;margin:0"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">' +
        '<div><label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px">Unidade</label>' +
          '<input id="est-p-unidade" class="tn-input" placeholder="Ex: kg, un, cx" value="' + esc(p ? (p.unidade||'') : '') + '" style="width:100%;margin:0"></div>' +
        '<div><label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px">Qtd. Inicial</label>' +
          '<input id="est-p-qtd" type="number" class="tn-input" min="0" value="' + (p ? p.qtd : '0') + '" style="width:100%;margin:0"></div>' +
      '</div>' +
      '<div style="margin-bottom:1.25rem"><label style="font-size:0.8rem;color:var(--text2);display:block;margin-bottom:4px">Estoque Mínimo (alerta)</label>' +
        '<input id="est-p-minimo" type="number" class="tn-input" min="0" value="' + (p ? (p.minimo||0) : '0') + '" style="width:100%;margin:0"></div>' +
      '<div style="display:flex;gap:8px">' +
        '<button class="btn" style="flex:1" onclick="closeModal()">Cancelar</button>' +
        '<button class="btn btn-green" style="flex:1" onclick="estoqueSalvarProduto(' + (idx !== null ? idx : 'null') + ')">💾 Salvar</button>' +
      '</div>' +
      '<div id="est-p-status" style="font-size:0.82rem;color:var(--red);text-align:center;margin-top:8px;min-height:1.2em"></div>' +
    '</div>';
  modal.style.display = 'flex';
  setTimeout(function(){ var el = document.getElementById('est-p-nome'); if(el) el.focus(); }, 50);
}

function estoqueSalvarProduto(idx) {
  var nome   = (document.getElementById('est-p-nome')    ||{}).value || '';
  var unidade= (document.getElementById('est-p-unidade') ||{}).value || '';
  var qtd    = parseInt((document.getElementById('est-p-qtd')    ||{}).value) || 0;
  var minimo = parseInt((document.getElementById('est-p-minimo') ||{}).value) || 0;
  var status = document.getElementById('est-p-status');

  if (!nome.trim()) { if(status) status.textContent = 'Informe o nome do produto.'; return; }

  if (idx === null || idx === 'null') {
    state.estoque.produtos.push({ nome: nome.trim(), unidade: unidade.trim(), qtd: qtd, minimo: minimo });
    addLog('Cadastrou produto no estoque: "' + nome.trim() + '"');
  } else {
    var p = state.estoque.produtos[idx];
    p.nome = nome.trim(); p.unidade = unidade.trim(); p.minimo = minimo;
    // Só atualiza qtd se mudou (não registra movimentação automática na edição)
    p.qtd = qtd;
    addLog('Editou produto no estoque: "' + nome.trim() + '"');
  }
  saveState();
  closeModal();
  navigate('estoque');
}

function estoqueExcluirProduto(idx) {
  var p = state.estoque.produtos[idx];
  if (!p) return;
  if (!confirm('Excluir "' + p.nome + '" do estoque? Esta ação não pode ser desfeita.')) return;
  addLog('Excluiu produto do estoque: "' + p.nome + '"');
  state.estoque.produtos.splice(idx, 1);
  saveState();
  navigate('estoque');
}

function estoqueLimparHistorico() {
  if (!confirm('Limpar todo o histórico de movimentações?')) return;
  state.estoque.movimentacoes = [];
  addLog('Limpou histórico de movimentações do estoque');
  saveState();
  navigate('estoque');
}
