/* ==================================================
   CRIAÇÃO DE NAVE — TERMINAL DE HANGAR
   main.js — Lógica completa em JavaScript puro
   ================================================== */

"use strict";

/* --------------------------------------------------
   ESTADO CENTRAL DA NAVE
   shipState armazena TODOS os dados da nave.
   -------------------------------------------------- */
function createDefaultState() {
  return {
    identity: {
      nome: "", modelo: "", classe: "Caça Leve", fabricante: "", origem: "",
      dono: "", registro: "", statusLegal: "Registrada", estadoGeral: "Funcional",
      reputacao: "", descricaoVisual: ""
    },
    creation: {
      hasPilot: false  // bônus de piloto (+50)
    },
    attributes: {
      armamento: 10, integridade: 10, energia: 10, manobrabilidade: 10
    },
    // operador do teste (personagem que opera a nave) — usado nos testes 1d100
    operator: {
      nome: "",
      forca: 0,
      mente: 0,
      modificador: 0,
      modoPilotagem: "best",   // best | force | mind (armas sempre usam Mente)
      aplicarPenalidade: true
    },
    // recursos atuais (mutáveis em combate)
    current: {
      integridade: 20,   // = integridade*2
      escudo: 30,        // = energia*3
      escudoExtra: 0,
      reservas: 1,       // = ceil(energia/10)
      cargasDobra: 1     // = ceil(energia/20)
    },
    warp: {
      hiperdriveFuncional: "Sim",
      nucleos: 1,        // núcleos de reserva
      usosNucleo: 5,     // usos restantes do núcleo atual
      prepProgress: 0,   // rodadas de preparação acumuladas
      requiredPrep: 3,   // rodadas necessárias para o salto normal (reduzível)
      destino: "", risco: "Baixo"
    },
    // flags temporárias de combate, aplicadas e consumidas na próxima rolagem
    temp: {
      nextManeuverBonus: 0,   // +% no próximo teste de Manobrabilidade
      nextArmamentBonus: 0,   // +% no próximo teste de Armamento
      nextDamageBonusDice: 0, // +N dados no próximo dano
      stabilized: false       // remove uma penalidade simples ativa
    },
    extraModSlots: 0,    // espaços extras obtidos sacrificando manobrabilidade
    weapons: [],
    modifications: [],
    crew: [],
    history: {
      historia: "", adquirida: "", donoAnterior: "", batalhas: "", dividas: "",
      inimigos: "", modIlegais: "", segredos: "", problemas: "", ganchos: ""
    },
    logs: [],
    // estado exclusivo de interface (não altera regras nem gera conteúdo)
    ui: {
      activeTab: "resumo",
      combatMode: false,
      workshopMode: false,
      blackMarketMode: false,
      soundEnabled: false,
      liteMode: false
    }
  };
}

let shipState = createDefaultState();

const STORAGE_KEY = "naveTerminalHangar_v1";

/* --------------------------------------------------
   UTILITÁRIOS DE ACESSO POR CAMINHO (path)
   getByPath(obj, "identity.nome") => valor
   setByPath(obj, "identity.nome", valor)
   -------------------------------------------------- */
function getByPath(obj, path) {
  return path.split(".").reduce((acc, k) => (acc == null ? acc : acc[k]), obj);
}
function setByPath(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  const target = keys.reduce((acc, k) => (acc[k] = acc[k] || {}), obj);
  target[last] = value;
}

/* updateShipField — atualiza um campo do estado por caminho e re-renderiza */
function updateShipField(path, value) {
  setByPath(shipState, path, value);
  renderAll();
}

/* --------------------------------------------------
   CÁLCULOS PRINCIPAIS
   -------------------------------------------------- */

/* calculateCreationPoints — calcula total, usados e restantes */
function calculateCreationPoints() {
  const base = 150;
  const bonus = shipState.creation.hasPilot ? 50 : 0;
  const total = base + bonus;
  const a = shipState.attributes;
  const usados = a.armamento + a.integridade + a.energia + a.manobrabilidade;
  return { base, bonus, total, usados, restantes: total - usados };
}

/* calculateDerivedStats — calcula todas as estatísticas derivadas */
function calculateDerivedStats() {
  const a = shipState.attributes;
  const integridadeMax = a.integridade * 2;
  const escudoMax = a.energia * 3;
  const reservasMax = Math.ceil(a.energia / 10);
  const cargasMax = Math.ceil(a.energia / 20);
  const modSlots = Math.floor(a.integridade / 10) + shipState.extraModSlots;
  const crew = calculateCrewIdeal(a.manobrabilidade);
  return { integridadeMax, escudoMax, reservasMax, cargasMax, modSlots, ...crew };
}

/* calculateCrewIdeal — tripulação ideal e descrição por manobrabilidade */
function calculateCrewIdeal(man) {
  let ideal, desc;
  if (man <= 29) { ideal = 4; desc = "Nave pesada, antiga, instável ou difícil de controlar."; }
  else if (man <= 49) { ideal = 3; desc = "Nave comum, mas exige coordenação."; }
  else if (man <= 69) { ideal = 2; desc = "Nave funcional, equilibrada e responsiva."; }
  else { ideal = 1; desc = "Nave ágil, automatizada ou muito fácil de pilotar."; }
  return { crewIdeal: ideal, crewDesc: desc };
}

/* calculateCrewPenalty — penalidade % por tripulação insuficiente */
function calculateCrewPenalty() {
  const { crewIdeal } = calculateCrewIdeal(shipState.attributes.manobrabilidade);
  const atual = shipState.crew.length;
  const faltando = Math.max(0, crewIdeal - atual);
  return { crewIdeal, atual, faltando, penalty: faltando * 10 };
}

/* calculateWeaponLimit — limite de armas e qualidade máxima por Armamento */
function calculateWeaponLimit() {
  const arm = shipState.attributes.armamento;
  if (arm <= 39) return { limit: 1, quality: "Boa", text: "1 arma · até Qualidade Boa" };
  if (arm <= 59) return { limit: 2, quality: "Ótima", text: "2 armas · até Qualidade Ótima" };
  if (arm <= 79) return { limit: 3, quality: "Rara", text: "3 armas · até Qualidade Rara" };
  if (arm <= 99) return { limit: 4, quality: "Ilegal", text: "4 armas · até Qualidade Ilegal" };
  return { limit: 99, quality: "Qualquer", text: "Qualquer tipo de armamento" };
}

/* calculateModificationSlots — total de espaços de modificação */
function calculateModificationSlots() {
  return Math.floor(shipState.attributes.integridade / 10) + shipState.extraModSlots;
}

/* --------------------------------------------------
   DADOS / ROLAGENS
   -------------------------------------------------- */

/* rollDie — rola um único dado de N lados */
function rollDie(sides) {
  return Math.floor(Math.random() * sides) + 1;
}

/* rollDice — interpreta expressão "XdY+Z" (ou -Z) e retorna detalhes */
function rollDice(expression) {
  if (!expression) return { total: 0, rolls: [], text: "—" };
  const clean = String(expression).replace(/\s+/g, "").toLowerCase();
  const match = clean.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) {
    // talvez seja um número fixo
    const n = parseInt(clean, 10);
    if (!isNaN(n)) return { total: n, rolls: [n], text: `${n}` };
    return { total: 0, rolls: [], text: "expressão inválida" };
  }
  const count = parseInt(match[1] || "1", 10);
  const sides = parseInt(match[2], 10);
  const mod = match[3] ? parseInt(match[3], 10) : 0;
  const rolls = [];
  for (let i = 0; i < count; i++) rolls.push(rollDie(sides));
  const sum = rolls.reduce((a, b) => a + b, 0);
  const total = sum + mod;
  const modText = mod ? (mod > 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`) : "";
  return { total, rolls, text: `[${rolls.join(", ")}]${modText} = ${total}` };
}

/* consumeTempPercent — lê e zera um bônus percentual temporário de reserva */
function consumeTempPercent(kind) {
  let pct = 0;
  if (kind === "maneuver" && shipState.temp.nextManeuverBonus) {
    pct = shipState.temp.nextManeuverBonus;
    shipState.temp.nextManeuverBonus = 0;
  }
  if (kind === "armament" && shipState.temp.nextArmamentBonus) {
    pct = shipState.temp.nextArmamentBonus;
    shipState.temp.nextArmamentBonus = 0;
  }
  return pct;
}

/* --------------------------------------------------
   SISTEMA DE TESTES — 1d100 (rolar MENOR que o valor-alvo = sucesso)
   O personagem opera, a nave modifica, o 1d100 decide.
   -------------------------------------------------- */

/* rollD100 — rola um único d100 (1 a 100) */
function rollD100() {
  return Math.floor(Math.random() * 100) + 1;
}

/* isSuccessD100 — sucesso somente se o resultado for ESTRITAMENTE menor que o alvo */
function isSuccessD100(roll, target) {
  return roll < target;
}

/* applyCrewPenaltyToTarget — reduz o valor-alvo pela penalidade percentual de tripulação */
function applyCrewPenaltyToTarget(target, penaltyPercent) {
  if (!penaltyPercent || penaltyPercent <= 0) return target;
  return Math.floor(target * (1 - penaltyPercent / 100));
}

/* clampTarget — mantém o valor-alvo entre 1 e 95 */
function clampTarget(target) {
  return Math.max(1, Math.min(target, 95));
}

/* getShipSystemBonus — converte o valor de um sistema da nave em bônus de alvo */
function getShipSystemBonus(systemName, value) {
  const numericValue = Number(value) || 0;

  if (systemName === "armament") {
    if (numericValue >= 100) return 25;
    if (numericValue >= 80) return 20;
    if (numericValue >= 60) return 15;
    if (numericValue >= 40) return 10;
    return 5;
  }

  // manobrabilidade, energia e integridade
  if (numericValue >= 90) return 20;
  if (numericValue >= 70) return 15;
  if (numericValue >= 50) return 10;
  if (numericValue >= 30) return 5;
  return 0;
}

/* getPilotingAttributeValue — escolhe Força, Mente ou o maior dos dois */
function getPilotingAttributeValue(forceValue, mindValue, mode) {
  const force = Number(forceValue) || 0;
  const mind = Number(mindValue) || 0;

  if (mode === "mind") return { attributeName: "Mente", value: mind };
  if (mode === "best") {
    if (force >= mind) return { attributeName: "Força", value: force };
    return { attributeName: "Mente", value: mind };
  }
  return { attributeName: "Força", value: force };
}

/* getD100ResultGrade — grau opcional do resultado (apenas informativo) */
function getD100ResultGrade(roll, target) {
  if (roll === 1) return "SUCESSO CRÍTICO";
  if (roll >= 95) return "FALHA CRÍTICA";
  if (roll < Math.floor(target / 2)) return "SUCESSO FORTE";
  if (roll < target) return "SUCESSO";
  return "FALHA";
}

/* rollShipPercentTest — teste padrão de nave em 1d100
   Valor-Alvo = Atributo do Operador + Bônus do Sistema da Nave + Modificador
   (depois bônus temporário de reserva, depois penalidade de tripulação, depois clamp) */
function rollShipPercentTest({
  label,
  operatorName,
  characterAttributeName,
  characterAttributeValue,
  shipSystemName,
  shipSystemValue,
  situationalModifier = 0,
  crewPenaltyPercent = 0,
  applyCrewPenalty = true,
  temporaryBonusPercent = 0
}) {
  const attributeValue = Number(characterAttributeValue) || 0;
  const systemValue = Number(shipSystemValue) || 0;
  const modifier = Number(situationalModifier) || 0;

  const shipSystemBonus = shipSystemName && shipSystemName !== "none"
    ? getShipSystemBonus(shipSystemName, systemValue)
    : 0;

  let rawTarget = attributeValue + shipSystemBonus + modifier;

  if (temporaryBonusPercent && temporaryBonusPercent > 0) {
    rawTarget = Math.floor(rawTarget * (1 + temporaryBonusPercent / 100));
  }

  const penalizedTarget = applyCrewPenalty
    ? applyCrewPenaltyToTarget(rawTarget, crewPenaltyPercent)
    : rawTarget;

  const finalTarget = clampTarget(penalizedTarget);
  const roll = rollD100();
  playRollSound();
  const success = isSuccessD100(roll, finalTarget);
  const grade = getD100ResultGrade(roll, finalTarget);

  const result = {
    label,
    operatorName,
    characterAttributeName,
    characterAttributeValue: attributeValue,
    shipSystemName,
    shipSystemLabel: SHIP_SYSTEM_LABELS[shipSystemName] || "Nenhum",
    shipSystemValue: systemValue,
    shipSystemBonus,
    situationalModifier: modifier,
    crewPenaltyPercent: applyCrewPenalty ? crewPenaltyPercent : 0,
    temporaryBonusPercent,
    rawTarget,
    finalTarget,
    roll,
    success,
    grade
  };

  addLog(
    `${label} | Operador: ${operatorName || "Não informado"} | ${characterAttributeName}: ${attributeValue} | Sistema: ${result.shipSystemLabel}${systemValue ? " " + systemValue : ""} | Bônus Nave: +${shipSystemBonus} | Mod.: ${modifier >= 0 ? "+" : ""}${modifier}${temporaryBonusPercent > 0 ? " | Reserva: +" + temporaryBonusPercent + "%" : ""}${result.crewPenaltyPercent > 0 ? " | Tripulação: -" + result.crewPenaltyPercent + "%" : ""} | Alvo Final: ${finalTarget} | 1d100: ${roll} | ${success ? "SUCESSO" : "FALHA"}`,
    success ? "success" : "danger"
  );

  return result;
}

/* SHIP_SYSTEM_LABELS — rótulos amigáveis dos sistemas da nave */
const SHIP_SYSTEM_LABELS = {
  armament: "Armamento",
  maneuverability: "Manobrabilidade",
  energy: "Energia",
  integrity: "Integridade",
  none: "Nenhum"
};

/* rollWeaponAttack — ataque com arma da nave: Mente do operador + bônus de Armamento */
function rollWeaponAttack({
  weaponName,
  operatorName,
  operatorMind,
  shipArmament,
  situationalModifier = 0,
  crewPenaltyPercent = 0,
  applyCrewPenalty = true,
  temporaryBonusPercent = 0
}) {
  return rollShipPercentTest({
    label: `Ataque com ${weaponName || "Arma da Nave"}`,
    operatorName,
    characterAttributeName: "Mente",
    characterAttributeValue: operatorMind,
    shipSystemName: "armament",
    shipSystemValue: shipArmament,
    situationalModifier,
    crewPenaltyPercent,
    applyCrewPenalty,
    temporaryBonusPercent
  });
}

/* rollPilotingTest — teste de pilotagem: Força ou Mente + bônus de Manobrabilidade */
function rollPilotingTest({
  label,
  pilotName,
  pilotForce,
  pilotMind,
  pilotingMode,
  shipManeuverability,
  situationalModifier = 0,
  crewPenaltyPercent = 0,
  applyCrewPenalty = true,
  temporaryBonusPercent = 0
}) {
  const selectedAttribute = getPilotingAttributeValue(pilotForce, pilotMind, pilotingMode);

  return rollShipPercentTest({
    label,
    operatorName: pilotName,
    characterAttributeName: selectedAttribute.attributeName,
    characterAttributeValue: selectedAttribute.value,
    shipSystemName: "maneuverability",
    shipSystemValue: shipManeuverability,
    situationalModifier,
    crewPenaltyPercent,
    applyCrewPenalty,
    temporaryBonusPercent
  });
}

/* formatWeaponResultLine — linha curta para o mini-log da arma */
function formatWeaponResultLine(res) {
  return `ATAQUE (${res.label.replace(/^Ataque com /, "")}): Mente(${res.characterAttributeValue}) + Armamento(+${res.shipSystemBonus})${res.situationalModifier ? ` ${res.situationalModifier >= 0 ? "+" : ""}${res.situationalModifier}` : ""} → Alvo ${res.finalTarget} | 1d100: ${res.roll} → ${res.success ? "SUCESSO" : "FALHA"} (${res.grade})`;
}

/* renderTestResult — preenche o painel de resultado do teste na aba de combate */
function renderTestResult(res) {
  const box = document.getElementById("cbTestResult");
  if (!box) return;
  const sign = n => (n >= 0 ? "+" : "") + n;
  box.className = "panel test-result " + (res.success ? "result-success" : "result-failure");
  box.innerHTML = `
    <div class="test-result-head">
      <span class="test-result-label">${res.label}</span>
      <span class="test-result-verdict ${res.success ? "ok" : "fail"}">${res.success ? "SUCESSO" : "FALHA"}</span>
    </div>
    <ul class="test-result-grid">
      <li><span>Operador</span><strong>${res.operatorName || "—"}</strong></li>
      <li><span>Atributo</span><strong>${res.characterAttributeName} ${res.characterAttributeValue}</strong></li>
      <li><span>Sistema da Nave</span><strong>${res.shipSystemLabel}${res.shipSystemValue ? " " + res.shipSystemValue : ""}</strong></li>
      <li><span>Bônus da Nave</span><strong>+${res.shipSystemBonus}</strong></li>
      <li><span>Modificador</span><strong>${sign(res.situationalModifier)}</strong></li>
      <li><span>Reserva</span><strong>${res.temporaryBonusPercent > 0 ? "+" + res.temporaryBonusPercent + "%" : "—"}</strong></li>
      <li><span>Penalidade Tripulação</span><strong>${res.crewPenaltyPercent > 0 ? "-" + res.crewPenaltyPercent + "%" : "0%"}</strong></li>
      <li><span>Valor-Alvo Final</span><strong>${res.finalTarget}</strong></li>
      <li><span>1d100</span><strong class="test-roll">${res.roll}</strong></li>
      <li><span>Resultado</span><strong>${res.grade}</strong></li>
    </ul>
  `;
  flashElement(box);
}

/* helpers de contexto do operador para os testes da aba de combate */
function operatorSituationalMod() { return Number(shipState.operator.modificador || 0); }
function operatorAppliesPenalty() { return shipState.operator.aplicarPenalidade !== false; }
function currentCrewPenaltyPercent() { return calculateCrewPenalty().penalty; }

/* runPilotingAction — executa um teste de pilotagem (Força/Mente + Manobrabilidade) */
function runPilotingAction(label) {
  const tempPct = consumeTempPercent("maneuver");
  const res = rollPilotingTest({
    label,
    pilotName: shipState.operator.nome,
    pilotForce: shipState.operator.forca,
    pilotMind: shipState.operator.mente,
    pilotingMode: shipState.operator.modoPilotagem,
    shipManeuverability: shipState.attributes.manobrabilidade,
    situationalModifier: operatorSituationalMod(),
    crewPenaltyPercent: currentCrewPenaltyPercent(),
    applyCrewPenalty: operatorAppliesPenalty(),
    temporaryBonusPercent: tempPct
  });
  renderTestResult(res);
  renderAll();
  return res;
}

/* runSystemTest — teste de sistema da nave: atributo escolhido (Maior/Força/Mente) + bônus do sistema */
function runSystemTest(label, systemName, systemValue) {
  const attr = getPilotingAttributeValue(shipState.operator.forca, shipState.operator.mente, shipState.operator.modoPilotagem);
  const res = rollShipPercentTest({
    label,
    operatorName: shipState.operator.nome,
    characterAttributeName: attr.attributeName,
    characterAttributeValue: attr.value,
    shipSystemName: systemName,
    shipSystemValue: systemValue,
    situationalModifier: operatorSituationalMod(),
    crewPenaltyPercent: currentCrewPenaltyPercent(),
    applyCrewPenalty: operatorAppliesPenalty(),
    temporaryBonusPercent: 0
  });
  renderTestResult(res);
  renderAll();
  return res;
}

/* --------------------------------------------------
   DANO / REPARO / ESCUDO
   -------------------------------------------------- */

/* applyDamage — dano atinge escudo (extra primeiro), depois integridade */
function applyDamage(amount) {  amount = Math.max(0, Math.floor(amount || 0));
  if (amount === 0) return;
  let restante = amount;
  const c = shipState.current;

  // escudo extra temporário absorve primeiro
  if (c.escudoExtra > 0) {
    const absorvido = Math.min(c.escudoExtra, restante);
    c.escudoExtra -= absorvido;
    restante -= absorvido;
  }
  // escudo normal
  if (restante > 0 && c.escudo > 0) {
    const absorvido = Math.min(c.escudo, restante);
    c.escudo -= absorvido;
    restante -= absorvido;
  }
  // integridade
  if (restante > 0) {
    c.integridade = Math.max(0, c.integridade - restante);
  }
  c.escudo = Math.max(0, c.escudo);
  addLog(`Dano de ${amount} aplicado. Escudo: ${c.escudo}, Integridade: ${c.integridade}.`, "dmg");
  if (c.escudo === 0) addLog("ALERTA SHD-00: escudos em 0.", "shield");
  const intMax = calculateDerivedStats().integridadeMax;
  if (c.integridade === 0) addLog("ALERTA HULL-00: Integridade chegou a 0. Nave incapacitada.", "danger");
  else if (intMax > 0 && c.integridade / intMax < 0.30) addLog("ALERTA HULL-CRIT: Integridade abaixo de 30%.", "warning");
  renderAll();
  // feedback visual: painéis piscam ao receber dano
  flashElement(document.getElementById("cbShFill"), "flash-blue");
  flashElement(document.getElementById("shieldFill"), "flash-blue");
  if (getIntegrityStatus().className === "danger") {
    flashElement(document.getElementById("cbIntFill"), "flash-danger");
  }
}

/* repairIntegrity — repara integridade sem ultrapassar o máximo */
function repairIntegrity(amount) {
  amount = Math.max(0, Math.floor(amount || 0));
  const max = calculateDerivedStats().integridadeMax;
  shipState.current.integridade = Math.min(max, shipState.current.integridade + amount);
  addLog(`Integridade reparada em ${amount}. Atual: ${shipState.current.integridade}/${max}.`);
  renderAll();
}

/* restoreShield — recarrega escudo sem ultrapassar o máximo */
function restoreShield(amount) {
  amount = Math.max(0, Math.floor(amount || 0));
  const max = calculateDerivedStats().escudoMax;
  shipState.current.escudo = Math.min(max, shipState.current.escudo + amount);
  addLog(`Escudo recarregado em ${amount}. Atual: ${shipState.current.escudo}/${max}.`);
  renderAll();
}

/* shutdownShieldsAndRecharge — desliga escudos por 1 rodada e recupera Energia% */
function shutdownShieldsAndRecharge() {
  const stats = calculateDerivedStats();
  const recuperado = Math.round(stats.escudoMax * (shipState.attributes.energia / 100));
  shipState.current.escudo = Math.min(stats.escudoMax, shipState.current.escudo + recuperado);
  addLog("Escudos desligados. A nave está vulnerável até o fim da rodada. (Custo: 2 Ações de Batalha)", "warn");
  addLog(`Escudos recuperaram ${recuperado} (${shipState.attributes.energia}% do máximo). Atual: ${shipState.current.escudo}/${stats.escudoMax}.`);
  toast("Escudos desligados por 1 rodada — nave vulnerável.", "warning");
  renderAll();
}

/* --------------------------------------------------
   RESERVAS DE SISTEMA
   -------------------------------------------------- */

/* spendSystemReserve — gasta 1 reserva e aplica/registra o efeito escolhido */
function spendSystemReserve(effect) {
  if (shipState.current.reservas <= 0) {
    toast("Sem Reservas de Sistema disponíveis.", "danger");
    addLog("Tentativa de gastar Reserva de Sistema sem reservas disponíveis.", "warn");
    return;
  }
  shipState.current.reservas -= 1;
  effect = effect || "Efeito de Reserva";
  let detail = "";
  const stats = calculateDerivedStats();

  switch (effect) {
    case "Reforçar Escudos": {
      const rec = Math.round(stats.escudoMax * (shipState.attributes.energia / 100));
      if (shipState.current.escudo >= stats.escudoMax) {
        shipState.current.escudoExtra += rec;
        detail = `Escudo já no máximo → +${rec} de Escudo Extra temporário.`;
      } else {
        const antes = shipState.current.escudo;
        shipState.current.escudo = Math.min(stats.escudoMax, shipState.current.escudo + rec);
        detail = `Recuperou ${shipState.current.escudo - antes} de escudo.`;
      }
      break;
    }
    case "Impulsionar Motores":
      shipState.temp.nextManeuverBonus = 20;
      detail = "+20% no Valor-Alvo do pr\u00f3ximo teste de pilotagem.";
      break;
    case "Alimentar Armas":
      shipState.temp.nextArmamentBonus = 20;
      detail = "+20% no Valor-Alvo do pr\u00f3ximo ataque com arma da nave.";
      break;
    case "Sobrecarregar Disparo":
      shipState.temp.nextDamageBonusDice = 2;
      detail = "Pr\u00f3ximo ataque causa +2 Dados de Dano.";
      break;
    case "Estabilizar Sistemas":
      shipState.temp.stabilized = true;
      detail = "Remove uma penalidade simples de Falha Ativa at\u00e9 o fim da rodada.";
      break;
    case "Preparar Salto":
      shipState.warp.requiredPrep = Math.max(1, shipState.warp.requiredPrep - 1);
      detail = `Prepara\u00e7\u00e3o de salto acelerada em 1 rodada (agora ${shipState.warp.requiredPrep}).`;
      break;
    default: detail = "";
  }
  addLog(`Reserva de Sistema usada: ${effect}. ${detail} (Restam ${shipState.current.reservas})`, "system");
  toast(`Reserva usada: ${effect}`, "success");
  renderAll();
  flashElement(document.getElementById("reserveFill"), "flash-pulse");
}

/* restoreSystemReserves — restaura reservas atuais ao máximo (manutenção) */
function restoreSystemReserves() {
  const max = calculateDerivedStats().reservasMax;
  shipState.current.reservas = max;
  addLog(`Reservas de Sistema restauradas por manutenção. Atual: ${max}/${max}.`);
  toast("Reservas restauradas.", "success");
  renderAll();
}

/* --------------------------------------------------
   DOBRA / HIPERESPAÇO
   -------------------------------------------------- */

/* prepareHyperjump — acumula progresso de preparação (até requiredPrep rodadas) */
function prepareHyperjump() {
  const req = shipState.warp.requiredPrep;
  if (shipState.warp.hiperdriveFuncional !== "Sim") {
    toast("Hiperdrive não funcional.", "danger");
    addLog("Tentativa de preparar salto com hiperdrive não funcional.", "warn");
    return;
  }
  if (shipState.warp.prepProgress >= req) {
    toast("Preparação completa. Salto pronto para ser executado.", "success");
    return;
  }
  shipState.warp.prepProgress = Math.min(req, shipState.warp.prepProgress + 1);
  if (shipState.warp.prepProgress >= req) addLog("Cálculo de salto completo. A nave está pronta para saltar.", "roll");
  else addLog(`Salto em preparação: ${shipState.warp.prepProgress}/${req} rodadas.`);
  renderAll();
}

/* executeNormalHyperjump — consome 1 carga, exige preparação completa */
function executeNormalHyperjump() {
  if (shipState.warp.hiperdriveFuncional !== "Sim") { toast("Hiperdrive não funcional.", "danger"); return; }
  if (shipState.warp.prepProgress < shipState.warp.requiredPrep) {
    toast(`Preparação incompleta (precisa de ${shipState.warp.requiredPrep} rodadas).`, "warning");
    addLog("O salto ainda não foi completamente calculado.", "warn");
    return;
  }
  if (shipState.current.cargasDobra < 1) {
    toast("Sem Cargas de Dobra.", "danger");
    addLog("Sem Cargas de Dobra suficientes.", "warn");
    return;
  }
  shipState.current.cargasDobra -= 1;
  shipState.warp.prepProgress = 0;
  shipState.warp.requiredPrep = 3; // restaura o custo padrão após o salto
  addLog(`Salto hiperespacial executado para "${shipState.warp.destino || "destino desconhecido"}". 1 Carga de Dobra consumida. Restam ${shipState.current.cargasDobra}.`, "hyperdrive");
  toast("Salto Normal executado.", "success");
  renderAll();
  flashElement(document.getElementById("tab-dobra").querySelector(".card-grid"), "flash-blue");
}

/* executeDesperateHyperjump — consome 2 cargas e registra risco */
function executeDesperateHyperjump() {
  if (shipState.current.cargasDobra < 2) {
    toast("Cargas de Dobra insuficientes para salto desesperado (precisa de 2).", "danger");
    addLog("Tentativa de Salto Desesperado sem cargas suficientes.", "warn");
    return;
  }
  shipState.current.cargasDobra -= 2;
  shipState.warp.prepProgress = 0;
  addLog(`SALTO DESESPERADO executado! Rota instável / sem cálculo completo. Consumiu 2 Cargas de Dobra. Restam ${shipState.current.cargasDobra}.`, "warn");
  toast("Salto desesperado! Risco elevado.", "warning");
  renderAll();
}

/* rechargeHyperjumpCharges — recarrega cargas usando 1 uso do núcleo atual */
function rechargeHyperjumpCharges() {
  if (shipState.warp.usosNucleo <= 0) {
    toast("Núcleo de Dobra esgotado. Troque o núcleo.", "danger");
    addLog("Recarga falhou: núcleo de dobra sem usos.", "warn");
    return;
  }
  const max = calculateDerivedStats().cargasMax;
  shipState.current.cargasDobra = max;
  shipState.warp.usosNucleo -= 1;
  addLog(`Cargas de Dobra recarregadas ao máximo (${max}). Usos restantes do núcleo: ${shipState.warp.usosNucleo}.`);
  if (shipState.warp.usosNucleo <= 0) addLog("Núcleo de Dobra esgotado. É necessário trocar o núcleo.", "warn");
  renderAll();
}

/* replaceWarpCore — troca o núcleo de dobra (consome 1 da reserva, reseta usos para 5) */
function replaceWarpCore() {
  if (shipState.warp.nucleos <= 0) {
    toast("Sem núcleos de dobra na reserva.", "danger");
    addLog("Troca de núcleo falhou: sem núcleos na reserva.", "warn");
    return;
  }
  shipState.warp.nucleos -= 1;
  shipState.warp.usosNucleo = 5;
  addLog(`Núcleo de Dobra trocado. Usos reiniciados para 5. Núcleos na reserva: ${shipState.warp.nucleos}.`);
  toast("Núcleo de Dobra trocado.", "success");
  renderAll();
}

/* --------------------------------------------------
   ARMAMENTOS (dinâmico)
   -------------------------------------------------- */

const WEAPON_RULES = {
  "Canhão Laser": "1 disparo por rodada.",
  "Canhão Giratório": "1d6 disparos por rodada, causando metade do dano por disparo.",
  "Míssil": "Teleguiado e causa dobro de dano em Integridade de naves.",
  "Torpedo": "Teleguiado e causa dobro de dano em Integridade de embarcações ou alvos grandes.",
  "Arma Iônica": "Causa dano dobrado em Escudos.",
  "Canhão Pesado": "Causa dano dobrado em Integridade e pode gerar Danos Graves.",
  "Arma Experimental": "Efeito especial definido pelo Mestre (use Observações)."
};

// ordem crescente de qualidade, usada para validar limites por Armamento
const WEAPON_QUALITY_ORDER = ["Comum", "Boa", "Ótima", "Rara", "Ilegal", "Experimental", "Única"];

/* addWeapon — adiciona um novo armamento ao estado */
function addWeapon() {
  shipState.weapons.push({
    id: "w" + Date.now() + Math.floor(Math.random() * 1000),
    nome: "", tipo: "Canhão Laser", qualidade: "Comum", danoBase: "",
    dadosDano: "1d6", alcance: "", arco: "Frontal", energiaConsumida: 0,
    estado: "Funcional", menteOperador: 0, bonusMira: 0, penalidade: 0,
    descricao: "", observacoes: ""
  });
  addLog("Novo armamento adicionado.");
  renderWeapons();
  renderArmamentInfo();
}

/* removeWeapon — remove armamento pelo id */
function removeWeapon(id) {
  shipState.weapons = shipState.weapons.filter(w => w.id !== id);
  addLog("Armamento removido.");
  renderWeapons();
  renderArmamentInfo();
}

/* renderWeapons — recria a lista visual de armamentos a partir do estado */
function renderWeapons() {
  const list = document.getElementById("weaponList");
  const tpl = document.getElementById("weaponTemplate");
  list.innerHTML = "";
  shipState.weapons.forEach(w => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.dataset.id = w.id;
    node.querySelector(".weapon-title").textContent = w.nome || "Novo Armamento";
    // popular campos
    node.querySelectorAll("[data-w]").forEach(inp => {
      const key = inp.dataset.w;
      inp.value = w[key];
      inp.addEventListener("input", () => {
        w[key] = inp.type === "number" ? Number(inp.value) : inp.value;
        if (key === "nome") node.querySelector(".weapon-title").textContent = w.nome || "Novo Armamento";
        if (key === "tipo") node.querySelector("[data-rule]").textContent = WEAPON_RULES[w.tipo] || "";
        saveSilent();
      });
    });
    node.querySelector("[data-rule]").textContent = WEAPON_RULES[w.tipo] || "";
    // botões
    node.querySelector("[data-remove]").addEventListener("click", () => removeWeapon(w.id));
    node.querySelector("[data-roll-attack]").addEventListener("click", () => {
      // bônus temporário "Alimentar Armas" (+20% no alvo) — consumido ao atacar
      const tempPct = consumeTempPercent("armament");
      const crew = calculateCrewPenalty();
      // bônus de mira e penalidade ativa da arma entram como modificador situacional
      const weaponMod = Number(w.bonusMira) - Number(w.penalidade);
      const res = rollWeaponAttack({
        weaponName: w.nome,
        operatorName: shipState.operator.nome,
        operatorMind: w.menteOperador,
        shipArmament: shipState.attributes.armamento,
        situationalModifier: weaponMod + Number(shipState.operator.modificador || 0),
        crewPenaltyPercent: crew.penalty,
        applyCrewPenalty: shipState.operator.aplicarPenalidade !== false,
        temporaryBonusPercent: tempPct
      });
      animateRollResult(node.querySelector("[data-weapon-result]"), formatWeaponResultLine(res));
      renderTestResult(res);
      renderAll();
    });
    node.querySelector("[data-roll-damage]").addEventListener("click", () => {
      let expr = w.dadosDano;
      let bonusNote = "";
      // bônus temporário "Sobrecarregar Disparo" (+2 dados do mesmo tipo)
      if (shipState.temp.nextDamageBonusDice > 0) {
        const m = String(expr).replace(/\s+/g, "").toLowerCase().match(/^(\d*)d(\d+)([+-]\d+)?$/);
        if (m) {
          const count = parseInt(m[1] || "1", 10) + shipState.temp.nextDamageBonusDice;
          expr = `${count}d${m[2]}${m[3] || ""}`;
          bonusNote = ` (+${shipState.temp.nextDamageBonusDice} dados de reserva)`;
        }
        shipState.temp.nextDamageBonusDice = 0;
        renderAll();
      }
      const res = rollDice(expr);
      const rule = WEAPON_RULES[w.tipo] ? ` | ${WEAPON_RULES[w.tipo]}` : "";
      const out = `DANO (${w.nome || "arma"}): ${expr}${bonusNote} → ${res.text}${rule}`;
      animateRollResult(node.querySelector("[data-weapon-result]"), out);
      addLog(out, "damage");
    });
    list.appendChild(node);
  });
}

/* renderArmamentInfo — atualiza contador e limites de armamento */
function renderArmamentInfo() {
  const lim = calculateWeaponLimit();
  document.getElementById("weaponLimitInfo").textContent = "Limite: " + lim.text;
  const count = shipState.weapons.length;
  const counter = document.getElementById("weaponCount");
  counter.textContent = `Instalados: ${count} / ${lim.limit === 99 ? "∞" : lim.limit}`;
  const alertBox = document.getElementById("weaponAlert");
  alertBox.innerHTML = "";
  if (lim.limit !== 99 && count > lim.limit) {
    counter.classList.add("over");
    alertBox.appendChild(makeAlert("danger", `ALERTA WPN-LIMIT: armamentos instalados acima do limite permitido (${count}/${lim.limit}).`));
  } else {
    counter.classList.remove("over");
  }
  // validação de qualidade: nenhuma arma pode exceder a qualidade máxima permitida
  if (lim.quality !== "Qualquer") {
    const maxIdx = WEAPON_QUALITY_ORDER.indexOf(lim.quality);
    shipState.weapons.forEach(w => {
      const idx = WEAPON_QUALITY_ORDER.indexOf(w.qualidade);
      if (idx > maxIdx) {
        alertBox.appendChild(makeAlert("warning",
          `ALERTA WPN-QUAL: "${w.nome || "Arma"}" tem qualidade ${w.qualidade}, acima do permitido (${lim.quality}).`));
      }
    });
  }
}

/* --------------------------------------------------
   MODIFICAÇÕES (dinâmico)
   -------------------------------------------------- */

/* addModification — adiciona nova modificação */
function addModification() {
  shipState.modifications.push({
    id: "m" + Date.now() + Math.floor(Math.random() * 1000),
    nome: "", tipo: "Arma", espacos: 1, custo: 0, legalidade: "Legal",
    estado: "Funcional", efeito: "", descricao: "", observacoes: ""
  });
  addLog("Nova modificação adicionada.");
  renderModifications();
}

/* removeModification — remove modificação pelo id */
function removeModification(id) {
  shipState.modifications = shipState.modifications.filter(m => m.id !== id);
  addLog("Modificação removida.");
  renderModifications();
}

/* sacrificeManeuverabilityForSlot — troca 10 de Manobrabilidade por +1 espaço */
function sacrificeManeuverabilityForSlot() {
  if (shipState.attributes.manobrabilidade - 10 < 10) {
    toast("ALERTA SEVERO: Manobrabilidade não pode cair abaixo de 10.", "danger");
    addLog("Tentativa de sacrificar Manobrabilidade abaixo do mínimo (10).", "warn");
    return;
  }
  shipState.attributes.manobrabilidade -= 10;
  shipState.extraModSlots += 1;
  addLog("A nave perdeu 10 de Manobrabilidade para acomodar uma modificação extra.", "warn");
  toast("+1 Espaço de Modificação (-10 Manobrabilidade).", "warning");
  renderAll();
}

/* renderModifications — recria a lista visual de modificações */
function renderModifications() {
  const list = document.getElementById("modList");
  const tpl = document.getElementById("modTemplate");
  list.innerHTML = "";
  shipState.modifications.forEach(m => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.dataset.id = m.id;
    node.querySelector(".mod-title").textContent = m.nome || "Nova Modificação";
    node.querySelectorAll("[data-m]").forEach(inp => {
      const key = inp.dataset.m;
      inp.value = m[key];
      inp.addEventListener("input", () => {
        m[key] = inp.type === "number" ? Number(inp.value) : inp.value;
        if (key === "nome") node.querySelector(".mod-title").textContent = m.nome || "Nova Modificação";
        if (key === "espacos") renderModInfo();
        saveSilent();
      });
    });
    node.querySelector("[data-remove]").addEventListener("click", () => removeModification(m.id));
    list.appendChild(node);
  });
  renderModInfo();
}

/* renderModInfo — atualiza contador de espaços de modificação */
function renderModInfo() {
  const total = calculateModificationSlots();
  const usados = shipState.modifications.reduce((s, m) => s + Number(m.espacos || 0), 0);
  document.getElementById("modSlotsInfo").textContent = `Espaços Usados: ${usados} / ${total}`;
  document.getElementById("modExtraInfo").textContent = `Extras: ${shipState.extraModSlots}`;
  const box = document.getElementById("modAlert");
  box.innerHTML = "";
  if (usados > total) {
    box.appendChild(makeAlert("danger", `ALERTA MOD-OVER: espaços de modificação excedidos (${usados}/${total}).`));
  }
}

/* --------------------------------------------------
   TRIPULAÇÃO (dinâmico)
   -------------------------------------------------- */

/* addCrewMember — adiciona novo tripulante */
function addCrewMember() {
  shipState.crew.push({
    id: "c" + Date.now() + Math.floor(Math.random() * 1000),
    nome: "", funcao: "Piloto", especie: "", especialidade: "",
    atributoPrincipal: "", bonus: "", estado: "Disponível", lealdade: "", descricao: ""
  });
  addLog("Novo tripulante adicionado.");
  renderCrew();
  renderAll();
}

/* removeCrewMember — remove tripulante pelo id */
function removeCrewMember(id) {
  shipState.crew = shipState.crew.filter(c => c.id !== id);
  addLog("Tripulante removido.");
  renderCrew();
  renderAll();
}

/* renderCrew — recria a lista visual de tripulantes */
function renderCrew() {
  const list = document.getElementById("crewList");
  const tpl = document.getElementById("crewTemplate");
  list.innerHTML = "";
  shipState.crew.forEach(c => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.dataset.id = c.id;
    node.querySelector(".crew-title").textContent = c.nome || "Novo Tripulante";
    node.querySelectorAll("[data-c]").forEach(inp => {
      const key = inp.dataset.c;
      inp.value = c[key];
      inp.addEventListener("input", () => {
        c[key] = inp.value;
        if (key === "nome") node.querySelector(".crew-title").textContent = c.nome || "Novo Tripulante";
        if (key === "funcao") renderCrewRoleWarn();
        saveSilent();
      });
    });
    node.querySelector("[data-remove]").addEventListener("click", () => removeCrewMember(c.id));
    list.appendChild(node);
  });
  renderCrewRoleWarn();
}

/* renderCrewRoleWarn — avisa se faltam funções essenciais */
function renderCrewRoleWarn() {
  const essenciais = ["Piloto", "Copiloto", "Mecânico", "Artilheiro", "Navegador"];
  const presentes = new Set(shipState.crew.map(c => c.funcao));
  const faltando = essenciais.filter(f => !presentes.has(f));
  const box = document.getElementById("crewRoleWarn");
  box.innerHTML = "";
  if (faltando.length) {
    box.appendChild(makeAlert("warning", "ALERTA CRW-ROLE: funções essenciais ausentes — " + faltando.join(", ") + "."));
  }
}

/* --------------------------------------------------
   LOG
   -------------------------------------------------- */

/* addLog — registra mensagem com horário no log */
function addLog(message, type) {
  const now = new Date();
  const time = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  shipState.logs.unshift({ time, message, type: type || "" });
  if (shipState.logs.length > 200) shipState.logs.pop();
  renderLog();
  saveSilent();
}

/* clearLog — limpa o log */
function clearLog() {
  shipState.logs = [];
  renderLog();
  saveSilent();
}

/* getLogCode — retorna o código curto fixo correspondente ao tipo do log */
function getLogCode(type) {
  const map = {
    "": "SYS", system: "SYS",
    combat: "CBT", cbt: "CBT",
    warning: "WRN", warn: "WRN",
    danger: "DNG",
    success: "OK", ok: "OK",
    roll: "ROL",
    hyperdrive: "DRV", drv: "DRV",
    repair: "RPR", rpr: "RPR",
    weapon: "WPN", wpn: "WPN",
    crew: "CRW", crw: "CRW",
    modification: "MOD", mod: "MOD",
    shield: "SHD", shd: "SHD",
    damage: "DMG", dmg: "DMG"
  };
  return map[type] || "SYS";
}

/* renderLog — desenha o log de combate/sistema como console técnico */
function renderLog() {
  const box = document.getElementById("combatLog");
  if (!box) return;
  box.innerHTML = "";
  shipState.logs.forEach(l => {
    const div = document.createElement("div");
    div.className = "log-line " + (l.type || "");
    div.innerHTML = `<span class="log-time">[${l.time}]</span><span class="log-code">[${getLogCode(l.type)}]</span> ${escapeHtml(l.message)}`;
    box.appendChild(div);
  });
}

/* --------------------------------------------------
   PERSISTÊNCIA (LocalStorage / JSON)
   -------------------------------------------------- */

/* saveShip — salva a nave no LocalStorage com aviso */
function saveShip() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(shipState));
  toast("Registro salvo.", "success");
  addLog("Registro salvo (LocalStorage).", "system");
}

/* saveSilent — salva sem aviso (usado em edições automáticas) */
function saveSilent() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(shipState));
}

/* loadShip — carrega a nave do LocalStorage */
function loadShip() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) { toast("Nenhuma nave salva encontrada.", "warning"); return; }
  try {
    shipState = mergeState(createDefaultState(), JSON.parse(raw));
    bindAllToState();
    renderAll();
    toast("Nave carregada.", "success");
    addLog("Nave carregada do navegador.");
  } catch (e) {
    toast("Erro ao carregar nave.", "danger");
  }
}

/* resetShip — restaura a nave para os valores padrão */
function resetShip() {
  if (!confirm("Resetar a nave para os valores padrão? Esta ação não pode ser desfeita.")) return;
  shipState = createDefaultState();
  recalcCurrentToMax();
  bindAllToState();
  renderAll();
  toast("Nave resetada.", "warning");
}

/* exportShipJSON — exporta a nave como arquivo JSON */
function exportShipJSON() {
  const blob = new Blob([JSON.stringify(shipState, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const nome = (shipState.identity.nome || "nave").replace(/[^\w\-]+/g, "_");
  a.href = url;
  a.download = `${nome}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("Arquivo de nave exportado.", "success");
}

/* importShipJSON — importa a nave de um arquivo JSON */
function importShipJSON(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      shipState = mergeState(createDefaultState(), JSON.parse(e.target.result));
      bindAllToState();
      renderAll();
      toast("Arquivo de nave importado.", "success");
      addLog("Nave importada de arquivo JSON.", "system");
    } catch (err) {
      toast("Arquivo JSON inválido.", "danger");
    }
  };
  reader.readAsText(file);
}

/* mergeState — funde estado padrão com dados carregados (evita campos faltando) */
function mergeState(base, loaded) {
  const out = JSON.parse(JSON.stringify(base));
  for (const key in loaded) {
    if (Array.isArray(loaded[key])) out[key] = loaded[key];
    else if (loaded[key] && typeof loaded[key] === "object") out[key] = Object.assign(out[key] || {}, loaded[key]);
    else out[key] = loaded[key];
  }
  return out;
}

/* --------------------------------------------------
   RESUMO FINAL
   -------------------------------------------------- */

/* generateShipSummary — gera o relatório técnico de hangar (apenas dados preenchidos) */
function generateShipSummary() {
  const s = shipState;
  const d = calculateDerivedStats();
  const cp = calculateCrewPenalty();
  const dash = (v) => (v === "" || v === null || v === undefined ? "—" : v);

  const armas = s.weapons.length
    ? s.weapons.map(w => `- ${w.nome || "Arma"} (${w.tipo}, ${w.qualidade}) Dano: ${w.dadosDano || w.danoBase || "—"} [${w.estado}]`).join("\n")
    : "- Nenhum armamento cadastrado pelo usuário.";
  const mods = s.modifications.length
    ? s.modifications.map(m => `- ${m.nome || "Modificação"} (${m.tipo}, ${m.legalidade}) Espaços: ${m.espacos} [${m.estado}]`).join("\n")
    : "- Nenhuma modificação cadastrada pelo usuário.";
  const trip = s.crew.length
    ? s.crew.map(c => `- ${c.nome || "Tripulante"} (${c.funcao}) [${c.estado}]`).join("\n")
    : "- Nenhum tripulante cadastrado pelo usuário.";
  const hist = s.history.historia ? s.history.historia : "Nenhum histórico preenchido pelo usuário.";

  return (
`[HANGAR LOCAL / REGISTRO MANUAL]

NAVE: ${dash(s.identity.nome)}
MODELO: ${dash(s.identity.modelo)}
CLASSE: ${dash(s.identity.classe)}
DONO: ${dash(s.identity.dono)}
TRANSPONDER: ${dash(s.identity.registro)}
STATUS LEGAL: ${dash(s.identity.statusLegal)}
ESTADO GERAL: ${dash(s.identity.estadoGeral)}

[ATRIBUTOS PRINCIPAIS]
ARMAMENTO: ${s.attributes.armamento}
INTEGRIDADE: ${s.attributes.integridade}
ENERGIA: ${s.attributes.energia}
MANOBRABILIDADE: ${s.attributes.manobrabilidade}

[DEFESA]
INTEGRIDADE: ${s.current.integridade}/${d.integridadeMax}
ESCUDOS: ${s.current.escudo}/${d.escudoMax}
ESCUDO EXTRA: ${s.current.escudoExtra}

[SISTEMAS]
RESERVAS: ${s.current.reservas}/${d.reservasMax}
CARGAS DE DOBRA: ${s.current.cargasDobra}/${d.cargasMax}
NÚCLEOS DE DOBRA: ${s.warp.nucleos}
USOS DO NÚCLEO ATUAL: ${s.warp.usosNucleo}

[OPERAÇÃO]
TRIPULAÇÃO IDEAL: ${cp.crewIdeal}
TRIPULAÇÃO ATIVA: ${cp.atual}
PENALIDADE: -${cp.penalty}%

[ARMAMENTOS INSTALADOS]
${armas}

[MODIFICAÇÕES INSTALADAS]
${mods}

[TRIPULAÇÃO]
${trip}

[HISTÓRICO MANUAL]
${hist}`
  );
}

/* copyShipSummary — copia o relatório de hangar para a área de transferência */
function copyShipSummary() {
  const text = generateShipSummary();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => toast("Relatório de hangar copiado.", "success"),
      () => fallbackCopy(text)
    );
  } else {
    fallbackCopy(text);
  }
}
function fallbackCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); toast("Resumo copiado.", "success"); }
  catch (e) { toast("Não foi possível copiar.", "danger"); }
  document.body.removeChild(ta);
}

/* --------------------------------------------------
   NAVEGAÇÃO POR ABAS
   -------------------------------------------------- */

/* switchTab — mostra apenas o conteúdo da aba selecionada */
function switchTab(tabId) {
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".tab-button").forEach(b => b.classList.remove("active"));
  const panel = document.getElementById("tab-" + tabId);
  const btn = document.querySelector(`.tab-button[data-tab="${tabId}"]`);
  if (panel) panel.classList.add("active");
  if (btn) btn.classList.add("active");
  shipState.ui.activeTab = tabId;
  playClickSound();
  saveSilent();
  if (window.innerWidth <= 720) window.scrollTo({ top: 0, behavior: "smooth" });
}

/* --------------------------------------------------
   RENDERIZAÇÃO GERAL
   -------------------------------------------------- */

/* renderAll — recalcula e atualiza toda a interface */
function renderAll() {
  const a = shipState.attributes;
  const cp = calculateCreationPoints();
  const d = calculateDerivedStats();
  const crewP = calculateCrewPenalty();

  // garantir que recursos atuais nunca ultrapassem os máximos recalculados
  shipState.current.integridade = Math.min(shipState.current.integridade, d.integridadeMax);
  shipState.current.escudo = Math.min(shipState.current.escudo, d.escudoMax);
  shipState.current.reservas = Math.min(shipState.current.reservas, d.reservasMax);
  shipState.current.cargasDobra = Math.min(shipState.current.cargasDobra, d.cargasMax);

  // ----- ABA 1 RESUMO -----
  setText("sumArmamento", a.armamento);
  setText("sumIntegridade", a.integridade);
  setText("sumEnergia", a.energia);
  setText("sumManobra", a.manobrabilidade);

  // ----- ABA 3 PONTOS -----
  setText("ptBase", cp.base);
  setText("ptBonus", cp.bonus);
  setText("ptTotal", cp.total);
  setText("ptUsados", cp.usados);
  setText("ptRestantes", cp.restantes);
  renderPointsBar(cp);
  renderPointsAlerts(cp);

  // ----- ABA 4 ATRIBUTOS -----
  setText("attrArmamento", a.armamento);
  setText("attrIntegridade", a.integridade);
  setText("attrEnergia", a.energia);
  setText("attrManobra", a.manobrabilidade);
  setText("attrIntMax", d.integridadeMax);
  setText("attrModSlots", d.modSlots);
  setText("attrEscMax", d.escudoMax);
  setText("attrReservas", d.reservasMax);
  setText("attrCargas", d.cargasMax);
  setText("attrCrew", d.crewIdeal);

  // ----- ABA 5 DERIVADAS -----
  setText("dIntMax", d.integridadeMax);
  setText("dEscMax", d.escudoMax);
  setText("dReservas", d.reservasMax);
  setText("dCargas", d.cargasMax);
  setText("dModSlots", d.modSlots);
  setText("dCrew", d.crewIdeal);
  setText("dCrewDesc", d.crewDesc);
  setText("dPenalty", crewP.penalty + "%");

  // ----- ABA 6 ARMAMENTOS info -----
  renderArmamentInfo();

  // ----- ABA 7 ESCUDOS E ENERGIA -----
  setText("seEnergia", a.energia);
  setText("seEscMax", d.escudoMax);
  setText("seReservasMax", d.reservasMax);
  setText("seShieldCur", shipState.current.escudo);
  setText("seShieldMax", d.escudoMax);
  setText("seReserveCur", shipState.current.reservas);
  setText("seReserveMax", d.reservasMax);
  renderShieldBar("shieldFill", "seShieldState", shipState.current.escudo, d.escudoMax);
  renderFill("reserveFill", shipState.current.reservas, d.reservasMax);

  // ----- ABA 8 RESERVAS -----
  setText("resCur", shipState.current.reservas);
  setText("resMax", d.reservasMax);

  // ----- ABA 9 DOBRA -----
  setText("warpMax", d.cargasMax);
  setText("warpCur", shipState.current.cargasDobra);
  setText("coreUses", shipState.warp.usosNucleo);
  setText("jumpPrep", shipState.warp.prepProgress + " / " + shipState.warp.requiredPrep);

  // ----- ABA 10 MODIFICAÇÕES -----
  renderModInfo();

  // ----- ABA 11 TRIPULAÇÃO -----
  setText("crewIdeal", crewP.crewIdeal);
  setText("crewCurrent", crewP.atual);
  setText("crewMissing", crewP.faltando);
  setText("crewPenalty", crewP.penalty + "%");

  // ----- ABA 12 COMBATE -----
  setText("cbIntCur", shipState.current.integridade);
  setText("cbIntMax", d.integridadeMax);
  setText("cbShCur", shipState.current.escudo);
  setText("cbShMax", d.escudoMax);
  setText("cbShExtra", shipState.current.escudoExtra);
  setText("cbArm", a.armamento);
  setText("cbEne", a.energia);
  setText("cbMan", a.manobrabilidade);
  setText("cbRes", shipState.current.reservas);
  setText("cbWarp", shipState.current.cargasDobra);
  setText("cbPen", crewP.penalty + "%");
  renderIntegrityBar("cbIntFill", "cbIntState", shipState.current.integridade, d.integridadeMax);
  renderShieldBar("cbShFill", "cbShState", shipState.current.escudo, d.escudoMax);
  renderTempFlags();

  // ----- ABA 14 RESUMO FINAL -----
  const fs = document.getElementById("finalSummary");
  if (fs) fs.textContent = generateShipSummary();

  // sincronizar inputs de atributos (caso alterados por código)
  document.querySelectorAll("[data-attr]").forEach(inp => {
    const v = shipState.attributes[inp.dataset.attr];
    if (Number(inp.value) !== v) inp.value = v;
  });

  saveSilent();
}

/* renderPointsBar — barra de pontos restantes com cor por estado */
function renderPointsBar(cp) {
  const fill = document.getElementById("pointsFill");
  const label = document.getElementById("pointsFillLabel");
  const pct = Math.max(0, Math.min(100, (cp.usados / cp.total) * 100));
  fill.style.width = pct + "%";
  fill.className = "progress-fill";
  if (cp.restantes < 0) { fill.classList.add("danger"); label.textContent = `Excedido em ${Math.abs(cp.restantes)} pontos`; }
  else if (cp.restantes === 0) { fill.classList.add("success"); label.textContent = "Distribuição completa"; }
  else { fill.classList.add("yellow"); label.textContent = `${cp.restantes} pontos restantes`; }
}

/* renderPointsAlerts — alertas de validade da criação */
function renderPointsAlerts(cp) {
  const box = document.getElementById("pointsAlerts");
  box.innerHTML = "";
  const a = shipState.attributes;
  if (cp.restantes < 0) box.appendChild(makeAlert("danger", `ALERTA PTS-OVER: distribuição excede os Pontos de Nave disponíveis em ${Math.abs(cp.restantes)}.`));
  ["armamento", "integridade", "energia", "manobrabilidade"].forEach(k => {
    if (a[k] < 10) box.appendChild(makeAlert("danger", `ALERTA ATR-MIN: ${cap(k)} não pode começar abaixo de 10.`));
    if (a[k] > 70 && a[k] <= 100) box.appendChild(makeAlert("warning", `ALERTA ATR-LIMIT: ${cap(k)} acima do limite inicial de criação (70).`));
    if (a[k] > 100) box.appendChild(makeAlert("danger", `ALERTA ATR-MAX: ${cap(k)} não pode ultrapassar 100.`));
  });
  if (cp.restantes === 0 && a.armamento >= 10 && a.integridade >= 10 && a.energia >= 10 && a.manobrabilidade >= 10)
    box.appendChild(makeAlert("success", "PTS-OK: distribuição de pontos completa e válida."));
}

/* renderShieldBar — barra + estado do escudo */
function renderShieldBar(fillId, stateId, cur, max) {
  renderFill(fillId, cur, max, true);
  const pct = max > 0 ? (cur / max) * 100 : 0;
  const badge = document.getElementById(stateId);
  if (!badge) return;
  badge.className = "badge";
  if (cur <= 0) { badge.classList.add("collapsed"); badge.textContent = "Colapsado"; }
  else if (pct < 30) { badge.classList.add("failing"); badge.textContent = "Falhando"; }
  else if (pct <= 70) { badge.classList.add("unstable"); badge.textContent = "Instável"; }
  else { badge.classList.add("stable"); badge.textContent = "Estável"; }
}

/* renderIntegrityBar — barra + estado da integridade */
function renderIntegrityBar(fillId, stateId, cur, max) {
  renderFill(fillId, cur, max);
  const fill = document.getElementById(fillId);
  const pct = max > 0 ? (cur / max) * 100 : 0;
  fill.className = "progress-fill";
  const badge = document.getElementById(stateId);
  badge.className = "badge";
  if (cur <= 0) { fill.classList.add("danger"); badge.classList.add("collapsed"); badge.textContent = "Incapacitada"; }
  else if (pct < 30) { fill.classList.add("danger"); badge.classList.add("failing"); badge.textContent = "Crítica"; }
  else if (pct <= 70) { fill.classList.add("warning"); badge.classList.add("unstable"); badge.textContent = "Danificada"; }
  else { fill.classList.add("success"); badge.classList.add("stable"); badge.textContent = "Estável"; }
}

/* renderFill — preenche uma barra de progresso pela proporção cur/max */
function renderFill(fillId, cur, max, blue) {
  const fill = document.getElementById(fillId);
  if (!fill) return;
  const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  fill.style.width = pct + "%";
}

/* renderTempFlags — mostra os bônus temporários de reserva ativos no combate */
function renderTempFlags() {
  const box = document.getElementById("cbTempFlags");
  if (!box) return;
  box.innerHTML = "";
  const t = shipState.temp;
  if (t.nextManeuverBonus) box.appendChild(makeAlert("success", `Ativo: +${t.nextManeuverBonus}% no Valor-Alvo do próximo teste de pilotagem.`));
  if (t.nextArmamentBonus) box.appendChild(makeAlert("success", `Ativo: +${t.nextArmamentBonus}% no Valor-Alvo do próximo ataque com arma da nave.`));
  if (t.nextDamageBonusDice) box.appendChild(makeAlert("success", `Ativo: +${t.nextDamageBonusDice} Dados de Dano no próximo ataque.`));
  if (t.stabilized) box.appendChild(makeAlert("warning", "Sistemas estabilizados: uma penalidade simples será removida nesta rodada."));
}

/* --------------------------------------------------
   HELPERS DE UI
   -------------------------------------------------- */
function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
function makeAlert(type, msg) {
  const div = document.createElement("div");
  div.className = "alert " + type;
  div.textContent = msg;
  return div;
}
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let toastTimer = null;
function toast(msg, type) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = "toast show " + (type || "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = "toast " + (type || ""); }, 2800);
  // som opcional de feedback (apenas se habilitado)
  if (type === "danger") playErrorSound();
  else if (type === "success") playSuccessSound();
  else if (type === "warning") playAlertSound();
}

/* showToast — alias semântico exigido pela interface (tipos: success, warning, danger, system) */
function showToast(message, type) {
  toast(message, type || "system");
}

/* --------------------------------------------------
   IMERSÃO DE INTERFACE (sem geração de conteúdo)
   Apenas apresentação, estados objetivos e feedback.
   -------------------------------------------------- */

/* updateTerminalClock — atualiza o relógio do terminal (somente hora local) */
function updateTerminalClock() {
  const el = document.getElementById("terminalClock");
  if (el) el.textContent = new Date().toLocaleTimeString("pt-BR");
}

/* ----- MODOS DE INTERFACE (apenas visuais) ----- */

/* applyUiModes — reflete os modos ativos no <body> e botões */
function applyUiModes() {
  document.body.classList.toggle("combat-mode", shipState.ui.combatMode);
  document.body.classList.toggle("workshop-mode", shipState.ui.workshopMode);
  document.body.classList.toggle("blackmarket-mode", shipState.ui.blackMarketMode);
  document.body.classList.toggle("lite-mode", shipState.ui.liteMode);

  setModeButton("combat", shipState.ui.combatMode);
  setModeButton("workshop", shipState.ui.workshopMode);
  setModeButton("blackmarket", shipState.ui.blackMarketMode);

  const sndBtn = document.getElementById("soundToggleBtn");
  if (sndBtn) {
    sndBtn.textContent = "Som de Terminal: " + (shipState.ui.soundEnabled ? "ON" : "OFF");
    sndBtn.classList.toggle("active", shipState.ui.soundEnabled);
    sndBtn.setAttribute("aria-pressed", String(shipState.ui.soundEnabled));
  }

  const liteBtn = document.getElementById("liteToggleBtn");
  if (liteBtn) {
    liteBtn.textContent = "Modo Leve: " + (shipState.ui.liteMode ? "ON" : "OFF");
    liteBtn.classList.toggle("active", shipState.ui.liteMode);
    liteBtn.setAttribute("aria-pressed", String(shipState.ui.liteMode));
  }

  const banner = document.getElementById("modeBanner");
  if (banner) {
    if (shipState.ui.combatMode) banner.textContent = "PROTOCOLO VISUAL DE COMBATE ATIVO.";
    else if (shipState.ui.workshopMode) banner.textContent = "MODO OFICINA ATIVO — ACESSO LOCAL.";
    else if (shipState.ui.blackMarketMode) banner.textContent = "REGISTRO CLANDESTINO — ACESSO LOCAL NÃO CERTIFICADO.";
    else banner.textContent = "";
  }
  renderBlackMarketWarnings();
}

function setModeButton(mode, active) {
  const btn = document.querySelector(`.mode-toggle[data-mode="${mode}"]`);
  if (!btn) return;
  btn.classList.toggle("active", active);
  btn.setAttribute("aria-pressed", String(active));
  if (mode === "combat") btn.textContent = active ? "Modo Combate: ATIVO" : "Ativar Modo Combate";
  if (mode === "workshop") btn.textContent = active ? "Modo Oficina: ATIVO" : "Modo Oficina";
  if (mode === "blackmarket") btn.textContent = active ? "Registro Clandestino: ATIVO" : "Registro Clandestino";
}

/* toggleCombatMode — alterna o modo combate (exclui Oficina) */
function toggleCombatMode() {
  shipState.ui.combatMode = !shipState.ui.combatMode;
  if (shipState.ui.combatMode) shipState.ui.workshopMode = false;
  addLog(shipState.ui.combatMode ? "Modo Terminal de Combate ativado." : "Modo Terminal de Combate desativado.", "system");
  applyUiModes();
  saveSilent();
}

/* toggleWorkshopMode — alterna o modo oficina (exclui Combate) */
function toggleWorkshopMode() {
  shipState.ui.workshopMode = !shipState.ui.workshopMode;
  if (shipState.ui.workshopMode) shipState.ui.combatMode = false;
  addLog(shipState.ui.workshopMode ? "Modo Oficina ativado." : "Modo Oficina desativado.", "system");
  applyUiModes();
  saveSilent();
}

/* toggleBlackMarketMode — alterna o modo registro clandestino */
function toggleBlackMarketMode() {
  shipState.ui.blackMarketMode = !shipState.ui.blackMarketMode;
  addLog(shipState.ui.blackMarketMode ? "Modo Registro Clandestino ativado." : "Modo Registro Clandestino desativado.", "system");
  applyUiModes();
  saveSilent();
}

/* renderBlackMarketWarnings — avisos fixos/genéricos do modo clandestino (sem dados) */
function renderBlackMarketWarnings() {
  const panel = document.getElementById("tab-identidade");
  if (!panel) return;
  let box = panel.querySelector(".blackmarket-warns");
  if (!shipState.ui.blackMarketMode) {
    if (box) box.remove();
    return;
  }
  if (!box) {
    box = document.createElement("div");
    box.className = "blackmarket-warns";
    box.innerHTML =
      "<div>ACESSO LOCAL NÃO CERTIFICADO.</div>" +
      "<div>VERIFIQUE TRANSPONDER MANUALMENTE.</div>" +
      "<div>MODIFICAÇÕES DEVEM SER DECLARADAS PELO USUÁRIO.</div>" +
      "<div>LEGALIDADE BASEADA APENAS NOS CAMPOS PREENCHIDOS.</div>";
    const title = panel.querySelector(".section-title");
    title.insertAdjacentElement("afterend", box);
  }
}

/* ----- SOM DE TERMINAL (Web Audio API, sem arquivos externos) ----- */
let audioCtx = null;
function getAudioCtx() {
  if (!shipState.ui.soundEnabled) return null;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  } catch (e) {
    return null; // navegador bloqueou áudio: não gerar erro
  }
}

/* playBeep — toca um bip curto e discreto */
function playBeep(freq, durationMs, typeWave) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = typeWave || "square";
    osc.frequency.value = freq;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    osc.start(now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.stop(now + durationMs / 1000);
  } catch (e) { /* ignora falhas de áudio */ }
}
function playClickSound()   { playBeep(420, 60, "square"); }
function playSuccessSound()  { playBeep(660, 90, "triangle"); }
function playAlertSound()    { playBeep(300, 140, "sawtooth"); }
function playErrorSound()    { playBeep(160, 180, "sawtooth"); }
function playRollSound()     { playBeep(520, 70, "square"); }

/* toggleLiteMode — liga/desliga o Modo Leve (desativa efeitos visuais pesados) */
function toggleLiteMode() {
  shipState.ui.liteMode = !shipState.ui.liteMode;
  applyUiModes();
  addLog(shipState.ui.liteMode ? "Modo Leve ativado — efeitos visuais reduzidos." : "Modo Leve desativado.", "system");
  saveSilent();
}

/* toggleTerminalSound — liga/desliga sons de interface */
function toggleTerminalSound() {
  shipState.ui.soundEnabled = !shipState.ui.soundEnabled;
  applyUiModes();
  if (shipState.ui.soundEnabled) { getAudioCtx(); playClickSound(); }
  addLog(shipState.ui.soundEnabled ? "Som de terminal ativado." : "Som de terminal desativado.", "system");
  saveSilent();
}

/* ----- ESTADOS VISUAIS OBJETIVOS (derivados só dos números) ----- */

function getIntegrityStatus() {
  const max = calculateDerivedStats().integridadeMax;
  const cur = shipState.current.integridade;
  const pct = max > 0 ? (cur / max) * 100 : 0;
  if (cur <= 0) return { label: "INCAPACITADA", className: "danger", description: "Integridade atual em 0." };
  if (pct < 30) return { label: "CRÍTICA", className: "danger", description: "Integridade abaixo de 30%." };
  if (pct <= 70) return { label: "DANIFICADA", className: "warning", description: "Integridade entre 30% e 70%." };
  return { label: "ESTÁVEL", className: "stable", description: "Integridade acima de 70%." };
}

function getShieldStatus() {
  const max = calculateDerivedStats().escudoMax;
  const cur = shipState.current.escudo;
  const pct = max > 0 ? (cur / max) * 100 : 0;
  if (cur <= 0) return { label: "COLAPSADOS", className: "danger", description: "Escudos em 0." };
  if (pct < 30) return { label: "FALHANDO", className: "danger", description: "Escudos abaixo de 30%." };
  if (pct <= 70) return { label: "OSCILANDO", className: "warning", description: "Escudos entre 30% e 70%." };
  return { label: "NOMINAIS", className: "stable", description: "Escudos acima de 70%." };
}

function getEnergyStatus() {
  const e = shipState.attributes.energia;
  if (e <= 0) return { label: "SEM ENERGIA", className: "danger", description: "Energia em 0." };
  if (e < 30) return { label: "BAIXA", className: "warning", description: "Energia abaixo de 30." };
  if (e < 70) return { label: "ESTÁVEL", className: "stable", description: "Energia entre 30 e 69." };
  return { label: "ALTA", className: "stable", description: "Energia 70 ou mais." };
}

function getHyperdriveStatus() {
  if (shipState.warp.hiperdriveFuncional !== "Sim") return { label: "INOPERANTE", className: "danger", description: "Hiperdrive não funcional." };
  if (shipState.current.cargasDobra <= 0) return { label: "SEM CARGAS", className: "warning", description: "Cargas de Dobra esgotadas." };
  return { label: "PRONTO", className: "stable", description: "Cargas de Dobra disponíveis." };
}

function getCrewStatus() {
  const cp = calculateCrewPenalty();
  if (cp.faltando <= 0) return { label: "COMPLETA", className: "stable", description: "Tripulação ativa atende ao ideal." };
  return { label: "INSUFICIENTE", className: "warning", description: `Faltam ${cp.faltando} tripulante(s). Penalidade -${cp.penalty}%.` };
}

function getModificationStatus() {
  const total = calculateModificationSlots();
  const usados = shipState.modifications.reduce((s, m) => s + Number(m.espacos || 0), 0);
  if (usados > total) return { label: "EXCEDIDAS", className: "danger", description: `Espaços usados ${usados}/${total}.` };
  return { label: "DENTRO DO LIMITE", className: "stable", description: `Espaços usados ${usados}/${total}.` };
}

function getWeaponStatus() {
  const lim = calculateWeaponLimit();
  const count = shipState.weapons.length;
  if (lim.limit !== 99 && count > lim.limit) return { label: "ACIMA DO LIMITE", className: "danger", description: `Instalados ${count}/${lim.limit}.` };
  return { label: "DENTRO DO LIMITE", className: "stable", description: `Instalados ${count}/${lim.limit === 99 ? "∞" : lim.limit}.` };
}

/* ----- FEEDBACK VISUAL ----- */

/* flashElement — aplica uma classe de animação curta e a remove ao final */
function flashElement(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth; // reinicia a animação
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 600);
}

/* animateRollResult — anima brevemente um resultado de rolagem antes de fixá-lo */
function animateRollResult(element, finalResult) {
  if (!element) return;
  playRollSound();
  let ticks = 0;
  element.classList.add("rolling");
  const timer = setInterval(() => {
    element.textContent = "ROLANDO... " + (Math.floor(Math.random() * 20) + 1);
    ticks++;
    if (ticks >= 6) {
      clearInterval(timer);
      element.textContent = finalResult;
      element.classList.remove("rolling");
      void element.offsetWidth;
      element.classList.add("rolling");
      setTimeout(() => element.classList.remove("rolling"), 500);
    }
  }, 55);
}

/* recalcCurrentToMax — define recursos atuais para os máximos */
function recalcCurrentToMax() {
  const d = calculateDerivedStats();
  shipState.current.integridade = d.integridadeMax;
  shipState.current.escudo = d.escudoMax;
  shipState.current.escudoExtra = 0;
  shipState.current.reservas = d.reservasMax;
  shipState.current.cargasDobra = d.cargasMax;
}

/* --------------------------------------------------
   BIND DE CAMPOS ESTÁTICOS AO ESTADO
   -------------------------------------------------- */

/* bindAllToState — popula todos os inputs [data-field] e atributos a partir do estado */
function bindAllToState() {
  document.querySelectorAll("[data-field]").forEach(inp => {
    const val = getByPath(shipState, inp.dataset.field);
    if (val !== undefined && val !== null) inp.value = val;
  });
  document.querySelectorAll("[data-attr]").forEach(inp => {
    inp.value = shipState.attributes[inp.dataset.attr];
  });
  document.getElementById("pilotToggle").checked = shipState.creation.hasPilot;
  const crewPenaltyChk = document.getElementById("cbApplyCrewPenalty");
  if (crewPenaltyChk) crewPenaltyChk.checked = shipState.operator.aplicarPenalidade !== false;
  renderWeapons();
  renderModifications();
  renderCrew();
  renderLog();
}

/* --------------------------------------------------
   INICIALIZAÇÃO E LISTENERS
   -------------------------------------------------- */

/* initApp — inicializa a aplicação, listeners e estado inicial */
function initApp() {
  // Tentar carregar nave salva automaticamente
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try { shipState = mergeState(createDefaultState(), JSON.parse(raw)); }
    catch (e) { shipState = createDefaultState(); recalcCurrentToMax(); }
  } else {
    recalcCurrentToMax();
  }

  // ---- Navegação de abas ----
  document.getElementById("tabNav").addEventListener("click", e => {
    const btn = e.target.closest(".tab-button");
    if (btn) switchTab(btn.dataset.tab);
  });

  // ---- Botões da topbar ----
  document.querySelector(".topbar-actions").addEventListener("click", e => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "save") saveShip();
    if (action === "load") loadShip();
    if (action === "export") exportShipJSON();
    if (action === "import") document.getElementById("importFile").click();
    if (action === "reset") resetShip();
  });
  document.getElementById("importFile").addEventListener("change", e => {
    importShipJSON(e.target.files[0]);
    e.target.value = "";
  });

  // ---- Barra de modos de interface (apenas visual) ----
  document.getElementById("modeBar").addEventListener("click", e => {
    const btn = e.target.closest(".mode-toggle");
    if (!btn) return;
    playClickSound();
    const mode = btn.dataset.mode;
    if (mode === "combat") toggleCombatMode();
    else if (mode === "workshop") toggleWorkshopMode();
    else if (mode === "blackmarket") toggleBlackMarketMode();
    else if (mode === "sound") toggleTerminalSound();
    else if (mode === "lite") toggleLiteMode();
  });

  // ---- Pausar animações de fundo quando a aba não está visível ----
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("bg-paused", document.hidden);
  });

  // ---- Relógio do terminal ----
  updateTerminalClock();
  setInterval(updateTerminalClock, 1000);

  // ---- Campos estáticos [data-field] ----
  document.querySelectorAll("[data-field]").forEach(inp => {
    inp.addEventListener("input", () => updateShipField(inp.dataset.field, inp.value));
  });

  // ---- Atributos (inputs numéricos) ----
  document.querySelectorAll("[data-attr]").forEach(inp => {
    inp.addEventListener("input", () => {
      let v = parseInt(inp.value, 10);
      if (isNaN(v)) v = 10;
      v = Math.max(0, Math.min(100, v));
      shipState.attributes[inp.dataset.attr] = v;
      renderAll();
    });
  });

  // ---- Steppers de atributos (+/-) ----
  document.querySelectorAll(".step").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.step;
      const dir = parseInt(btn.dataset.dir, 10);
      let v = shipState.attributes[key] + dir;
      v = Math.max(0, Math.min(100, v));
      shipState.attributes[key] = v;
      renderAll();
    });
  });

  // ---- Toggle de piloto ----
  document.getElementById("pilotToggle").addEventListener("change", e => {
    shipState.creation.hasPilot = e.target.checked;
    addLog(e.target.checked ? "Bônus de Piloto ativado (+50 pontos)." : "Bônus de Piloto desativado.");
    renderAll();
  });

  // ---- Armamentos ----
  document.getElementById("addWeaponBtn").addEventListener("click", addWeapon);

  // ---- Escudos e Energia ----
  document.getElementById("applyShieldDamageBtn").addEventListener("click", () => {
    const v = Number(document.getElementById("shieldDamageInput").value) || 0;
    applyDamage(v);
    document.getElementById("shieldDamageInput").value = "";
  });
  document.getElementById("restoreShieldBtn").addEventListener("click", () => {
    const v = Number(document.getElementById("shieldRestoreInput").value) || 0;
    restoreShield(v);
    document.getElementById("shieldRestoreInput").value = "";
  });
  document.getElementById("shutdownRechargeBtn").addEventListener("click", shutdownShieldsAndRecharge);
  document.getElementById("spendReserveBtn").addEventListener("click", () => spendSystemReserve("Reforçar Escudos"));
  document.getElementById("restoreReserveBtn").addEventListener("click", restoreSystemReserves);

  // ---- Reservas de Sistema (aba 8) ----
  document.querySelectorAll("[data-reserve]").forEach(btn => {
    btn.addEventListener("click", () => spendSystemReserve(btn.dataset.reserve));
  });
  document.getElementById("maintenanceReserveBtn").addEventListener("click", restoreSystemReserves);

  // ---- Dobra ----
  document.getElementById("prepareJumpBtn").addEventListener("click", prepareHyperjump);
  document.getElementById("execJumpBtn").addEventListener("click", executeNormalHyperjump);
  document.getElementById("execDespJumpBtn").addEventListener("click", executeDesperateHyperjump);
  document.getElementById("rechargeWarpBtn").addEventListener("click", rechargeHyperjumpCharges);
  document.getElementById("replaceCoreBtn").addEventListener("click", replaceWarpCore);

  // ---- Modificações ----
  document.getElementById("addModBtn").addEventListener("click", addModification);
  document.getElementById("sacrificeManeuverBtn").addEventListener("click", sacrificeManeuverabilityForSlot);

  // ---- Tripulação ----
  document.getElementById("addCrewBtn").addEventListener("click", addCrewMember);

  // ---- Combate ----
  const amt = () => Number(document.getElementById("combatAmount").value) || 0;
  document.getElementById("cbApplyDamage").addEventListener("click", () => { applyDamage(amt()); document.getElementById("combatAmount").value = ""; });
  document.getElementById("cbRepair").addEventListener("click", () => { repairIntegrity(amt()); document.getElementById("combatAmount").value = ""; });
  document.getElementById("cbRecharge").addEventListener("click", () => { restoreShield(amt()); document.getElementById("combatAmount").value = ""; });
  // Pilotagem (Força/Mente + Manobrabilidade)
  document.getElementById("cbRollPiloting").addEventListener("click", () => {
    const action = document.getElementById("cbPilotAction").value || "Pilotagem";
    runPilotingAction(action);
  });
  // Fuga com Salto Desesperado também é pilotagem (Força/Mente + Manobrabilidade)
  document.getElementById("cbDesperateJump").addEventListener("click", () => runPilotingAction("Fuga com Salto Desesperado"));
  // Testes de sistema
  document.getElementById("cbCalcJump").addEventListener("click", () => runSystemTest("Cálculo de Salto", "energy", shipState.attributes.energia));
  document.getElementById("cbSensors").addEventListener("click", () => runSystemTest("Sensores", "energy", shipState.attributes.energia));
  document.getElementById("cbShieldStabilize").addEventListener("click", () => runSystemTest("Estabilizar Escudos", "energy", shipState.attributes.energia));
  document.getElementById("cbRepairTest").addEventListener("click", () => runSystemTest("Reparo Emergencial", "none", 0));
  document.getElementById("cbApplyCrewPenalty").addEventListener("change", e => {
    shipState.operator.aplicarPenalidade = e.target.checked;
    saveSilent();
  });
  document.getElementById("cbSpendReserve").addEventListener("click", () => spendSystemReserve("Reforçar Escudos"));
  document.getElementById("cbClearLog").addEventListener("click", clearLog);

  // ---- Resumo Final ----
  document.getElementById("copySummaryBtn").addEventListener("click", copyShipSummary);

  // popular tudo e renderizar
  bindAllToState();
  applyUiModes();
  renderAll();
  if (shipState.ui && shipState.ui.activeTab) switchTab(shipState.ui.activeTab);
}

// inicia quando o DOM estiver pronto
document.addEventListener("DOMContentLoaded", initApp);
