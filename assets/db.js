// Camada de dados: usa o Supabase quando configurado; senão, modo demonstração (localStorage).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const MODO_DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;

// Campos de uma vaga (iguais às colunas da tabela "vagas" no banco)
export const CAMPOS = ["codigo", "edital", "escola", "municipio", "regional", "conteudo", "categoria", "nivel",
  "turno", "carga", "periodo_inicio", "periodo_fim", "local_comparecimento", "data_comparecimento",
  "horario_comparecimento", "telefone", "observacao"];
const COLUNAS = ["id", ...CAMPOS, "ocupada", "ocupada_em", "criada_em"].join(",");

let sb = null;
if (!MODO_DEMO) {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

function limpar(c) {
  const o = {};
  for (const k of CAMPOS) { const v = String(c[k] ?? "").trim(); o[k] = v || null; }
  return o;
}

// ---------------- modo demonstração ----------------
const KEY = "painel-vagas-demo-v2";
const KEY_OCUP = "painel-vagas-demo-v2-ocupantes";
const canal = "BroadcastChannel" in window ? new BroadcastChannel(KEY) : null;

function demoLer() {
  const v = JSON.parse(localStorage.getItem(KEY) || "null");
  return v ?? demoGerar();
}
// Dados de exemplo no formato dos editais, com algumas vagas já escolhidas.
function demoGerar() {
  const municipios = [["Belo Horizonte", 30], ["Contagem", 8], ["Sabará", 6], ["Nova Lima", 6], ["Santa Luzia", 6], ["Ribeirão das Neves", 8]];
  const conteudos = ["Língua Portuguesa", "Matemática", "Ciências", "História", "Geografia", "Arte", "Educação Física",
    "Língua Estrangeira Moderna - Inglês", "Professor de Apoio - AEE", "Intérprete de Libras", "Biologia", "Química", "Física"];
  const categorias = { "Professor de Apoio - AEE": "Professor Apoio/AEE", "Intérprete de Libras": "Professor para atuar no CREI, CAS, CAP e Núcleos" };
  const turnos = ["Manhã", "Tarde", "Manhã", "Tarde", "Noite"];
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pega = (a) => a[Math.floor(rnd() * a.length)];
  const v = []; let id = 1; const agora = Date.now();
  municipios.forEach(([municipio, n], m) => {
    for (let i = 0; i < n; i++) {
      const ocupada = rnd() < 0.25;
      const conteudo = pega(conteudos);
      const esc = `EE Exemplo ${m + 1}.${Math.floor(i / 3) + 1}`;
      v.push({ id, codigo: String(9000 + id), edital: String(40 + Math.floor(id / 3)), escola: esc, municipio,
        regional: "Metropolitana A", conteudo, categoria: categorias[conteudo] ?? "Professor Regente de Aulas",
        nivel: rnd() < 0.5 ? "Ensino Fundamental" : "Ensino Médio", turno: pega(turnos), carga: String(1 + Math.floor(rnd() * 16)),
        periodo_inicio: "02/02/2027", periodo_fim: "31/12/2027",
        local_comparecimento: `${esc}, Rua Exemplo, ${100 + i * 7}, ${municipio}`, data_comparecimento: "28/01/2027",
        horario_comparecimento: "9h", telefone: "(31) 5555-0100", observacao: rnd() < 0.1 ? "Atendimento a estudante com TEA" : null,
        ocupada, ocupada_em: ocupada ? new Date(agora - rnd() * 3.6e6).toISOString() : null,
        criada_em: new Date(agora - 8.64e7).toISOString() });
      id++;
    }
  });
  localStorage.setItem(KEY, JSON.stringify(v));
  return v;
}
function demoSalvar(v) {
  localStorage.setItem(KEY, JSON.stringify(v));
  canal?.postMessage("mudou");
  window.dispatchEvent(new Event("vagas-demo"));
}
const ocupLer = () => JSON.parse(localStorage.getItem(KEY_OCUP) || "{}");
const ocupSalvar = (o) => localStorage.setItem(KEY_OCUP, JSON.stringify(o));

// ---------------- leitura ----------------
export async function listarVagas() {
  if (MODO_DEMO) return demoLer();
  // O Supabase entrega no máximo 1000 linhas por vez: busca em páginas.
  const todas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from("vagas").select(COLUNAS).order("id").range(de, de + 999);
    if (error) throw error;
    todas.push(...data);
    if (data.length < 1000) break;
  }
  return todas;
}

export async function listarOcupantes() {
  if (MODO_DEMO) return ocupLer();
  const { data, error } = await sb.from("ocupantes").select("vaga_id,nome").limit(5000);
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.vaga_id, r.nome]));
}

// Chama `aoMudar` quando algo muda. aoVivo=true usa tempo real (admin);
// aoVivo=false só consulta a cada `segundos` (painel público: sem limite de conexões).
export function observar(aoMudar, { aoVivo = false, segundos = 15 } = {}) {
  let ultimo = 0;
  const chamar = () => { ultimo = Date.now(); aoMudar(); };
  const timer = setInterval(() => { if (!document.hidden) chamar(); }, segundos * 1000);
  const aoVoltar = () => { if (!document.hidden && Date.now() - ultimo > 3000) chamar(); };
  document.addEventListener("visibilitychange", aoVoltar);
  if (MODO_DEMO) {
    canal?.addEventListener("message", chamar);
    window.addEventListener("storage", chamar);
    window.addEventListener("vagas-demo", chamar);
    return () => clearInterval(timer);
  }
  let ch = null;
  if (aoVivo) {
    ch = sb.channel("vagas-admin")
      .on("postgres_changes", { event: "*", schema: "public", table: "vagas" }, chamar)
      .subscribe();
  }
  return () => { clearInterval(timer); if (ch) sb.removeChannel(ch); };
}

// ---------------- escrita (admin) ----------------
export async function criarVagas(lista) {
  const limpa = lista.map(limpar).filter((x) => x.escola);
  if (MODO_DEMO) {
    const v = demoLer(); let id = Math.max(0, ...v.map((x) => x.id)) + 1;
    for (const x of limpa) v.push({ ...x, id: id++, ocupada: false, ocupada_em: null, criada_em: new Date().toISOString() });
    return demoSalvar(v);
  }
  for (let i = 0; i < limpa.length; i += 500) {
    const { error } = await sb.from("vagas").insert(limpa.slice(i, i + 500));
    if (error) throw error;
  }
}

export async function atualizarVaga(id, c) {
  const campos = limpar(c);
  if (MODO_DEMO) {
    const v = demoLer(); const x = v.find((y) => y.id === id);
    if (x) Object.assign(x, campos);
    return demoSalvar(v);
  }
  const { data, error } = await sb.from("vagas").update(campos).eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("Não foi possível salvar: seu usuário não tem permissão de administrador.");
}

export async function darBaixa(id, nome) {
  const agora = new Date().toISOString();
  if (MODO_DEMO) {
    const v = demoLer(); const x = v.find((y) => y.id === id);
    if (!x || x.ocupada) throw new Error("Esta vaga já estava escolhida.");
    x.ocupada = true; x.ocupada_em = agora;
    const o = ocupLer(); if (nome) o[id] = nome; else delete o[id]; ocupSalvar(o);
    return demoSalvar(v);
  }
  const { data, error } = await sb.from("vagas").update({ ocupada: true, ocupada_em: agora })
    .eq("id", id).eq("ocupada", false).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("Esta vaga já estava escolhida, ou seu usuário não tem permissão de administrador.");
  if (nome) {
    const { error: e2 } = await sb.from("ocupantes").upsert({ vaga_id: id, nome });
    if (e2) throw e2;
  }
}

export async function desfazerBaixa(id) {
  if (MODO_DEMO) {
    const v = demoLer(); const x = v.find((y) => y.id === id);
    if (x) { x.ocupada = false; x.ocupada_em = null; }
    const o = ocupLer(); delete o[id]; ocupSalvar(o);
    return demoSalvar(v);
  }
  const { data, error } = await sb.from("vagas").update({ ocupada: false, ocupada_em: null }).eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("Não foi possível desfazer: seu usuário não tem permissão de administrador.");
  await sb.from("ocupantes").delete().eq("vaga_id", id);
}

export async function excluirVaga(id) {
  if (MODO_DEMO) {
    const o = ocupLer(); delete o[id]; ocupSalvar(o);
    return demoSalvar(demoLer().filter((x) => x.id !== id));
  }
  const { error } = await sb.from("vagas").delete().eq("id", id);
  if (error) throw error;
}

// Apaga todas as vagas (ex.: depois do teste, antes de carregar as definitivas).
export async function excluirTodas() {
  if (MODO_DEMO) { ocupSalvar({}); return demoSalvar([]); }
  const { error } = await sb.from("vagas").delete().gt("id", 0);
  if (error) throw error;
}

export async function restaurarDemo() {
  localStorage.removeItem(KEY); localStorage.removeItem(KEY_OCUP);
  demoSalvar(demoGerar());
}

// ---------------- login do administrador ----------------
export async function usuarioAtual() {
  if (MODO_DEMO) return { email: "demonstração" };
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}
export async function entrar(email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw error;
}
export async function sair() { if (!MODO_DEMO) await sb.auth.signOut(); }
