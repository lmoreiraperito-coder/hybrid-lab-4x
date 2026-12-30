# ⚡ Hybrid Lab • 4x

Aplicativo móvel **PWA (Progressive Web App)** otimizado para iPhone (Safari — Tela de Início), desenvolvido sob medida para treinamento híbrido inteligente (**Musculação 5x ABC em Fila Flutuante + LPO Fixo + CrossFit Paralelo + Strong Base + Garmin/Intervals.icu + Leitor IA Gemini**).

- **Link do App (iPhone / Safari):** https://lmoreiraperito-coder.github.io/hybrid-lab-4x/
- **Versão Atual:** `v3.1.0`
- **Design System:** Apple Clean Light (`#F4F6FA`), Cartões Brancos, Azul Cobalto (`#1D4ED8`) e Barra Flutuante 3 Abas (`Hoje | Radar | Acervo`)

---

## 🗺️ Mapa Completo do App (O que já existe hoje)

### 1. Aba **Hoje**
- **Topo:** Ícone **`LM (⚙)`** (abre o **Painel LM**), ciclo/semana atual + data/hora real ao vivo, botão **`⌚ Garmin`** (mostra sono e atividades recentes separadas em Força vs. Cardio/Mobilidade) e botão **`🌙 Sono`**.
- **Ações Rápidas:**
  - **`🔀 Trocar Treino` / `⏩ Antecipar Treino`:** troca o treino do dia (ex.: fazer **Treino C** hoje e passar **Treino B** para o próximo dia) **ou antecipa** a musculação de segunda-feira para **Sábado ou Domingo** (mantendo o LPO das 09h como 2ª sessão no sábado, com opção de deixar segunda livre ou seguir a fila).
  - **`⏭️ Adiar`:** desloca o treino de musculação de hoje para o próximo dia na fila.
  - **`🔄 Consolidar`:** junta em um **Full Body Consolidado** para semanas apertadas.
  - **`🔄 Trocar dia do CrossFit`:** move o CrossFit para outro dia livre sem puxar musculação extra nem penalizar o Radar.
- **Régua de Calendário Rolável:** 22 dias (`-7 dias` da semana passada até `+14 dias` futuros) sincronizados com a data real do aparelho.
- **Sessão Dupla no Mesmo Dia:**
  - **Terça-feira:** Musculação de manhã + **LPO Fixo às 17h** (com alternador no topo).
  - **Quarta-feira:** Musculação de manhã + **CrossFit Paralelo**.
  - **Sábado:** **LPO Fixo às 09h**.
- **Bloco Amarelo — Mobilidade & Strong Base:**
  - Separado automaticamente **dia por dia (`SEG`, `TER`, `QUA`, `QUI`, `SEX`)** quando lido pela IA.
  - Possui botão **`✓`** (feito) e botão **`Não fiz`** (com **`↩`** para desfazer).
- **Quadro do Box Transcrito (Consulta):** exibe os WODs de CrossFit/LPO lidos pela IA nos respectivos dias, sem contar como feito até você tocar em **`✓ Registrar que eu FIZ este treino`**.
- **Cartões de Exercícios (Acordeão):**
  - Começam recolhidos com resumo (`séries • carga • ✓`) — toque para abrir.
  - **Setas `↑ ↓`** abaixo do número do exercício para trocar a ordem na hora.
  - **Seletor de Variação Manual (`Principal ▾`):** 3 a 5 opções por exercício; cada variação guarda seu próprio peso separadamente.
  - **Unidade & Peso por Placa (`⚖ kg / placas / peso corp. ▾`):** escolha `kg`, `Peso Corporal` ou **`Placas`** com peso configurável por academia (`1,25 kg`, `2,5 kg`, `5 kg`, `7 kg`, `7,5 kg`, `10 kg` ou livre), mostrando e registrando o equivalente em kg reais.
  - **Aquecimento Flexível (`0 | 1 | 2` + `↻ %`):** escolha `0` (Direto p/ válidas), `1` (Reconhecimento ~65%) ou `2` (Aq1 ~50% + Aq2 ~75%).
  - **Botão `⏭️ Não fiz`:** marca qualquer exercício como pulado no dia (fica acinzentado, não entra no gráfico de Evolução nem no Radar e não trava o 100%).
  - **Descanso editável** (apenas referência visual — sem cronômetros automáticos).
- **Botão `＋ Adicionar Exercício, Cardio, CrossFit ou LPO`:** fica logo após o último exercício do dia; na aba **💪 Força**, permite **escolher exercícios já existentes na sua ficha** (ou digitar um novo) com **Padrão de Movimento detectado automaticamente**.
- **Check-out Manual (`✓ Concluir Treino & Check-out`):**
  - Tempo 100% manual (Horas, Minutos, `±5 min` ou botão **`⌚ Puxar Garmin`**).
  - Termômetro de Prontidão (`🔋 Ótimo`, `⚡ Bom`, `🪫 Desgastado/Plantão`, `🔴 Exausto`), Escala **PSE (1–10)** e **Check-out Articular (0–10)**.
  - Após concluir, **todos os `✓` verdes, cargas e itens `Não fiz` permanecem salvos e visíveis** naquele dia (com botão verde para atualizar sem duplicar).

### 2. Aba **Fila** (Fila Flutuante)
- Linha do tempo futura a partir de hoje (**TREINO A → TREINO B → TREINO C**, LPO e CrossFit).
- Controles de navegação entre semanas (**`◀ Sem. Anterior`**, **`↩ Voltar Sem. 1`**, **`Próx. Sem. ▶`**) com virada automática toda segunda-feira.

### 3. Aba **Evolução**
- **Visão `📊 Evolução Geral`:** KPIs do ciclo, **gráfico multi-linhas colorido por modalidade** (**Verde = Musculação**, **Âmbar = LPO**, **Roxo = CrossFit**, **Azul = Cardio**) e histórico unificado.
- **Visão `🏋️ Por Exercício`:** seletor agrupado por **Musculação**, **LPO** e **CrossFit** (alimentado automaticamente conforme você registra WODs e LPO), exibindo Recorde (PR), Ganho no Ciclo, 1RM estimada, gráfico colorido na cor da modalidade e tabela de histórico.

### 4. Aba **Radar**
- Gráfico teia de **Estresse vs. Recuperação Articular** (*Lombar, Joelho D, Cotovelo D, Tríceps E, Ombro D*).
- Fadiga acumulada, status de sincronização Garmin/Intervals e volume semanal por padrão de movimento.

### 5. Aba **Acervo**
- **📋 Quadro da Semana (Prints):** upload de prints comprimidos (~150 KB cada) com **limpeza automática após 8 dias** + botão **`✨ Ler Prints com IA`** (transcreve cada WOD no seu dia da semana).
- **🔥 Diário de CrossFit:** registro permanente com busca rápida + botão **`📄 Gerar PDF`** (gera uma planilha PDF estilo Strong Base para salvar e comparar WODs no futuro).
- **📄 Planilhas & PDFs (Strong Base & Guias):**
  - Upload de PDFs da Strong Base com botão **`✨ IA`** que extrai os protocolos **dia por dia (`SEG–SEX`)** e arquiva no **Banco Strong Base (Ciclo 6 Meses)**.
  - **Guias Internos** (incluindo este resumo completo consultável offline no iPhone).

### 6. **Painel LM** (ícone `LM ⚙` no topo esquerdo)
- Controle do **Ciclo de 8 Semanas** + **Reiniciar Ciclo do Zero**.
- **✈️ Modo Viagem:** congela a Fila Flutuante e os PRs (opções *Hotel* ou *Sem Academia*). Ao voltar: `≤ 5 dias` retoma normal; `> 5 dias` aplica **Readaptação (-10%)**.
- **Backup Local:** **`Exportar Backup (.json)`** e **`Restaurar Backup (.json)`** com aviso após 15 dias sem backup.
- **Integração Garmin (via Intervals.icu):** Athlete ID + API Key salvos somente no seu iPhone.
- **Leitor Automático IA (Google Gemini):** API Key gratuita salva somente no seu iPhone + botão **`🧪 Testar Chave IA`**.

---

## 🔒 Regras de Ouro ("Contratos do Projeto")

Estas regras definem o comportamento do app e devem ser sempre preservadas em futuras atualizações:

1. **Privacidade Total:** nenhum dado de treino, chave do Garmin/Intervals, chave do Gemini ou token pessoal é salvo no repositório do GitHub — tudo fica exclusivamente no dispositivo do usuário (IndexedDB/LocalStorage).
2. **Variações 100% Manuais e Independentes:** o app nunca troca a variação de um exercício automaticamente. Cada variação guarda seu próprio histórico de peso/unidade/placas; se uma variação ainda não tiver peso registrado, ela abre em branco (nunca copia o peso de outra variação).
3. **Tempo 100% Manual:** nenhum cronômetro automático disparando na tela; duração informada manualmente no check-out ou puxada do Garmin.
4. **CrossFit em Faixa Paralela:** não trava nem penaliza a musculação ou o Radar. Prints semanais são apenas consulta (não contam como treino feito) e são limpos automaticamente após 8 dias sem apagar o Diário de CrossFit nem os PDFs.
5. **Strong Base por Dia:** separado por dia da semana (`SEG` a `SEX`) dentro da caixa amarela de Mobilidade & Strong Base, sem repetir segunda-feira nos demais dias.
6. **Cargas em Placas Convertidas em kg Reais:** cada exercício em modo Placas permite escolher o peso por placa da academia e registra o equivalente em kg reais nos gráficos de Evolução.
7. **Exercícios Pulados (`Não fiz`) vs. Concluídos:** exercícios marcados como `Não fiz` não entram no Radar nem na Evolução; exercícios concluídos permanecem com todos os `✓` visíveis após finalizar o treino.

---

## 📁 Estrutura de Arquivos (Guia Rápido)

| Arquivo / Pasta | Papel no App |
|---|---|
| `index.html` | Estrutura principal e meta tags de PWA para iOS |
| `css/styles.css` | Design system visual (Azul Cobalto, Navy, Ice-White, cartões iOS) |
| `manifest.json` e `sw.js` | Configuração do ícone na tela inicial e funcionamento offline (Network-First) |
| `js/data.js` | Fichas ABC 5x, variações, PRs de LPO e guias internos do Acervo |
| `js/engine.js` | Regras da Fila Flutuante, troca de treino, placas, Modo Viagem, Strong Base por dia e API Intervals.icu |
| `js/db.js` | Armazenamento local (IndexedDB), compressão de prints, limpeza 8 dias e Backup `.json` |
| `js/ai.js` | Integração com Google Gemini (`gemini-3.5-flash-lite` + detecção automática de modelo) |
| `js/charts.js` e `js/pdfgen.js` | Gráficos SVG (Evolução, Radar, Volume) e gerador de PDF do Diário de CrossFit |
| `js/views/` | Telas das 5 abas (`hoje.js`, `fila.js`, `analytics.js`, `painel.js`) |
| `js/app.js` | Controlador principal (cliques, modais e renderização) |

---

## 📜 Histórico de Versões (Changelog)

- **`v3.1.0` (30/12/2026):** Botão **`🗑️` para excluir variações** (preservando os pesos das demais); **sincronização do Garmin integrada ao Registro Geral e Evolução Geral** (sem duplicar treinos manuais); **arrastar e soltar (`⋮⋮`)** para reordenar exercícios no iPhone (além das setas `↑ ↓`); e modo **`⏳ Por Tempo (s)`** com **Segundos em Reserva (`0s | 5s | 10s | 15s | F+`)** para Prancha, Hollow Hold e isometrias.
- **`v3.0.1` – `v3.0.3` (28/12/2026):** Ordenação Garmin mais recente primeiro + auto-sync, Core separado em cards individuais (A/B/C) e preservação de treinos passados na virada de segunda-feira.
- **`v3.0.0` (28/12/2026):** Redesign **Apple Clean Light** (topo claro, pílula flutuante 3 abas `Hoje | Radar | Acervo`, cards **`⌚ Garmin • Sincronizado`** na tela Hoje, **Calendário Mensal com bolinhas coloridas** + **Volume & PSE** em Radar); correção definitiva do bug ao adicionar exercícios (ID único + botão `🗑️ Excluir` + **Autocomplete ao vivo**); separação de todos os `"ou"` (incluindo **Supino Inclinado Barra Livre vs. Smith**); **`✏️ Renomear`** e **`＋ Criar variação`**; **RIR `0` (falha)**; **2 slots de carga `⚡ Uni + Bilat`**; **Exercícios Conjugados (`🔗 Bi-set`)**; **Técnicas Especiais** (*Iso Regressiva 5-4-3-2-1* no Crucifixo Invertido); **Consolidar escolhendo os 2 treinos** (`A+B`, `A+C`, `B+C`); **Strong Base / CrossFit / LPO fixos por data/semana** + seletor de **Strong Base pendente no Sáb/Dom**; seta **`⏪ Antecipar`** invertida; **Evolução por `Dia | Semana | Mês`**; **Diário de CrossFit recolhível** e unidade limpa somente em **`kg` / Peso Corporal**.
- **`v2.2.0` (18/12/2026):** Seletor de **exercícios existentes** + detecção automática do **Padrão de Movimento** em `＋ Força`, opção **`⏩ Antecipar Treino`** (puxando musculação de segunda para Sábado/Domingo mantendo o LPO de sábado), remoção do botão **`⚡ Rápido`** e **gráfico de Evolução colorido com 1 linha por modalidade** (Musculação verde, LPO âmbar, CrossFit roxo, Cardio azul).
- **`v2.1.1` (16/12/2026):** Migração para **GitHub Pages** (hospedagem 100% gratuita e sem limite de créditos) + criação deste **`README.md`** e do **Guia Completo** dentro da aba Acervo.
- **`v2.1.0` (16/12/2026):** Peso configurável por placa (`1,25 kg` a `10 kg` ou livre), opção **`⏭️ Não fiz`** nos exercícios e na Strong Base, preservação dos `✓` concluídos após finalizar o treino e botão **`🔀 Trocar Treino`** com remanejamento automático na Fila Flutuante.
- **`v2.0.3` (14/12/2026):** Leitura da planilha **Strong Base separada dia por dia (`SEG–SEX`)** pela IA.
- **`v2.0.1` – `v2.0.2` (14/12/2026):** Suporte a chaves Gemini `AQ.`, botão **`🧪 Testar Chave IA`**, atualização para `gemini-3.5-flash-lite` e descoberta automática de modelos.
- **`v2.0.0` (14/12/2026):** Cargas em branco na 1ª calibração, memória independente por variação, unidades `kg/placas/peso corp.`, aquecimento flexível (`0/1/2`), setas `↑ ↓` de reordenação, tela Garmin/Intervals (Força vs. Cardio) e leitor automático IA (prints + Strong Base).
- **`v1.0` – `v1.13` (13/12/2026):** Base PWA iOS, calendário rolável de 22 dias, ficha ABC 5x com variações manuais, LPO fixo (Ter 17h / Sáb 09h) com calculadora de PRs, CrossFit paralelo com limpeza automática de prints (8 dias) e gerador de PDF.

---

## 💡 Próximas Ideias (Backlog)
- *(Espaço reservado para ir anotando novos ajustes que surgirem durante os treinos!)*
