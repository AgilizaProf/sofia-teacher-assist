// ARQUIVO GERADO por scripts/gerar-pedido-parecer.mjs a partir de
// src/lib/pareceres/paraOWhatsapp.ts. Não edite aqui.
// deno-lint-ignore-file
// @ts-nocheck
// src/lib/turmaGrade.ts
var EI_GRADE_LABELS = {
  "bercario-1": "Ber\xE7\xE1rio I",
  "bercario-2": "Ber\xE7\xE1rio II",
  "maternal-1": "Maternal I",
  "maternal-2": "Maternal II",
  "pre-1": "Pr\xE9 I",
  "pre-2": "Pr\xE9 II"
};
function isEducacaoInfantilGrade(raw) {
  if (!raw) return false;
  return Object.prototype.hasOwnProperty.call(EI_GRADE_LABELS, raw.trim());
}
function formatTurmaGrade(raw) {
  const t = (raw || "").trim();
  if (!t) return "";
  if (EI_GRADE_LABELS[t]) return `${EI_GRADE_LABELS[t]} (EI)`;
  if (/^\d+$/.test(t)) {
    const n = parseInt(t, 10);
    if (n >= 1 && n <= 9) return `${n}\xBA ano EF`;
  }
  return t;
}

// src/lib/sofia/nivelEnsino.ts
function norm(s) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
function inferirNivelEnsino(input) {
  if (!input) return null;
  const s = norm(input);
  if (!s) return null;
  if (/(^|\b)(em|ensino medio|medio|2o\s*grau|nivel medio)(\b|$)/.test(s)) return "Ensino M\xE9dio";
  if (/(infantil|bercario|berc[áa]rio|maternal|pre[- ]?escola|jardim|pre[- ]?(?:i{1,2}|1|2)\b|creche|0\s*a\s*5)/.test(s)) {
    return "Educa\xE7\xE3o Infantil";
  }
  if (/(fundamental|ef\b|1o\s*grau|nivel fundamental)/.test(s)) {
    const m2 = s.match(/(\d{1,2})\s*(?:o|a|º|ª)?\s*(?:ano|serie)/);
    if (m2) {
      const n = parseInt(m2[1], 10);
      if (n >= 1 && n <= 5) return "Ensino Fundamental - Anos Iniciais";
      if (n >= 6 && n <= 9) return "Ensino Fundamental - Anos Finais";
    }
    return "Ensino Fundamental";
  }
  const m = s.match(/(\d{1,2})\s*(?:o|a|º|ª)?\s*(?:ano|serie)/);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 5) return "Ensino Fundamental - Anos Iniciais";
    if (n >= 6 && n <= 9) return "Ensino Fundamental - Anos Finais";
    if (n >= 1 && n <= 3 && /em|medio/.test(s)) return "Ensino M\xE9dio";
  }
  return null;
}

// src/lib/curriculo/matchAno.ts
function norm2(s) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[º°ª]/g, "").replace(/[^a-z0-9ivx ]/g, " ").replace(/\s+/g, " ").trim();
}
function tokens(s) {
  const n = norm2(s);
  const out = /* @__PURE__ */ new Set();
  if (!n) return out;
  if (/\bberc?ario\b/.test(n)) out.add("e:bercario");
  if (/\bmaternal\b/.test(n)) out.add("e:maternal");
  if (/\bpre\b/.test(n)) out.add("e:pre");
  if (/\bcreche\b/.test(n)) out.add("e:bercario");
  for (const m of n.matchAll(/\b(iv|iii|ii|i)\b/g)) out.add(`r:${m[1]}`);
  for (const m of n.matchAll(/\b(\d{1,2})\b/g)) {
    const v = parseInt(m[1], 10);
    if (v >= 1 && v <= 12) out.add(`a:${v}`);
  }
  if (/\bef\b|\bfundamental\b/.test(n)) out.add("etapa:ef");
  if (/\bem\b|\bmedio\b/.test(n)) out.add("etapa:em");
  return out;
}
function matchAnoCurriculo(alvoAno, candidatoAno) {
  if (!alvoAno) return true;
  const alvo = tokens(alvoAno);
  const candidato = tokens(candidatoAno || "");
  if (alvo.size === 0) return true;
  for (const token of alvo) {
    if (!candidato.has(token)) return false;
  }
  return true;
}

// src/lib/alfabetizacao/tipos.ts
var NIVEIS_LEITURA = [
  {
    n: 1,
    nome: "Pr\xE9-leitor",
    curto: "Pr\xE9-leitor",
    desc: "Ainda n\xE3o l\xEA. Pode reconhecer algumas letras."
  },
  {
    n: 2,
    nome: "Leitor de s\xEDlabas",
    curto: "S\xEDlabas",
    desc: "L\xEA s\xEDlabas soltas, mas ainda n\xE3o junta em palavras."
  },
  {
    n: 3,
    nome: "Leitor de palavras",
    curto: "Palavras",
    desc: "L\xEA palavras, uma de cada vez."
  },
  {
    n: 4,
    nome: "Leitor de frases",
    curto: "Frases",
    desc: "L\xEA frases curtas, com pausas."
  },
  {
    n: 5,
    nome: "Leitor de texto sem flu\xEAncia",
    curto: "Texto, sem flu\xEAncia",
    desc: "L\xEA textos curtos devagar ou com erros."
  },
  {
    n: 6,
    nome: "Leitor fluente",
    curto: "Fluente",
    desc: "L\xEA textos com ritmo e poucas trocas."
  }
];
function nomeNivelLeitura(n) {
  return NIVEIS_LEITURA.find((x) => x.n === n)?.nome ?? "Sem avalia\xE7\xE3o";
}
var NIVEIS_ESCRITA = [
  { n: 1, nome: "Pr\xE9-sil\xE1bico", desc: "Usa letras ou rabiscos sem rela\xE7\xE3o com os sons." },
  { n: 2, nome: "Sil\xE1bico", desc: "Escreve uma letra para cada s\xEDlaba." },
  {
    n: 3,
    nome: "Sil\xE1bico-alfab\xE9tico",
    desc: "Mistura s\xEDlabas completas com s\xEDlabas de uma letra s\xF3."
  },
  { n: 4, nome: "Alfab\xE9tico", desc: "Escreve como fala, com erros de ortografia." },
  {
    n: 5,
    nome: "Alfab\xE9tico com ortografia em consolida\xE7\xE3o",
    desc: "Escreve com poucos erros e come\xE7a a usar as regras."
  }
];
function nomeNivelEscrita(n) {
  return NIVEIS_ESCRITA.find((x) => x.n === n)?.nome ?? "Sem avalia\xE7\xE3o";
}
var METAS_PADRAO = {
  "1": 40,
  "2": 60,
  "3": 80,
  "4": 95,
  "5": 110
};

// src/lib/alfabetizacao/erros.ts
var p = (s) => s.trim().split(/\s+/);
var CATEGORIAS = [
  {
    id: "m_pb",
    nome: "M antes de P e B",
    oQueE: "Troca M por N antes de P e B (canpo, bonba).",
    lembrete: "Antes de P e B usamos M. Antes das outras consoantes usamos N.",
    tipo: "lacuna",
    opcoes: ["m", "n"],
    itens: p(
      "ca[m]po bo[m]ba ta[m]pa te[m]po sa[m]ba po[m]ba li[m]po so[m]bra ta[m]bor e[m]pada u[m]bigo l\xE2[m]pada co[m]prar ca[m]painha de[n]te po[n]te ca[n]to mu[n]do pe[n]te ti[n]ta o[n]da ja[n]ta fu[n]do"
    )
  },
  {
    id: "r_rr",
    nome: "R e RR",
    oQueE: "Troca R por RR ou RR por R (caro por carro).",
    lembrete: "Entre duas vogais, o som forte se escreve com RR (carro). Um R s\xF3 entre vogais tem som fraco (careta).",
    tipo: "lacuna",
    opcoes: ["r", "rr"],
    itens: p(
      "ca[rr]o te[rr]a ba[rr]iga ca[r]eta ba[r]ata co[rr]ida ga[rr]afa fe[rr]o pe[r]u a[r]anha bu[rr]o ja[rr]a ca[r]inho to[rr]e a[rr]oz pi[r]ata se[rr]ote ma[r]ido go[rr]o co[r]uja"
    )
  },
  {
    id: "s_ss",
    nome: "S e SS",
    oQueE: "Troca S por SS ou SS por S (pasaro, cassa).",
    lembrete: "Entre duas vogais, o som de S se escreve com SS (p\xE1ssaro). Um S s\xF3 entre vogais tem som de Z (casa).",
    tipo: "lacuna",
    opcoes: ["s", "ss"],
    itens: p(
      "p\xE1[ss]aro ca[s]a me[s]a o[ss]o ma[ss]a ro[s]a va[s]o pa[ss]eio to[ss]e cami[s]a va[ss]oura pe[ss]oa te[s]oura a[ss]ado vi[s]ita gira[ss]ol ca[s]aco profe[ss]or m\xFA[s]ica pa[ss]o"
    )
  },
  {
    id: "c_cedilha",
    nome: "C e \xC7",
    oQueE: "Troca \xC7, C, S ou SS (cabesa, mas\xE3, sebola).",
    lembrete: "O \xC7 s\xF3 aparece antes de A, O e U e nunca come\xE7a palavra. Antes de E e I usamos C.",
    tipo: "lacuna",
    opcoes: ["c", "\xE7"],
    itens: p(
      "ma[\xE7]\xE3 [c]ebola pa[\xE7]oca [c]idade cabe[\xE7]a [c]inema la[\xE7]o [c]enoura crian[\xE7]a [c]\xE9u almo[\xE7]o do[c]e po[\xE7]o ba[c]ia a[\xE7]\xFAcar [c]irco palha[\xE7]o vo[c]\xEA on[\xE7]a ma[c]io"
    )
  },
  {
    id: "s_z",
    nome: "S com som de Z e Z",
    oQueE: "Troca S por Z ou Z por S (caza, cosinha).",
    lembrete: "O S entre duas vogais tem som de Z (casa). Algumas palavras se escrevem com Z (azul).",
    tipo: "lacuna",
    opcoes: ["s", "z"],
    itens: p(
      "ca[s]a a[z]ul me[s]a bu[z]ina ro[s]a co[z]inha va[s]o d\xFA[z]ia cami[s]a va[z]io te[s]oura bele[z]a m\xFA[s]ica ami[z]ade vi[s]ita a[z]eite ca[s]aco nature[z]a pre[s]ente vi[z]inho"
    )
  },
  {
    id: "x_ch",
    nome: "X e CH",
    oQueE: "Troca X por CH ou CH por X (xuva, peiche).",
    lembrete: "X e CH podem ter o mesmo som. Depois de ditongo (ai, ei) e de EN, quase sempre usamos X.",
    tipo: "lacuna",
    opcoes: ["x", "ch"],
    itens: p(
      "[ch]uva [x]\xEDcara [ch]ave pei[x]e bi[ch]o cai[x]a mo[ch]ila li[x]o [ch]inelo bru[x]a ca[ch]orro en[x]ada [ch]ocolate abaca[x]i fle[ch]a amei[x]a [x]arope fi[ch]a ro[x]o [ch]ap\xE9u"
    )
  },
  {
    id: "g_j",
    nome: "G e J",
    oQueE: "Troca G por J ou J por G antes de E e I (jelo, tijela).",
    lembrete: "Antes de E e I, o G e o J t\xEAm o mesmo som. \xC9 preciso lembrar como cada palavra se escreve.",
    tipo: "lacuna",
    opcoes: ["g", "j"],
    itens: p(
      "[g]elo [j]ipe [g]irafa [j]eito m\xE1[g]ico ho[j]e [g]ente su[j]eira ti[g]ela [j]iboia p\xE1[g]ina can[j]ica [g]ema berin[j]ela rel\xF3[g]io lo[j]inha via[g]em laran[j]eira [g]igante [j]ejum"
    )
  },
  {
    id: "gu_g",
    nome: "G e GU",
    oQueE: "Esquece o U de GUE e GUI (fogete, gitarra).",
    lembrete: "Antes de E e I, o som de GA, GO, GU se escreve com GU: foguete, guitarra.",
    tipo: "lacuna",
    opcoes: ["g", "gu"],
    itens: p(
      "fo[gu]ete [gu]erra [g]ato [gu]itarra [g]ola \xE1[gu]ia fo[gu]eira [g]oma san[gu]e man[gu]eira [g]ude pre[gu]i\xE7a [g]aveta [gu]ia a[g]ora formi[gu]inha ami[g]o je[gu]e la[g]oa a\xE7ou[gu]e"
    )
  },
  {
    id: "qu_c",
    nome: "C e QU",
    oQueE: "Troca QU por C ou K (ceijo, kilo).",
    lembrete: "Antes de E e I, o som de CA, CO, CU se escreve com QU: queijo, quilo.",
    tipo: "lacuna",
    opcoes: ["c", "qu"],
    itens: p(
      "[qu]eijo [c]asa [qu]ilo [c]opo m\xE1[qu]ina bo[c]a pe[qu]eno [c]ubo mos[qu]ito es[c]ola [qu]iabo ma[c]aco le[qu]e [c]ama par[qu]e pi[c]ol\xE9 es[qu]ilo sa[c]ola [qu]ente [c]oruja"
    )
  },
  {
    id: "lh",
    nome: "LH",
    oQueE: "Troca LH por L ou LI (foia, olio, abela).",
    lembrete: "O som de LH aparece em folha, milho e coelho. N\xE3o \xE9 o mesmo som do L de bola.",
    tipo: "lacuna",
    opcoes: ["l", "lh"],
    itens: p(
      "fo[lh]a mi[lh]o coe[lh]o abe[lh]a o[lh]o toa[lh]a joe[lh]o ore[lh]a agu[lh]a repo[lh]o pa[lh]a\xE7o bi[lh]ete meda[lh]a espe[lh]o baru[lh]o cava[l]o came[l]o cabe[l]o jane[l]a pane[l]a saco[l]a tijo[l]o"
    )
  },
  {
    id: "nh",
    nome: "NH",
    oQueE: "Troca NH por N ou NI (nino, galina).",
    lembrete: "O som de NH aparece em ninho, unha e galinha. N\xE3o \xE9 o mesmo som do N de banana.",
    tipo: "lacuna",
    opcoes: ["n", "nh"],
    itens: p(
      "ni[nh]o me[n]ino u[nh]a ba[n]ana so[nh]o ca[n]eca gali[nh]a pa[n]ela cami[nh]o ja[n]ela ara[nh]a pe[n]a dese[nh]o bo[n]eca fari[nh]a ca[n]udo mi[nh]oca sabo[n]ete di[nh]eiro tuca[n]o"
    )
  },
  {
    id: "l_u",
    nome: "L ou U no fim da s\xEDlaba",
    oQueE: "Troca L por U no fim da s\xEDlaba (sau, papeu, auface).",
    lembrete: "No fim da s\xEDlaba, o L e o U t\xEAm som parecido: sal, papel, mas chap\xE9u e degrau.",
    tipo: "lacuna",
    opcoes: ["l", "u"],
    itens: p(
      "sa[l] pa[u] pape[l] chap\xE9[u] ane[l] degra[u] so[l]dado sa[u]dade ba[l]de ca[l]\xE7a fi[l]me o[u]ro jorna[l] muse[u] anima[l] caca[u] a[l]mo\xE7o ro[u]pa futebo[l] berimba[u] pu[l]ga to[u]ro a[l]face co[u]ve"
    )
  },
  {
    id: "o_u",
    nome: "O no fim da palavra",
    oQueE: "Escreve U no lugar do O final (bolu, gatu).",
    lembrete: "Muitas palavras terminam com som de U, mas se escrevem com O: bolo, gato, menino.",
    tipo: "lacuna",
    opcoes: ["o", "u"],
    itens: p(
      "bol[o] tat[u] gat[o] per[u] sap[o] caj[u] pat[o] urub[u] menin[o] bamb[u] livr[o] ang[u] dad[o] cop[o] chuch[u] macac[o] caval[o] pac[u] sapat[o] tut[u]"
    )
  },
  {
    id: "e_i",
    nome: "E no fim da palavra",
    oQueE: "Escreve I no lugar do E final (leiti, denti).",
    lembrete: "Muitas palavras terminam com som de I, mas se escrevem com E: leite, dente, pente.",
    tipo: "lacuna",
    opcoes: ["e", "i"],
    itens: p(
      "leit[e] abacax[i] pent[e] jabut[i] dent[e] sac[i] pont[e] t\xE1x[i] tomat[e] sagu[i] doc[e] gib[i] noit[e] chav[e] rub[i] pel[e] javal[i] sorvet[e] caqu[i] tapet[e]"
    )
  },
  {
    id: "am_ao",
    nome: "AM e \xC3O no fim dos verbos",
    oQueE: "Troca AM por \xC3O nos verbos (eles cantar\xE3o por cantaram).",
    lembrete: "O que j\xE1 aconteceu termina com AM (ontem eles cantaram). O que vai acontecer termina com \xC3O (amanh\xE3 eles cantar\xE3o).",
    tipo: "lacuna",
    opcoes: ["aram", "ar\xE3o"],
    itens: [
      "Ontem as crian\xE7as brinc[aram] no p\xE1tio.",
      "Amanh\xE3 meus primos cheg[ar\xE3o] cedo.",
      "No ano passado eles viaj[aram] de trem.",
      "Semana que vem as aulas come\xE7[ar\xE3o].",
      "Ontem os meninos jog[aram] bola.",
      "No pr\xF3ximo m\xEAs elas dan\xE7[ar\xE3o] na festa.",
      "Hoje cedo os p\xE1ssaros cant[aram].",
      "Depois de amanh\xE3 os alunos visit[ar\xE3o] o museu.",
      "Ontem \xE0 noite todos jant[aram] juntos.",
      "No futuro os rob\xF4s ajud[ar\xE3o] as pessoas."
    ]
  },
  {
    id: "r_final",
    nome: "R no fim dos verbos",
    oQueE: "Esquece o R do fim do verbo (vou brinca, quero come).",
    lembrete: "Depois de gostar de, querer, ir e precisar, o verbo termina com R: gosto de cantar.",
    tipo: "lacuna",
    opcoes: ["a", "ar"],
    itens: [
      "Eu gosto de cant[ar].",
      "Ela cant[a] no coral.",
      "Vou brinc[ar] l\xE1 fora.",
      "O beb\xEA brinc[a] no ber\xE7o.",
      "Preciso estud[ar] hoje.",
      "Meu irm\xE3o estud[a] de manh\xE3.",
      "Quero pul[ar] corda.",
      "O sapo pul[a] bem alto.",
      "Vamos jog[ar] bola.",
      "Meu tio jog[a] xadrez."
    ]
  },
  {
    id: "h_inicial",
    nome: "H no come\xE7o da palavra",
    oQueE: "Esquece o H inicial ou p\xF5e H onde n\xE3o tem (oje, hontem).",
    lembrete: "O H do come\xE7o n\xE3o tem som. \xC9 preciso lembrar quais palavras come\xE7am com ele: hoje, hora, homem.",
    tipo: "lacuna",
    opcoes: ["h", ""],
    itens: p(
      "[h]oje []ontem [h]ora []ovo [h]omem []amigo [h]ist\xF3ria []escola [h]ospital []igreja [h]orta []onda [h]elic\xF3ptero []elefante [h]otel []\xF3culos [h]umano []urso [h]ino []ilha"
    )
  },
  {
    id: "p_b",
    nome: "P e B",
    oQueE: "Troca P por B ou B por P (pola, sabo).",
    lembrete: "Fale a palavra devagar e sinta a garganta: no B ela vibra, no P n\xE3o.",
    tipo: "lacuna",
    opcoes: ["p", "b"],
    itens: p(
      "[b]ola [p]ato ca[b]ide sa[p]o [b]oneca [p]ipoca a[b]acate ta[p]ete [b]anana [p]anela ca[b]elo co[p]o [b]eb\xEA [p]ijama"
    )
  },
  {
    id: "t_d",
    nome: "T e D",
    oQueE: "Troca T por D ou D por T (tato por dado, gado por gato).",
    lembrete: "Fale a palavra devagar e sinta a garganta: no D ela vibra, no T n\xE3o.",
    tipo: "lacuna",
    opcoes: ["t", "d"],
    itens: p(
      "[d]ado [t]atu ca[d]eado ga[t]o [d]edo [t]omate me[d]o pa[t]o [d]oce [t]ijolo sala[d]a ba[t]ata [d]omin\xF3 [t]ucano"
    )
  },
  {
    id: "f_v",
    nome: "F e V",
    oQueE: "Troca F por V ou V por F (faca por vaca, ufa por uva).",
    lembrete: "Fale a palavra devagar e sinta a garganta: no V ela vibra, no F n\xE3o.",
    tipo: "lacuna",
    opcoes: ["f", "v"],
    itens: p(
      "[f]ub\xE1 [v]ida ca[f]\xE9 ca[v]alo [f]ogo [v]ela so[f]\xE1 u[v]a [f]ita [v]iola gira[f]a lu[v]a [f]oca [v]ov\xF3"
    )
  },
  {
    id: "c_g",
    nome: "C e G",
    oQueE: "Troca C por G ou G por C (cato por gato, amico).",
    lembrete: "Fale a palavra devagar e sinta a garganta: no G ela vibra, no C n\xE3o.",
    tipo: "lacuna",
    opcoes: ["c", "g"],
    itens: p(
      "[g]ato [c]asa ami[g]o maca[c]o [g]alinha [c]avalo [g]oiaba [c]opo la[g]oa bo[c]a [g]aveta [c]amelo bi[g]ode sa[c]ola [g]aroto [c]oruja"
    )
  },
  {
    id: "encontro",
    nome: "Letra que falta (BR, PL, TR...)",
    oQueE: "Esquece o R ou o L do meio da s\xEDlaba (pato por prato, banco por branco).",
    lembrete: "Algumas s\xEDlabas t\xEAm duas consoantes juntas: PRA-to, FLOR, TREM. Fale devagar para ouvir todas.",
    tipo: "lacuna",
    opcoes: ["r", "l"],
    itens: p(
      "p[r]ato b[r]a\xE7o f[l]or p[l]anta t[r]em g[r]ilo b[l]usa c[r]avo f[r]uta d[r]ag\xE3o c[l]ube ped[r]a liv[r]o vid[r]o bicic[l]eta est[r]ela g[l]obo p[r]imo f[l]auta t[r]igo"
    )
  },
  {
    id: "ditongo",
    nome: "Vogal que some (EI, OU)",
    oQueE: "Escreve como fala e come uma vogal (pexe, otro, bejo).",
    lembrete: "Em peixe, beijo, ouro e roupa falamos r\xE1pido, mas escrevemos as duas vogais.",
    tipo: "lacuna",
    opcoes: ["e", "ei", "o", "ou"],
    itens: p(
      "p[ei]xe m[e]sa b[ei]jo p[e]na qu[ei]jo s[e]lo mant[ei]ga jan[e]la [ou]ro b[o]lo r[ou]pa c[o]po tes[ou]ra b[o]ca vass[ou]ra cen[ou]ra s[o]pa f[ei]ra"
    )
  },
  {
    id: "segmentacao",
    nome: "Separa\xE7\xE3o das palavras",
    oQueE: "Junta palavras (derepente, agente foi) ou separa no meio (a gora, em bora).",
    lembrete: "Cada palavra fica separada da outra por um espa\xE7o. Leia a frase batendo uma palma para cada palavra.",
    tipo: "frases",
    instrucao: "As palavras ficaram grudadas. Reescreva cada frase com os espa\xE7os no lugar certo.",
    itens: [
      "Ogatosubiunomuro.",
      "Ameninaviualua.",
      "Vov\xF3fezbolodefub\xE1.",
      "Eugostodesucodeuva.",
      "Opatonadanorio.",
      "Derepentecome\xE7ouachover.",
      "Agentefoiaoparque.",
      "Meuamigomoraperto."
    ]
  },
  {
    id: "pontuacao",
    nome: "Pontua\xE7\xE3o",
    oQueE: "N\xE3o usa ponto final, v\xEDrgula ou ponto de interroga\xE7\xE3o.",
    lembrete: "O ponto final termina a frase. A interroga\xE7\xE3o mostra uma pergunta. A v\xEDrgula separa os itens de uma lista.",
    tipo: "frases",
    instrucao: "Reescreva as frases colocando a pontua\xE7\xE3o que falta.",
    itens: [
      "Voc\xEA viu meu caderno",
      "Comprei p\xE3o leite e queijo",
      "Que dia lindo",
      "O cachorro latiu a noite toda",
      "Onde voc\xEA mora",
      "Ana Bia e Caio foram ao parque",
      "Hoje choveu muito",
      "Quantos anos voc\xEA tem"
    ]
  },
  {
    id: "maiuscula",
    nome: "Letra mai\xFAscula",
    oQueE: "N\xE3o usa mai\xFAscula no come\xE7o da frase ou em nomes pr\xF3prios.",
    lembrete: "Usamos letra mai\xFAscula no come\xE7o da frase e nos nomes de pessoas, bichos e lugares.",
    tipo: "frases",
    instrucao: "Reescreva as frases usando letra mai\xFAscula onde for preciso.",
    itens: [
      "a menina ana mora em recife.",
      "meu cachorro se chama bolota.",
      "o rio amazonas \xE9 muito grande.",
      "pedro e lia estudam juntos.",
      "nas f\xE9rias vou para salvador.",
      "a professora marta leu um livro.",
      "minha tia rosa mora em bel\xE9m.",
      "o gato mimo dorme no sof\xE1."
    ]
  },
  {
    id: "acentuacao",
    nome: "Acentos",
    oQueE: "Esquece o acento ou o til (vovo, cafe, mao).",
    lembrete: "O acento mostra a s\xEDlaba mais forte e muda a palavra: vov\xF3 e vov\xF4, p\xE9, caf\xE9. O til deixa o som pelo nariz: m\xE3o, ma\xE7\xE3.",
    tipo: "frases",
    instrucao: "Reescreva as palavras colocando o acento ou o til que falta.",
    itens: [
      "vovo   cafe   sofa",
      "arvore   lapis   agua",
      "onibus   medico   voce",
      "mao   pao   maca",
      "picole   jacare   domino",
      "musica   numero   sabado"
    ]
  },
  {
    id: "outro",
    nome: "Outras palavras",
    oQueE: "Erros que n\xE3o entram nas outras categorias.",
    lembrete: "Olhe com aten\xE7\xE3o como cada palavra se escreve.",
    tipo: "livre"
  }
];
function categoria(id) {
  return CATEGORIAS.find((c) => c.id === id) ?? CATEGORIAS[CATEGORIAS.length - 1];
}
function errosPorCategoria(erros) {
  const mapa = /* @__PURE__ */ new Map();
  for (const e of erros) {
    const c = categoria(e.cat).id;
    if (!mapa.has(c)) mapa.set(c, []);
    mapa.get(c).push(e);
  }
  return [...mapa.entries()].map(([id, lista3]) => ({ cat: categoria(id), erros: lista3 })).sort((a, b) => b.erros.length - a.erros.length);
}

// src/lib/alfabetizacao/resumo.ts
function sanear(d) {
  return {
    leituras: Array.isArray(d?.leituras) ? d.leituras : [],
    escritas: Array.isArray(d?.escritas) ? d.escritas : [],
    metas: { ...METAS_PADRAO, ...d?.metas && typeof d.metas === "object" ? d.metas : {} },
    folhas: Array.isArray(d?.folhas) ? d.folhas : []
  };
}
var porData = (a, b) => a.data < b.data ? -1 : 1;
function dataCurta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}
function resumoDoAluno(d, alunoId, nome) {
  const igual = (x) => x.alunoId === alunoId || !!nome && x.alunoNome.trim().toLowerCase() === nome.trim().toLowerCase();
  const ls = d.leituras.filter(igual).sort(porData);
  const es = d.escritas.filter(igual).sort(porData);
  const partes = [];
  if (ls.length) {
    const u = ls[ls.length - 1];
    let t = `Leitura (${dataCurta(u.data)}): ${nomeNivelLeitura(u.nivel)}`;
    if (u.tipo === "texto" || u.tipo === "frases")
      t += `, ${u.pcpm} palavras certas por minuto, ${Math.round(u.precisao * 100)}% de acerto`;
    if (ls.length > 1) {
      const p2 = ls[0];
      t += p2.nivel === u.nivel ? `. Na primeira avalia\xE7\xE3o (${dataCurta(p2.data)}) estava no mesmo n\xEDvel` : `. Na primeira avalia\xE7\xE3o (${dataCurta(p2.data)}) era ${nomeNivelLeitura(p2.nivel)}`;
    }
    if (u.obs) t += `. Observa\xE7\xE3o: ${u.obs}`;
    partes.push(t + ".");
  }
  if (es.length) {
    const u = es[es.length - 1];
    let t = `Escrita (${dataCurta(u.data)}): n\xEDvel ${nomeNivelEscrita(u.nivel)}`;
    const cats = errosPorCategoria(u.erros).filter((g) => g.cat.id !== "outro").slice(0, 3).map((g) => g.cat.nome);
    if (cats.length) t += `; ainda precisa de apoio em: ${cats.join(", ")}`;
    if (es.length > 1 && es[0].nivel !== u.nivel)
      t += `. Na primeira produ\xE7\xE3o (${dataCurta(es[0].data)}) era ${nomeNivelEscrita(es[0].nivel)}`;
    if (u.pontosFortes) t += `. Pontos fortes: ${u.pontosFortes}`;
    partes.push(t.replace(/\.+$/, "") + ".");
  }
  return partes.join(" ");
}

// src/lib/pei/resumoPeiPdi.ts
function lista(v, campo) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => x && typeof x === "object" ? x[campo] : x).filter((x) => typeof x === "string" && x.trim() !== "").map((x) => x.trim());
}
function resumoPeiPdi(p2) {
  const est = p2.estrategias ?? {};
  const estrategias = ["comunicacao", "organizacao", "materiais", "interacao"].flatMap(
    (k) => Array.isArray(est[k]) ? est[k].filter((x) => typeof x === "string") : []
  );
  const aval = p2.avaliacao ?? {};
  return [
    p2.bimestre ? `PEI/PDI (${p2.bimestre})` : "PEI/PDI",
    lista(p2.objetivos_longo, "objetivo").length ? `Objetivos de longo prazo: ${lista(p2.objetivos_longo, "objetivo").join("; ")}` : "",
    lista(p2.objetivos_curto, "objetivo").length ? `Objetivos de curto prazo: ${lista(p2.objetivos_curto, "objetivo").join("; ")}` : "",
    estrategias.length ? `Estrat\xE9gias: ${estrategias.slice(0, 12).join("; ")}` : "",
    typeof aval.como_avaliar === "string" && aval.como_avaliar.trim() ? `Como avaliar: ${aval.como_avaliar.trim()}` : ""
  ].filter(Boolean).join("\n").slice(0, 2500);
}
function peiPdiPorAluno(linhas) {
  const porId = /* @__PURE__ */ new Map();
  const porNome = /* @__PURE__ */ new Map();
  for (const l of linhas) {
    if (l.aluno_client_id && !porId.has(l.aluno_client_id)) porId.set(l.aluno_client_id, l);
    const n = (l.aluno_nome || "").trim().toLowerCase();
    if (n && !porNome.has(n)) porNome.set(n, l);
  }
  return (id, nome) => porId.get(id) ?? porNome.get((nome || "").trim().toLowerCase());
}

// src/lib/pareceres/evidencias.ts
var chave = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[º°ª]/g, "").replace(/\s+/g, " ").trim();
var chaveTurma = (t) => chave(t).replace(/\b(anos?|series?|turma|ensino|fundamental|ef|do|da|de)\b/g, " ").replace(/(\d)\s*o\b/g, "$1").replace(/[^a-z0-9]/g, "");
function lerResultados(dados) {
  const lista3 = dados?.resultados;
  if (!Array.isArray(lista3)) return [];
  return lista3.filter((r) => !!r && typeof r === "object").map((r) => ({
    aluno: String(r.aluno ?? ""),
    turma: typeof r.turma === "string" ? r.turma : void 0,
    titulo: typeof r.titulo === "string" ? r.titulo : void 0,
    acertos: Number(r.acertos) || 0,
    total: Number(r.total) || 0,
    data: typeof r.data === "string" ? r.data : void 0,
    hab: r.hab && typeof r.hab === "object" ? r.hab : void 0
  })).filter((r) => r.aluno && r.total > 0 && !/^sem nome/i.test(r.aluno));
}
function provasDoAluno(todas, nome, turma) {
  const n = chave(nome);
  const t = chaveTurma(turma);
  return todas.filter((r) => chave(r.aluno) === n && (!t || !r.turma || chaveTurma(r.turma) === t));
}
var AREA_DO_CODIGO = {
  LP: "lp",
  MA: "ma",
  CI: "ci",
  HI: "hu",
  GE: "hu",
  AR: "ar",
  EF: "ef",
  LI: "li"
};
function areaDoCodigo(codigo) {
  const m = /^EF\d{2}([A-Z]{2})\d{2}$/.exec(codigo);
  return m ? AREA_DO_CODIGO[m[1]] ?? null : null;
}
function somarProvas(provas) {
  const porArea = {};
  const porHab = {};
  for (const p2 of provas)
    for (const [cod, par] of Object.entries(p2.hab ?? {})) {
      const [a, n] = Array.isArray(par) ? par : [0, 0];
      if (!n) continue;
      const h = porHab[cod] ??= { a: 0, n: 0 };
      h.a += a;
      h.n += n;
      const area = areaDoCodigo(cod);
      if (area) {
        const o = porArea[area] ??= { a: 0, n: 0 };
        o.a += a;
        o.n += n;
      }
    }
  return { porArea, porHab };
}
function textoProvas(provas) {
  if (!provas.length) return "";
  const { porHab } = somarProvas(provas);
  const linhas = provas.slice(0, 6).map(
    (p2) => `  - ${p2.titulo || "Prova"}${p2.data ? ` (${p2.data.split(/[ ,]/)[0]})` : ""}: ${p2.acertos} de ${p2.total} acertos`
  );
  const habs = Object.entries(porHab).filter(([, o]) => o.n >= 2).sort((x, y) => x[1].a / x[1].n - y[1].a / y[1].n).slice(0, 10).map(([c, o]) => `${c} ${o.a}/${o.n}`);
  return [
    "Provas corrigidas (Quest\xF5es)",
    ...linhas,
    habs.length ? `  Acertos por habilidade (das mais dif\xEDceis para as mais f\xE1ceis): ${habs.join("; ")}` : ""
  ].filter(Boolean).join("\n");
}
function textoDiario(entradas, turma, nome, ids = []) {
  if (!Array.isArray(entradas) || !entradas.length) return "";
  const t = chaveTurma(turma);
  const primeiro = chave(nome).split(" ")[0];
  const doAluno = (e) => (e.alunoIds ?? []).some((id) => ids.includes(id)) || primeiro.length > 2 && new RegExp(`\\b${primeiro}\\b`).test(chave(`${e.title ?? ""} ${e.text ?? ""}`));
  const escolhidas = entradas.filter((e) => doAluno(e) || t && e.turma && chaveTurma(e.turma) === t).filter((e) => (e.text ?? e.title ?? "").trim()).slice(0, 8);
  if (!escolhidas.length) return "";
  return [
    "Di\xE1rio de bordo da turma (aulas recentes)",
    ...escolhidas.map(
      (e) => `  - ${[
        e.date,
        e.title,
        (e.text ?? "").slice(0, 240),
        e.tags?.length ? `(${e.tags.join(", ")})` : ""
      ].filter(Boolean).join(" \xB7 ")}${doAluno(e) ? " [cita o aluno]" : ""}`
    )
  ].join("\n");
}

// src/lib/whatsapp/anotacoesPuras.ts
var semAcento = (t) => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
function ehPedido(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const p2 = payload.pedido;
  return typeof p2 === "string" && p2.trim() !== "";
}
function anotacoesDoAluno(lista3, alunoId, nome) {
  const id = alunoId.replace(/^db:/, "");
  const n = semAcento(nome || "");
  return lista3.filter(
    (o) => o.alunoId === id || !o.alunoId && !!n && semAcento(o.alunoNome || "") === n
  );
}
function categoriaDaAnotacao(texto) {
  const t = semAcento(texto);
  if (/\b(mae|pai|avo|familia|responsavel|responsaveis|reuniao com)\b/.test(t)) return "fam";
  if (/\b(barulho|sensorial|abafador|textura|luz forte|tapou os ouvidos|se desregulou)\b/.test(t))
    return "sen";
  if (/\b(chorou|chorando|bateu|mordeu|gritou|brigou|agrediu|agitad[oa]|crise|birra|se recusou|comportamento)\b/.test(
    t
  ))
    return "com";
  return "ped";
}
function quando(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toLocaleDateString("pt-BR")} \xB7 ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}
function comoRegistros(lista3) {
  return lista3.filter((o) => o.texto.trim()).map((o) => ({
    id: `wa:${o.id}`,
    when: quando(o.data),
    who: "Pelo WhatsApp",
    cat: categoriaDaAnotacao(o.texto),
    body: o.texto.trim()
  }));
}
function dataDoRegistro(when) {
  const m = /(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/.exec(when || "");
  if (!m) return 0;
  return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0)).getTime();
}
function juntarRegistros(doApp, doCelular) {
  if (!doCelular.length) return doApp;
  return [...doCelular, ...doApp].map((r, i) => ({ r, i, t: dataDoRegistro(r.when) })).sort((a, b) => b.t - a.t || a.i - b.i).map((x) => x.r);
}
function registrosComCelular(doApp, anotacoes, alunoId, nome) {
  return juntarRegistros(
    doApp || [],
    comoRegistros(anotacoesDoAluno(anotacoes, alunoId, nome))
  );
}
var TAG_WHATSAPP = "pelo WhatsApp";
function comoDiario(lista3, turma = "") {
  return lista3.filter((o) => o.texto.trim()).map((o) => {
    const texto = o.texto.trim();
    return {
      id: `wa:${o.id}`,
      emoji: "\u{1F4AC}",
      title: texto.split(/\s+/).slice(0, 6).join(" "),
      text: texto,
      tags: [TAG_WHATSAPP],
      date: quando(o.data),
      criadoEm: o.data,
      turma: o.turma || turma,
      alunoIds: []
    };
  });
}
function juntarDiario(doApp, doCelular) {
  if (!doCelular.length) return doApp;
  const momento = (e) => {
    if (e.criadoEm) return new Date(e.criadoEm).getTime() || 0;
    const m = /^e-(\d{12,14})$/.exec(e.id || "");
    return m ? Number(m[1]) : 0;
  };
  return [...doCelular, ...doApp].map((e, i) => ({ e, i, t: momento(e) })).sort((a, b) => b.t - a.t || a.i - b.i).map((x) => x.e);
}
function ehDaTurma(l) {
  return !l.aluno_id && !l.aluno_nome && !ehPedido(l.payload) && l.destino_final !== "agenda";
}
function turmaDoPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "";
  const t = payload.turma;
  return typeof t === "string" ? t.trim() : "";
}
var comoAnotacao = (l) => ({
  id: l.id,
  data: l.recebido_em,
  texto: l.texto || "",
  alunoId: l.aluno_id,
  alunoNome: l.aluno_nome,
  ...turmaDoPayload(l.payload) ? { turma: turmaDoPayload(l.payload) } : {}
});

// src/lib/pareceres/bnccRubrica.ts
var BNCC_STATUS = [
  { k: "no", label: "N\xE3o observada", short: "NO", color: "#6B7280", bg: "#F3F4F6" },
  { k: "na", label: "N\xE3o alcan\xE7ada", short: "NA", color: "#DC2626", bg: "#FDECEC" },
  { k: "ed", label: "Em desenvolvimento", short: "ED", color: "#E9A23B", bg: "#FCF1DC" },
  { k: "co", label: "Consolidada", short: "CO", color: "#16A36B", bg: "#E7F6EE" }
];
var BNCC_STATUS_EI = [
  { k: "no", label: "N\xE3o observada", short: "NO", color: "#6B7280", bg: "#F3F4F6" },
  { k: "na", label: "Em constru\xE7\xE3o", short: "EC", color: "#6E5BE6", bg: "#EDEAFE" },
  { k: "ed", label: "Desenvolvendo", short: "DE", color: "#E9A23B", bg: "#FCF1DC" },
  { k: "co", label: "Consolidado", short: "CO", color: "#16A36B", bg: "#E7F6EE" }
];
var EI_CAMPOS_EXPERIENCIA = [
  {
    area: "O eu, o outro e o n\xF3s",
    comps: [
      "Conviver com colegas e adultos respeitando diferen\xE7as",
      "Brincar em grupo e participar de combinados coletivos",
      "Expressar sentimentos, necessidades e opini\xF5es",
      "Demonstrar autonomia nas rotinas do dia a dia"
    ]
  },
  {
    area: "Corpo, gestos e movimentos",
    comps: [
      "Explorar movimentos corporais em brincadeiras e jogos",
      "Desenvolver coordena\xE7\xE3o motora ampla e fina",
      "Cuidar do pr\xF3prio corpo e da higiene com apoio",
      "Vivenciar diferentes ritmos, sons e express\xF5es corporais"
    ]
  },
  {
    area: "Tra\xE7os, sons, cores e formas",
    comps: [
      "Explorar materiais art\xEDsticos e produ\xE7\xF5es gr\xE1ficas",
      "Apreciar e produzir m\xFAsica, dan\xE7a e teatro",
      "Manifestar curiosidade por cores, formas e texturas"
    ]
  },
  {
    area: "Escuta, fala, pensamento e imagina\xE7\xE3o",
    comps: [
      "Participar de rodas de conversa e narrativas",
      "Demonstrar interesse por livros, hist\xF3rias e leitura compartilhada",
      "Expressar ideias por meio da oralidade e do faz de conta",
      "Reconhecer letras do pr\xF3prio nome e da turma"
    ]
  },
  {
    area: "Espa\xE7os, tempos, quantidades, rela\xE7\xF5es e transforma\xE7\xF5es",
    comps: [
      "Explorar elementos da natureza e fen\xF4menos do cotidiano",
      "Estabelecer rela\xE7\xF5es de quantidade, ordem e medida",
      "Reconhecer rotinas, sequ\xEAncias e marca\xE7\xF5es de tempo",
      "Investigar causas e transforma\xE7\xF5es com curiosidade"
    ]
  }
];
var EI_DIREITOS_APRENDIZAGEM = "Conviver \xB7 Brincar \xB7 Participar \xB7 Explorar \xB7 Expressar \xB7 Conhecer-se";
var BNCC_SOCIO = [
  "Autonomia e responsabilidade nas tarefas",
  "Coopera\xE7\xE3o e respeito nas rela\xE7\xF5es",
  "Autorregula\xE7\xE3o e persist\xEAncia diante de desafios",
  "Cumprimento de combinados e regras de conviv\xEAncia",
  "Participa\xE7\xE3o em atividades coletivas e trabalhos em grupo",
  "Resolu\xE7\xE3o de conflitos pelo di\xE1logo"
];
var BNCC_INCLUSAO = [
  "Resposta \xE0s adapta\xE7\xF5es curriculares e recursos de acessibilidade",
  "Comunica\xE7\xE3o e express\xE3o de necessidades",
  "Autonomia nas atividades da rotina escolar",
  "Intera\xE7\xE3o social e v\xEDnculo com colegas",
  "Regula\xE7\xE3o emocional e toler\xE2ncia \xE0 frustra\xE7\xE3o",
  "Progresso em rela\xE7\xE3o \xE0s metas do PEI"
];
var BNCC_BY_YEAR = {
  "1": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Reconhecer letras, s\xEDlabas e sons",
        "Ler palavras e frases curtas",
        "Escrever o pr\xF3prio nome e palavras simples",
        "Participar de rodas de conversa"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Contar, ler e escrever n\xFAmeros at\xE9 100",
        "Adi\xE7\xE3o e subtra\xE7\xE3o com material concreto",
        "Identificar formas geom\xE9tricas b\xE1sicas",
        "Comparar grandezas (maior/menor)"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: [
        "Observar plantas, animais e fen\xF4menos do dia a dia",
        "Reconhecer partes do corpo e cuidados de higiene"
      ]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Reconhecer-se na fam\xEDlia e na escola", "Identificar lugares de viv\xEAncia"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "2": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Ler frases e pequenos textos com flu\xEAncia inicial",
        "Escrever frases com coer\xEAncia ortogr\xE1fica b\xE1sica",
        "Compreender textos lidos pela professora",
        "Relatar experi\xEAncias oralmente"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "N\xFAmeros at\xE9 1000 e valor posicional",
        "Adi\xE7\xE3o e subtra\xE7\xE3o com reagrupamento",
        "Medidas de tempo, comprimento e massa",
        "S\xF3lidos e figuras planas"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["Ciclo de vida de plantas e animais", "Materiais e suas propriedades"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Comunidade, bairro e regras de conviv\xEAncia", "Linha do tempo pessoal e familiar"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "3": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Leitura fluente de textos curtos",
        "Produ\xE7\xE3o de textos narrativos simples",
        "Ortografia regular e pontua\xE7\xE3o b\xE1sica",
        "Oralidade em apresenta\xE7\xF5es curtas"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Multiplica\xE7\xE3o e divis\xE3o (ideias iniciais)",
        "Resolu\xE7\xE3o de problemas em uma opera\xE7\xE3o",
        "Fra\xE7\xF5es como parte do todo (intui\xE7\xE3o)",
        "Leitura de tabelas e gr\xE1ficos simples"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["Sistema solar e ambiente terrestre", "Sa\xFAde, alimenta\xE7\xE3o e higiene"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Munic\xEDpio, paisagem e mobilidade", "Marcadores de tempo (calend\xE1rio, gera\xE7\xF5es)"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "4": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Compreens\xE3o de textos informativos",
        "Produ\xE7\xE3o de relatos e cartas",
        "Ortografia: regras contextuais",
        "Argumenta\xE7\xE3o oral em debates"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Opera\xE7\xF5es com n\xFAmeros naturais (at\xE9 milhar)",
        "Fra\xE7\xF5es e decimais (introdu\xE7\xE3o)",
        "Per\xEDmetro, \xE1rea e medidas",
        "Probabilidade e leitura de gr\xE1ficos"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["Cadeia alimentar e ecossistemas", "Ciclo da \xE1gua e estados f\xEDsicos"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Estado, regi\xF5es do Brasil e diversidade", "Patrim\xF4nio cultural"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "5": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Leitura cr\xEDtica e infer\xEAncia",
        "Produ\xE7\xE3o de textos com coes\xE3o e revis\xE3o",
        "An\xE1lise lingu\xEDstica (classes de palavras)",
        "Oralidade argumentativa"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Opera\xE7\xF5es com naturais e decimais",
        "Fra\xE7\xF5es: equival\xEAncia e opera\xE7\xF5es",
        "Geometria: \xE2ngulos e simetria",
        "Estat\xEDstica: m\xE9dia, tabelas e gr\xE1ficos"
      ]
    },
    { area: "Ci\xEAncias", comps: ["Corpo humano e sa\xFAde", "Materiais, energia e sustentabilidade"] },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Brasil: povos origin\xE1rios e coloniza\xE7\xE3o", "Cartografia e representa\xE7\xE3o do espa\xE7o"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "6": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "G\xEAneros textuais variados (not\xEDcia, artigo)",
        "Produ\xE7\xE3o de textos com revis\xE3o autoral",
        "An\xE1lise lingu\xEDstica: morfologia b\xE1sica",
        "Pr\xE1ticas de oralidade formal"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "N\xFAmeros racionais e opera\xE7\xF5es",
        "Raz\xE3o, propor\xE7\xE3o e porcentagem (intro)",
        "Geometria: figuras e constru\xE7\xF5es",
        "Estat\xEDstica e probabilidade"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["C\xE9lula, vida e organiza\xE7\xE3o dos seres vivos", "Terra, universo e fen\xF4menos naturais"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Civiliza\xE7\xF5es antigas e forma\xE7\xE3o cultural", "Espa\xE7o geogr\xE1fico e paisagens"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "7": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Argumenta\xE7\xE3o em textos opinativos",
        "An\xE1lise cr\xEDtica de m\xEDdias",
        "Sintaxe: per\xEDodos simples",
        "Oralidade em debates regrados"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Inteiros e racionais: opera\xE7\xF5es",
        "Equa\xE7\xF5es de 1\xBA grau",
        "Geometria: \xE2ngulos, pol\xEDgonos e simetrias",
        "Estat\xEDstica: amostra e gr\xE1ficos"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["Ecossistemas e impactos ambientais", "M\xE1quinas simples, energia e movimento"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Idade M\xE9dia e Moderna; Brasil colonial", "Regionaliza\xE7\xE3o e din\xE2micas populacionais"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "8": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Textos argumentativos e dissertativos",
        "An\xE1lise de discursos e ideologia",
        "Sintaxe: per\xEDodo composto (intro)",
        "Oralidade: apresenta\xE7\xF5es estruturadas"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Pot\xEAncias, ra\xEDzes e nota\xE7\xE3o cient\xEDfica",
        "Equa\xE7\xF5es e sistemas de 1\xBA grau",
        "Geometria: tri\xE2ngulos e quadril\xE1teros",
        "Probabilidade e estat\xEDstica aplicadas"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["Corpo humano: sistemas integrados", "Eletricidade, magnetismo e ondas (intro)"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: ["Revolu\xE7\xF5es modernas e Brasil Imp\xE9rio", "Globaliza\xE7\xE3o e geopol\xEDtica"]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ],
  "9": [
    {
      area: "L\xEDngua Portuguesa",
      comps: [
        "Produ\xE7\xE3o de artigos de opini\xE3o e ensaios",
        "Leitura cr\xEDtica de literatura e m\xEDdia",
        "An\xE1lise sint\xE1tica e sem\xE2ntica",
        "Oralidade em situa\xE7\xF5es p\xFAblicas"
      ]
    },
    {
      area: "Matem\xE1tica",
      comps: [
        "Fun\xE7\xF5es (intro) e equa\xE7\xF5es de 2\xBA grau",
        "Teorema de Pit\xE1goras e semelhan\xE7a",
        "Trigonometria no tri\xE2ngulo ret\xE2ngulo",
        "Estat\xEDstica: medidas e infer\xEAncias"
      ]
    },
    {
      area: "Ci\xEAncias",
      comps: ["Gen\xE9tica, hereditariedade e evolu\xE7\xE3o", "Qu\xEDmica: subst\xE2ncias, rea\xE7\xF5es e ambiente"]
    },
    {
      area: "Humanas (Hist\xF3ria/Geografia)",
      comps: [
        "S\xE9culo XX: guerras, ditaduras, redemocratiza\xE7\xE3o",
        "Brasil contempor\xE2neo e territ\xF3rios"
      ]
    },
    { area: "Comportamento e socializa\xE7\xE3o", comps: BNCC_SOCIO }
  ]
};
var YEAR_OPTIONS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
function bnccAreasFor(year) {
  return BNCC_BY_YEAR[year] || [];
}
function isEiTurma(grade) {
  const g = (grade || "").trim();
  if (!g) return false;
  if (isEducacaoInfantilGrade(g)) return true;
  return inferirNivelEnsino(g) === "Educa\xE7\xE3o Infantil";
}
function normalizeTurmaName(value) {
  return (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

// src/lib/pareceres/pedidoDoParecer.ts
var doInc = (mapa, id) => mapa[id.startsWith("db:") ? id.slice(3) : id] ?? mapa[id];
var alunoPorId = (d, id) => d.alunos.find((s) => s.id === id);
function turmaPorNome(d, turma) {
  const nome = normalizeTurmaName(turma);
  if (!nome) return null;
  return d.turmas.find((t) => normalizeTurmaName(t.name) === nome) ?? null;
}
function contextoPedagogico(d, id, turma) {
  const aluno = alunoPorId(d, id);
  const cls = turmaPorNome(d, turma);
  const candidatos = [
    d.yearOverride[id],
    aluno?.anoReferenciaPedagogico,
    aluno?.anoEscolar,
    cls?.grade,
    turma
  ].map((v) => (v || "").trim()).filter(Boolean);
  const ehEi = d.isEi || isEiTurma(aluno?.anoReferenciaPedagogico) || isEiTurma(aluno?.anoEscolar) || isEiTurma(cls?.grade) || inferirNivelEnsino(turma || "") === "Educa\xE7\xE3o Infantil";
  const nivelTexto = candidatos.find(
    (v) => ehEi ? isEiTurma(v) : inferirNivelEnsino(v) !== null || /^\d{1,2}$/.test(v)
  ) ?? candidatos[0] ?? "";
  const anoEscolar = (aluno?.anoEscolar || cls?.grade || aluno?.anoReferenciaPedagogico || "").trim();
  const anoReferenciaPedagogico = (d.yearOverride[id] || aluno?.anoReferenciaPedagogico || (ehEi ? aluno?.anoEscolar : "") || cls?.grade || aluno?.anoEscolar || "").trim();
  return { aluno, cls, ehEi, nivelTexto, anoEscolar, anoReferenciaPedagogico };
}
function anoDoAluno(d, id, turma) {
  const { ehEi, anoReferenciaPedagogico, anoEscolar, nivelTexto } = contextoPedagogico(
    d,
    id,
    turma
  );
  if (ehEi) return "";
  const g = (anoReferenciaPedagogico || anoEscolar || nivelTexto).replace(/\D/g, "");
  return g && YEAR_OPTIONS.includes(g) ? g : "";
}
function curriculoDaTurma(d, turma) {
  const turmaAtual = turmaPorNome(d, turma);
  if (!turmaAtual?.curriculo_id) return null;
  return d.curriculosAtivos.find((c) => c.id === turmaAtual.curriculo_id) ?? null;
}
function ehEiAluno(d, turma, alunoId) {
  if (d.isEi) return true;
  if (alunoId) return contextoPedagogico(d, alunoId, turma).ehEi;
  const cls = turmaPorNome(d, turma);
  return isEiTurma(cls?.grade) || inferirNivelEnsino(turma) === "Educa\xE7\xE3o Infantil";
}
var statusDoNivel = (d, turma, alunoId) => ehEiAluno(d, turma, alunoId) ? BNCC_STATUS_EI : BNCC_STATUS;
var rotuloDoStatus = (d, turma, k, alunoId) => statusDoNivel(d, turma, alunoId).find((x) => x.k === k)?.label || "N\xE3o observada";
function areasDoAluno(d, id, turma, pcd) {
  if (ehEiAluno(d, turma, id)) {
    const base2 = EI_CAMPOS_EXPERIENCIA;
    if (pcd) return [...base2, { area: "Inclus\xE3o (PEI)", comps: BNCC_INCLUSAO }];
    return base2;
  }
  const curriculo = curriculoDaTurma(d, turma);
  if (curriculo && Array.isArray(curriculo.habilidades) && curriculo.habilidades.length > 0) {
    const turmaAtual = turmaPorNome(d, turma);
    const alvoAno = d.yearOverride[id] || formatTurmaGrade(turmaAtual?.grade) || turmaAtual?.grade || turma;
    const habFiltradas = curriculo.habilidades.filter((h) => matchAnoCurriculo(alvoAno, h.ano));
    const habs = habFiltradas.length > 0 ? habFiltradas : curriculo.habilidades;
    const porDisc = {};
    habs.forEach((h) => {
      const disc = h.disciplina || "Geral";
      if (!porDisc[disc]) porDisc[disc] = [];
      const label = h.codigo ? `[${h.codigo}] ${h.descricao}` : h.descricao;
      if (porDisc[disc].length < 12) porDisc[disc].push(label);
    });
    const base2 = Object.entries(porDisc).map(([area, comps]) => ({ area, comps }));
    if (pcd) return [...base2, { area: "Inclus\xE3o (PEI)", comps: BNCC_INCLUSAO }];
    return base2;
  }
  const base = bnccAreasFor(anoDoAluno(d, id, turma));
  if (pcd) return [...base, { area: "Inclus\xE3o (PEI)", comps: BNCC_INCLUSAO }];
  return base;
}
var qtdPeriodos = (t) => t === "Bimestral" ? 4 : t === "Trimestral" ? 3 : t === "Semestral" ? 2 : 1;
var nomePeriodo = (t) => t === "Bimestral" ? "bimestre" : t === "Trimestral" ? "trimestre" : t === "Semestral" ? "semestre" : "ano letivo";
function tipoPeriodoDaTurma(d, turma) {
  if (turma && d.tipoPeriodoByTurma[turma]) return d.tipoPeriodoByTurma[turma];
  return d.tipoPeriodo;
}
function periodoDoAluno(d, alunoId, turma) {
  const hoje = d.hoje ?? /* @__PURE__ */ new Date();
  const ov = d.periodoByAluno[alunoId];
  const tipo = ov?.tipo ?? tipoPeriodoDaTurma(d, turma);
  const qtd = qtdPeriodos(tipo);
  const numAuto = (() => {
    const m = hoje.getMonth() + 1;
    return Math.min(qtd, Math.ceil(m * qtd / 12));
  })();
  const num = Math.min(qtd, Math.max(1, ov?.num ?? numAuto));
  const ano = ov?.ano ?? hoje.getFullYear();
  const nome = nomePeriodo(tipo);
  const tituloLower = tipo === "Anual" ? "ano letivo" : `${num}\xBA ${nome}`;
  const label = `${tituloLower} \xB7 ${ano}`;
  return { tipo, qtd, num, ano, nome, tituloLower, label };
}
function descricaoDoc(tipo, nomeAluno) {
  return nomeAluno && nomeAluno.trim() ? `${tipo} \u2014 ${nomeAluno.trim()}` : tipo;
}
var prettyGrade = (raw) => {
  const t = (raw || "").trim();
  if (!t) return "";
  const fmt = formatTurmaGrade(t);
  return fmt || t;
};
function registrosDoParecer(d, a) {
  const ehPcd = !!(a.pcd && a.pcd.trim());
  return registrosComCelular(
    ehPcd ? doInc(d.regByStudent, a.id) : [],
    d.anotacoesCelular,
    a.id,
    a.nome
  ).slice(0, 50).map((r) => ({ when: r.when, cat: r.cat, body: r.body }));
}
function informacoesDoAluno(d, a) {
  const registros = registrosDoParecer(d, a).filter((r) => (r.body || "").trim()).length;
  const ids = [a.id, a.id.replace(/^db:/, "")];
  const doDiario = d.diarioEntradas.filter(
    (e) => (e.alunoIds ?? []).some((id) => ids.includes(id)) || // Diário sem marcação de aluno: conta quando cita o nome completo.
    !!a.nome.trim() && `${e.title || ""} ${e.text || ""}`.toLowerCase().includes(a.nome.trim().toLowerCase())
  ).length;
  const obs = d.bnccObsByAluno[a.id]?.trim() ? 1 : 0;
  return registros + doDiario + obs;
}
function montarPedidoDoParecer(d, a, formatoEfetivo) {
  const areas = areasDoAluno(d, a.id, a.turma, a.pcd);
  const rub = d.bnccByAluno[a.id] || {};
  const ei = ehEiAluno(d, a.turma, a.id);
  const linhas = areas.map((area, ai) => {
    const itens = area.comps.map((c, ci) => {
      const lbl = rotuloDoStatus(d, a.turma, rub[`${ai}.${ci}`], a.id);
      return `  - ${c}: ${lbl}`;
    }).join("\n");
    return `${area.area}
${itens}`;
  }).join("\n\n");
  const leituraEscrita = resumoDoAluno(d.alfaDados, a.id, a.nome);
  const { aluno, cls, nivelTexto, anoEscolar, anoReferenciaPedagogico } = contextoPedagogico(
    d,
    a.id,
    a.turma
  );
  const periodoResolvido = periodoDoAluno(d, a.id, a.turma);
  const tipoPeriodoAluno = periodoResolvido.tipo;
  const periodoLabel = periodoResolvido.label;
  const gradeRaw = (nivelTexto || cls?.grade || "").trim();
  const isMedio = /medio|médio|EM\b/i.test(`${gradeRaw} ${anoEscolar} ${a.turma}`);
  const anoEscolarLabel = prettyGrade(anoEscolar);
  const anoReferenciaPedagogicoLabel = prettyGrade(anoReferenciaPedagogico) || anoEscolarLabel;
  const nivelTextoLabel = prettyGrade(nivelTexto) || nivelTexto;
  const nivelEnsino = ei ? "Educa\xE7\xE3o Infantil" : isMedio ? "Ensino M\xE9dio" : "Ensino Fundamental";
  const tipoRelatorio = ei ? "parecer_descritivo" : isMedio ? "relatorio_medio" : "relatorio_fundamental";
  const instrucoesEI = ei ? `

INSTRU\xC7\xD5ES OBRIGAT\xD3RIAS (Educa\xE7\xE3o Infantil):
Gere um PARECER DESCRITIVO para crian\xE7a da Educa\xE7\xE3o Infantil. Use linguagem afetiva, humanizada e acess\xEDvel \xE0 fam\xEDlia. Cite os Campos de Experi\xEAncia da BNCC Infantil trabalhados (${EI_CAMPOS_EXPERIENCIA.map((c) => c.area).join("; ")}). Use os Direitos de Aprendizagem como base da avalia\xE7\xE3o (${EI_DIREITOS_APRENDIZAGEM}). NUNCA use linguagem comparativa entre crian\xE7as ou capacitista. Descreva o desenvolvimento de forma narrativa e individualizada. NUNCA mencione ou cite que a informa\xE7\xE3o veio de "observa\xE7\xF5es", "registros", "anota\xE7\xF5es" ou notas do(a) educador(a) \u2014 escreva sempre como conhecimento direto sobre a crian\xE7a. Prefira express\xF5es como "est\xE1 desenvolvendo", "demonstra interesse em", "avan\xE7a em", "em constru\xE7\xE3o" \u2014 nunca "n\xE3o sabe", "n\xE3o consegue", "fraco" ou similares.` : `

INSTRU\xC7\xD5ES OBRIGAT\xD3RIAS (regra de reda\xE7\xE3o inviol\xE1vel):
NUNCA mencione, cite ou fa\xE7a refer\xEAncia a que a informa\xE7\xE3o veio de "observa\xE7\xF5es", "registros", "anota\xE7\xF5es", "di\xE1rio", "anamnese", "PEI", "rubrica BNCC" ou "notas do(a) professor(a)". Escreva sempre como conhecimento direto e consolidado sobre o(a) aluno(a). Evite express\xF5es como "segundo as observa\xE7\xF5es", "de acordo com os registros", "conforme observado", "com base na anamnese" ou "as anota\xE7\xF5es indicam" \u2014 descreva os fatos diretamente, sem citar a origem.`;
  const peiResumo = [
    a.pcd ? `Condi\xE7\xE3o/PCD: ${a.pcd}` : "",
    anoReferenciaPedagogicoLabel || anoEscolarLabel || nivelTextoLabel ? `Ano/Etapa: ${anoReferenciaPedagogicoLabel || anoEscolarLabel || nivelTextoLabel}` : "",
    `N\xEDvel de ensino: ${nivelEnsino}`,
    aluno?.notes ? `Observa\xE7\xF5es: ${aluno.notes}` : "",
    instrucoesEI
  ].filter(Boolean).join("\n");
  const ehPcd = !!(a.pcd && a.pcd.trim());
  const anamData = ehPcd ? doInc(d.anamByStudent, a.id) : void 0;
  const anamResumoTexto = anamData ? Object.entries(anamData).filter(([, v]) => v && typeof v === "object").map(([k, v]) => `${k}: ${JSON.stringify(v).slice(0, 200)}`).join("\n") : "";
  const peiDoAluno = ehPcd ? doInc(d.peiByStudent, a.id) : void 0;
  const peiPdi = ehPcd ? d.acharPeiPdi(a.id.startsWith("db:") ? a.id.slice(3) : a.id, a.nome) : void 0;
  const peiResumoCompleto = peiDoAluno ? [
    peiDoAluno.objetivos ? `Objetivos: ${peiDoAluno.objetivos}` : "",
    peiDoAluno.estrategias ? `Estrat\xE9gias: ${peiDoAluno.estrategias}` : "",
    peiDoAluno.adaptacoes ? `Adapta\xE7\xF5es: ${peiDoAluno.adaptacoes}` : "",
    peiPdi ? resumoPeiPdi(peiPdi) : "",
    peiResumo
  ].filter(Boolean).join("\n") : peiPdi ? [resumoPeiPdi(peiPdi), peiResumo].filter(Boolean).join("\n") : peiResumo;
  const registrosDoAluno = registrosDoParecer(d, a);
  const anteriores = (d.parecerHist[a.id] || []).filter(
    (p2) => p2.periodoLabel && p2.periodoLabel !== periodoLabel
  );
  const parecerAnterior = anteriores.length ? anteriores[anteriores.length - 1] : null;
  const parecerAnteriorTexto = parecerAnterior ? parecerAnterior.formato === "texto" && parecerAnterior.texto ? parecerAnterior.texto : [
    parecerAnterior.resumo,
    parecerAnterior.pedagogico,
    parecerAnterior.comportamental,
    parecerAnterior.sensorial,
    parecerAnterior.familia,
    parecerAnterior.avancos?.length ? `Avan\xE7os: ${parecerAnterior.avancos.join("; ")}` : "",
    parecerAnterior.desafios?.length ? `Desafios: ${parecerAnterior.desafios.join("; ")}` : "",
    parecerAnterior.comunicacao_familias
  ].filter(Boolean).join("\n") : "";
  const body = {
    descricaoCobranca: descricaoDoc("Parecer descritivo", a.nome),
    aluno: a.nome,
    diagnostico: a.pcd || "",
    periodo: tipoPeriodoAluno,
    intervalo: periodoLabel,
    formato: formatoEfetivo || "topicos",
    anamneseResumo: anamResumoTexto,
    peiResumo: peiResumoCompleto,
    observacoesProfessor: d.bnccObsByAluno[a.id]?.trim() || "",
    avaliacaoBncc: [
      linhas,
      leituraEscrita ? `Leitura e escrita (n\xEDveis confirmados pela professora)
  - ${leituraEscrita}` : "",
      textoProvas(provasDoAluno(d.provas, a.nome, a.turma)),
      textoDiario(d.diarioEntradas, a.turma, a.nome, [a.id, a.id.replace(/^db:/, "")])
    ].filter(Boolean).join("\n\n"),
    temPeiReal: Boolean(peiDoAluno || peiPdi),
    parecerAnteriorTexto,
    parecerAnteriorIntervalo: parecerAnterior?.periodoLabel || "",
    registros: registrosDoAluno,
    nivel_ensino: nivelEnsino,
    tipo_relatorio: tipoRelatorio,
    anoEscolar: anoEscolarLabel || "",
    anoReferenciaPedagogico: anoReferenciaPedagogicoLabel || "",
    anoReferenciaInstrucao: ei ? `Trata-se de Educa\xE7\xE3o Infantil${anoReferenciaPedagogicoLabel ? ` (${anoReferenciaPedagogicoLabel})` : ""}. N\xC3O converter para ano do Ensino Fundamental. Estruture o parecer exclusivamente pelos Campos de Experi\xEAncia e pelos Direitos de Aprendizagem da BNCC, com linguagem afetiva e narrativa adequada \xE0 faixa et\xE1ria.` : "",
    // Regra: relatórios e pareceres SEMPRE seguem a BNCC, independente
    // do currículo municipal anexado/vinculado à turma. Os currículos
    // anexados são usados apenas no Planejamento e no chat da Sofia.
    curriculo_municipal: null
  };
  return {
    body,
    ei,
    periodoLabel,
    periodo: periodoResolvido,
    tipoRelatorio,
    nivelEnsino,
    registrosDoAluno,
    anamResumoTexto,
    temPei: Boolean(peiDoAluno)
  };
}
function parecerParaGuardar(gerado, pedido, formatoEfetivo, agora = /* @__PURE__ */ new Date(), fuso) {
  return {
    ...gerado,
    periodoLabel: pedido.periodoLabel,
    formato: formatoEfetivo || "topicos",
    geradoEm: agora.toLocaleString("pt-BR", fuso ? { timeZone: fuso } : void 0),
    tipo_relatorio: pedido.tipoRelatorio,
    nivel_ensino: pedido.nivelEnsino
  };
}
function historicoComParecer(hist, alunoId, parecer) {
  return {
    ...hist,
    [alunoId]: [
      ...(hist[alunoId] || []).filter((p2) => p2.periodoLabel !== parecer.periodoLabel),
      parecer
    ]
  };
}
function alunoDaLista(s) {
  return {
    id: `db:${s.id}`,
    name: s.name,
    classRef: s.turma && s.turma !== "Sem turma" ? s.turma : "",
    birth: s.birth ?? "",
    pcd: s.diag || s.pcd || "nao",
    notes: s.notes ?? "",
    anoEscolar: s.anoEscolar,
    anoReferenciaPedagogico: s.anoReferenciaPedagogico
  };
}
function pcdDoAluno(pcd) {
  return pcd && pcd !== "nao" ? pcd : "";
}
var temTexto = (v) => typeof v === "string" && v.trim().length > 0;
function parecerTemConteudo(p2) {
  return !!p2 && (temTexto(p2.texto) || temTexto(p2.resumo) || temTexto(p2.pedagogico) || Array.isArray(p2.campos) && p2.campos.some((c) => temTexto(c?.texto)));
}

// src/lib/db/inclusaoLinha.ts
function deriveInitials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p2) => p2[0] ?? "").join("").toUpperCase() || "AL";
}
function rowToUI(r) {
  const extra = r.data ?? {};
  const name = r.nome;
  return {
    id: r.id,
    name,
    initials: extra.initials || deriveInitials(name),
    age: extra.age ?? (r.idade != null ? `${r.idade} anos` : "\u2014"),
    turma: r.turma ?? "Sem turma",
    diag: r.condicao ?? "",
    cid: r.cid ?? "",
    cids: Array.isArray(r.cids) ? r.cids.filter((c) => !!c && c.trim() !== "") : [],
    aee: r.aee ?? "",
    anoEscolar: extra.anoEscolar ?? void 0,
    anoReferenciaPedagogico: (r.ano_referencia_pedagogico ?? void 0) || (extra.anoReferenciaPedagogico ?? void 0),
    featured: extra.featured ?? void 0,
    anamnese: extra.anamnese ?? "0/14",
    registros: extra.registros ?? "0",
    trend: extra.trend ?? "\u2014",
    trendTone: extra.trendTone ?? "muted",
    birth: extra.birth ?? void 0,
    notes: extra.notes ?? r.observacoes ?? void 0,
    pcd: extra.pcd ?? void 0,
    createdAt: r.created_at
  };
}

// src/lib/db/turmasLinha.ts
function rowToUI2(r) {
  return {
    id: r.id,
    name: r.nome,
    school: r.escola ?? "",
    grade: r.ano ?? "",
    shift: r.turno ?? "",
    students: r.qtd_alunos ?? "",
    curriculo_id: r.curriculo_id ?? null
  };
}

// src/lib/ei/eiDoPerfil.ts
function eiDoPerfil(p2) {
  return p2?.etapa_ensino === "ed_infantil" || (p2?.nivel_ensino || "").toLowerCase().includes("infantil");
}

// src/lib/pareceres/dadosDoBanco.ts
var CHAVES_DO_PARECER = [
  "rel_bncc",
  "rel_bncc_year",
  "rel_bncc_obs",
  "inc_anam",
  "inc_pei",
  "inc_reg",
  "plan_m6_entries",
  "alfa_dados",
  "simulados_dados",
  "rel_parecer",
  "rel_parecer_hist",
  "rel_tipo_periodo",
  "rel_tipo_periodo_por_turma",
  "rel_periodo_por_aluno",
  "dash_schools"
];
var objeto = (v, padrao) => v && typeof v === "object" && !Array.isArray(v) ? v : padrao;
var lista2 = (v) => Array.isArray(v) ? v : [];
var TIPOS = ["Bimestral", "Trimestral", "Semestral", "Anual"];
function dadosDoParecerGuardados(g) {
  const s = g.snapshots;
  const alunosUi = g.alunos.map(rowToUI);
  const vistos = /* @__PURE__ */ new Set();
  const alunos = alunosUi.filter((a) => a.name.trim()).map(alunoDaLista).filter((a) => vistos.has(a.id) ? false : (vistos.add(a.id), true));
  const turmasDosAlunos = [...new Set(alunosUi.map((a) => (a.turma || "").trim()).filter(Boolean))];
  const diarioEntradas = juntarDiario(
    lista2(s.plan_m6_entries),
    comoDiario(
      g.entradas.filter(ehDaTurma).map(comoAnotacao),
      turmasDosAlunos.length === 1 ? turmasDosAlunos[0] : ""
    )
  );
  const tipo = s.rel_tipo_periodo;
  return {
    isEi: eiDoPerfil(g.perfil),
    alunos,
    turmas: g.turmas.map(rowToUI2),
    curriculosAtivos: g.curriculos.filter((c) => c.status === "ativo"),
    yearOverride: objeto(s.rel_bncc_year, {}),
    bnccByAluno: objeto(s.rel_bncc, {}),
    bnccObsByAluno: objeto(s.rel_bncc_obs, {}),
    anamByStudent: objeto(s.inc_anam, {}),
    peiByStudent: objeto(s.inc_pei, {}),
    regByStudent: objeto(s.inc_reg, {}),
    acharPeiPdi: peiPdiPorAluno(g.peiPdi),
    anotacoesCelular: g.entradas.filter((l) => !ehPedido(l.payload) && (l.aluno_id || l.aluno_nome)).map(comoAnotacao),
    diarioEntradas,
    alfaDados: sanear(objeto(s.alfa_dados, {})),
    provas: lerResultados(s.simulados_dados),
    parecerHist: objeto(s.rel_parecer_hist, {}),
    tipoPeriodo: TIPOS.includes(tipo) ? tipo : "Bimestral",
    tipoPeriodoByTurma: objeto(s.rel_tipo_periodo_por_turma, {}),
    periodoByAluno: objeto(s.rel_periodo_por_aluno, {})
  };
}
function identificacaoParaImprimir(d, a, dashSchools, parecer) {
  const cls = turmaPorNome(d, a.turma);
  const escola = lista2(dashSchools).find((s) => s.name === cls?.school)?.name;
  return {
    aluno: a.nome,
    turma: a.turma,
    escola: escola || "",
    periodo: periodoDoAluno(d, a.id, a.turma).tituloLower,
    pcd: a.pcd,
    observacoes: alunoPorId(d, a.id)?.notes ?? "",
    // Mesmo critério da nota no fim do parecer impresso.
    infantil: parecer?.tipo_relatorio === "parecer_descritivo" || /infantil/i.test(String(parecer?.nivel_ensino || ""))
  };
}
export {
  CHAVES_DO_PARECER,
  alunoDaLista,
  alunoPorId,
  anoDoAluno,
  areasDoAluno,
  contextoPedagogico,
  curriculoDaTurma,
  dadosDoParecerGuardados,
  descricaoDoc,
  doInc,
  ehEiAluno,
  historicoComParecer,
  identificacaoParaImprimir,
  informacoesDoAluno,
  montarPedidoDoParecer,
  parecerParaGuardar,
  parecerTemConteudo,
  pcdDoAluno,
  periodoDoAluno,
  registrosDoParecer,
  rotuloDoStatus,
  statusDoNivel,
  tipoPeriodoDaTurma,
  turmaPorNome
};
