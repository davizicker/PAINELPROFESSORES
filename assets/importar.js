// Leitura de vagas coladas do portal do Estado, do Excel/Google Planilhas ou de um arquivo CSV.
// Reconhece as colunas pelo nome do cabeçalho; sem cabeçalho, usa a ordem padrão.
import { CAMPOS } from "./db.js";

export const ORDEM_PADRAO = ["codigo", "escola", "municipio", "conteudo", "turno", "carga", "observacao"];

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Nome do cabeçalho (normalizado) -> campo
const APELIDOS = {
  codigo: ["codigo", "cod", "codigo da vaga", "id vaga", "n vaga", "numero da vaga"],
  edital: ["edital", "n edital", "numero do edital", "no edital", "edital n"],
  escola: ["escola", "unidade de ensino", "unidade", "nome da escola", "instituicao"],
  municipio: ["municipio", "cidade"],
  regional: ["regional", "sre", "regiao", "regional de ensino", "superintendencia"],
  conteudo: ["conteudo", "conteudo s", "conteudos", "disciplina", "componente curricular"],
  categoria: ["categoria profissional", "categoria"],
  nivel: ["nivel de ensino", "nivel", "etapa"],
  turno: ["turno", "turno s", "turnos"],
  carga: ["carga", "carga horaria", "rb", "ch", "aulas"],
  periodo_inicio: ["inicio", "periodo inicial", "data inicio", "inicial"],
  periodo_fim: ["final", "fim", "periodo final", "data fim", "termino"],
  local_comparecimento: ["local", "local de comparecimento", "local para comparecimento", "endereco"],
  data_comparecimento: ["data", "data de comparecimento", "data comparecimento"],
  horario_comparecimento: ["horario", "hora", "horario de comparecimento"],
  telefone: ["telefone", "tel", "contato"],
  observacao: ["observacao", "observacoes", "obs"],
  quantidade: ["quantidade", "qtd", "qtde", "vagas", "n de vagas", "numero de vagas"],
};
const MAPA = {};
for (const [campo, nomes] of Object.entries(APELIDOS)) for (const n of nomes) MAPA[n] = campo;

export const ROTULOS = {
  codigo: "Código", edital: "Edital", escola: "Escola", municipio: "Município", regional: "Regional",
  conteudo: "Conteúdo", categoria: "Categoria", nivel: "Nível", turno: "Turno", carga: "Carga",
  periodo_inicio: "Início", periodo_fim: "Fim", local_comparecimento: "Local de comparecimento",
  data_comparecimento: "Data", horario_comparecimento: "Horário", telefone: "Telefone",
  observacao: "Observação", quantidade: "Quantidade",
};

// ---------- texto -> linhas e células ----------
function csvLinhas(texto, sep) {
  const linhas = []; let linha = [], cel = "", aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { cel += '"'; i++; }
      else if (c === '"') aspas = false;
      else cel += c;
    } else if (c === '"' && cel === "") aspas = true;
    else if (c === sep) { linha.push(cel); cel = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(cel); linhas.push(linha); linha = []; cel = "";
    } else cel += c;
  }
  if (cel !== "" || linha.length) { linha.push(cel); linhas.push(linha); }
  return linhas.filter((l) => l.some((x) => x.trim()));
}

export function lerTexto(texto) {
  const amostra = texto.split(/\r?\n/).slice(0, 5).join("\n");
  const sep = amostra.includes("\t") ? "\t" : (amostra.split(";").length >= amostra.split(",").length ? ";" : ",");
  return csvLinhas(texto, sep);
}

export function lerHtml(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const tabelas = [...doc.querySelectorAll("table")];
  if (!tabelas.length) return null;
  // Usa a tabela com mais linhas (no portal, a lista de editais)
  const t = tabelas.sort((a, b) => b.rows.length - a.rows.length)[0];
  return [...t.rows].map((r) => [...r.cells].map((c) => {
    c.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    c.querySelectorAll("p,div,li").forEach((el) => el.append("\n"));
    return c.textContent.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n+/g, "\n").trim();
  })).filter((l) => l.some((x) => x));
}

// ---------- linhas -> vagas ----------
function acharCabecalho(linhas) {
  for (let i = 0; i < Math.min(linhas.length, 10); i++) {
    const campos = linhas[i].map((c) => MAPA[norm(c)] ?? null);
    const reconhecidos = campos.filter(Boolean);
    if (reconhecidos.includes("escola") && reconhecidos.length >= 2) return { i, campos };
  }
  return null;
}

// opcoes.separarConteudos: célula de conteúdo com várias linhas vira uma vaga por conteúdo
export function montarVagas(linhas, { separarConteudos = true } = {}) {
  const cab = acharCabecalho(linhas);
  const campos = cab ? cab.campos : ORDEM_PADRAO;
  const corpo = cab ? linhas.slice(cab.i + 1) : linhas;
  const vagas = []; const ignoradas = [];
  for (const l of corpo) {
    const v = {};
    campos.forEach((campo, i) => { if (campo && l[i] != null && String(l[i]).trim()) v[campo] = String(l[i]).trim(); });
    if (!v.escola || norm(v.escola) === "escola") { if (l.some((x) => String(x).trim())) ignoradas.push(l); continue; }
    for (const k of Object.keys(v)) if (k !== "conteudo" && k !== "local_comparecimento") v[k] = v[k].replace(/\s*\n\s*/g, " ");
    if (v.local_comparecimento) v.local_comparecimento = v.local_comparecimento.replace(/\s*\n\s*/g, ", ");
    const qtd = Math.min(Math.max(parseInt(v.quantidade, 10) || 1, 1), 100);
    delete v.quantidade;
    const conteudos = separarConteudos && v.conteudo?.includes("\n")
      ? v.conteudo.split("\n").map((s) => s.trim()).filter(Boolean)
      : [v.conteudo?.replace(/\s*\n\s*/g, " / ")];
    for (const c of conteudos) for (let n = 0; n < qtd; n++) vagas.push({ ...v, conteudo: c || null });
  }
  const usados = new Set(vagas.flatMap((v) => Object.keys(v).filter((k) => v[k])));
  if (cab && cab.campos.includes("quantidade")) usados.add("quantidade");
  const ordem = cab ? cab.campos.filter(Boolean) : ORDEM_PADRAO;
  const reconhecidas = [...new Set(ordem)].filter((c) => usados.has(c));
  return { vagas, ignoradas, reconhecidas, comCabecalho: !!cab };
}
