// Hybrid Lab v2.0.0 — ABC CSV Data Model
// - Valid working sets start blank ('') on first run; each variation keeps its OWN independent load memory!
// - Supports load units ('kg' | 'placas' | 'bw') and flexible warm-up counts (0 Direct | 1 Reconh. | 2 Aq.)
// - Yellow block dedicated purely to Mobility & Strong Base (6-month archive ready)

export const STRENGTH_SEQUENCE = ['TREINO_A', 'TREINO_B', 'TREINO_C'];

export const WEEKDAYS = [
  { key: 'SEG', label: 'SEG', full: 'Segunda-feira' },
  { key: 'TER', label: 'TER', full: 'Terça-feira' },
  { key: 'QUA', label: 'QUA', full: 'Quarta-feira' },
  { key: 'QUI', label: 'QUI', full: 'Quinta-feira' },
  { key: 'SEX', label: 'SEX', full: 'Sexta-feira' },
  { key: 'SAB', label: 'SÁB', full: 'Sábado' },
  { key: 'DOM', label: 'DOM', full: 'Domingo' }
];

export const JOINT_LIST = [
  { key: 'lombar', label: 'Lombar' },
  { key: 'joelhoD', label: 'Joelho D' },
  { key: 'cotoveloD', label: 'Cotovelo D' },
  { key: 'tricepsE', label: 'Tríceps E' },
  { key: 'ombroD', label: 'Ombro D' }
];

export const READINESS_OPTIONS = [
  { key: 'otimo', emoji: '🔋', label: '100% Ótimo', score: 95 },
  { key: 'bom', emoji: '⚡', label: 'Bom', score: 78 },
  { key: 'desgastado', emoji: '🪫', label: 'Desgastado / Plantão', score: 52 },
  { key: 'exausto', emoji: '🔴', label: 'Exausto', score: 28 }
];

function makeSets(count, weight = '', reps = 10, rir = '2') {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    weight,
    reps,
    rir,
    done: false
  }));
}

export const WORKOUT_TEMPLATES = {
  TREINO_A: {
    id: 'TREINO_A',
    code: 'TREINO A',
    name: 'TREINO A • COSTAS, BÍCEPS & TRAPÉZIO',
    type: 'strength',
    goal: 'Costas completas (largura + espessura), Trapézio, Bíceps e Core',
    estMinutes: 65,
    warmup: {
      title: 'Mobilidade & Strong Base • Superiores',
      done: false,
      expanded: false,
      items: [
        'Mobilidade torácica (rotações em 4 apoios) — 2×10/lado',
        'Rotação externa de ombro (elástico ou polia leve) — 2×15',
        'Retração / depressão escapular na barra ou polia — 2×12'
      ]
    },
    exercises: [
      {
        id: 'puxada_alta_neutra',
        name: 'Puxada Alta Neutra (Triângulo)',
        selectedVariationIdx: 0,
        variations: [
          'Puxada Alta Neutra (Triângulo)',
          'Puxada Frontal Aberta (pronada)',
          'Barra Fixa (neutra ou pronada)',
          'Puxada Articulada Unilateral'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Puxar',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 2,
        note: 'Ref. anterior: 68–70 kg (última 82 kg) • alimente seu peso real na 1ª execução',
        sets: makeSets(4, '', 10, '2')
      },
      {
        id: 'remada_curvada',
        name: 'Remada Curvada (Barra)',
        selectedVariationIdx: 0,
        variations: [
          'Remada Curvada (Barra)',
          'Remada Curvada na Máquina',
          'Remada Cavalinho (Barra T)',
          'Remada Pendlay',
          'Remada Curvada com Halteres'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Puxar',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 2.5,
        note: 'Ref. Barra: 95 kg | Opcional Máquina: 50 kg (4×10, RIR 1–2) • cada variação guarda seu peso!',
        sets: makeSets(4, '', 10, '2')
      },
      {
        id: 'remada_articulada_uni',
        name: 'Remada Articulada ou Baixa Unilateral',
        selectedVariationIdx: 0,
        variations: [
          'Remada Articulada ou Baixa Unilateral',
          'Remada Baixa no Triângulo (Unilateral)',
          'Remada Baixa no Triângulo (bilateral)',
          'Remada Serrote (Unilateral com halter)',
          'Remada Peito Apoiado na Máquina (neutra)'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Puxar',
        compound: true,
        rest: "1'45\"",
        targetReps: 10,
        stepKg: 2.5,
        note: 'Ref. anterior: 70 kg / 34 kg • cada variação mantém peso independente',
        sets: makeSets(3, '', 10, '2')
      },
      {
        id: 'pullover_corda',
        name: 'Pullover no Pulley (Corda)',
        selectedVariationIdx: 0,
        variations: [
          'Pullover no Pulley (Corda)',
          'Pullover no Pulley com Barra Reta',
          'Pullover no Banco com Halter',
          'Pulldown na Máquina'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Puxar',
        compound: true,
        rest: "1'30\"",
        targetReps: 12,
        stepKg: 2.5,
        note: 'Ref. anterior: 60 kg • foco em alongamento de dorsal',
        sets: makeSets(3, '', 12, '2')
      },
      {
        id: 'crucifixo_invertido_cabo',
        name: 'Crucifixo Invertido no Cabo',
        selectedVariationIdx: 0,
        variations: [
          'Crucifixo Invertido no Cabo',
          'Crucifixo Invertido na Máquina (Peck Deck)',
          'Crucifixo Invertido com Halteres',
          'Face Pull na Polia Alta'
        ],
        unit: 'placas',
        warmupCount: 0,
        pattern: 'Puxar',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 1,
        note: 'Ref. Cabo: 4 placas (5 kg/placa) • alterne unidade kg/placas se trocar p/ halter',
        sets: makeSets(3, '', 12, '2')
      },
      {
        id: 'encolhimento_halteres',
        name: 'Encolhimento com Halteres',
        selectedVariationIdx: 0,
        variations: [
          'Encolhimento com Halteres',
          'Encolhimento na Barra Livre',
          'Encolhimento no Smith',
          'Remada Alta Pegada Aberta'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Puxar',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 2.5,
        note: 'Ref. anterior: 47,5 kg • pausa 1s no topo',
        sets: makeSets(3, '', 12, '2')
      },
      {
        id: 'rosca_direta',
        name: 'Rosca Direta (Polia ou Barra W)',
        selectedVariationIdx: 0,
        variations: [
          'Rosca Direta (Polia ou Barra W)',
          'Rosca Direta com Halteres',
          'Rosca Scott (Máquina ou Barra W)',
          'Rosca na Polia 21 (7 inf. + 7 sup. + 7 comp.)'
        ],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'15\"",
        targetReps: 10,
        stepKg: 2.5,
        note: 'Ref. Polia: 70 kg / Barra W: 15 kg • Polia 21 = 7 metade inf. + 7 metade sup. + 7 completas',
        sets: makeSets(3, '', 10, '1')
      },
      {
        id: 'rosca_martelo',
        name: 'Rosca Martelo (Halteres)',
        selectedVariationIdx: 0,
        variations: [
          'Rosca Martelo (Halteres)',
          'Rosca Martelo na Polia com Corda',
          'Rosca com Barra H',
          'Rosca Inversa (Polia ou Barra W)'
        ],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 2,
        note: 'Ref. calibrada: 14 kg halter • escolha 0 (Direto) ou 1 (Reconh.) no aquecimento',
        sets: makeSets(3, '', 12, '1')
      },
      {
        id: 'core_treino_a',
        name: 'Core: Abdominal Infra Paralela + Hollow Hold',
        selectedVariationIdx: 0,
        variations: [
          'Core: Abdominal Infra Paralela + Hollow Hold',
          'Infra no Chão ou Banco Declinado',
          'Abdominal Cross (High to Low)',
          'Bird Dog'
        ],
        unit: 'bw',
        warmupCount: 0,
        pattern: 'Core',
        compound: false,
        rest: "1'00\"",
        targetReps: 15,
        stepKg: 1,
        note: '3×15 • alterne p/ placas ou kg se fizer na polia (marque tempo de Core+Mob. como Cardio no Garmin)',
        sets: makeSets(3, '', 15, '2')
      }
    ]
  },

  TREINO_B: {
    id: 'TREINO_B',
    code: 'TREINO B',
    name: 'TREINO B • PEITO, OMBRO & TRÍCEPS',
    type: 'strength',
    goal: 'Peito Superior/Médio/Inferior, Deltóides, Tríceps completo e Core',
    estMinutes: 65,
    warmup: {
      title: 'Mobilidade & Strong Base • Peito / Ombros',
      done: false,
      expanded: false,
      items: [
        'Band pull-aparts / pass-through com elástico — 2×15',
        'Rotação externa + interna de manguito (polia leve) — 2×15',
        'Flexão escapular (ativação de serrátil) — 2×12'
      ]
    },
    exercises: [
      {
        id: 'supino_inclinado_halteres',
        name: 'Supino Inclinado (Halteres)',
        selectedVariationIdx: 0,
        variations: [
          'Supino Inclinado (Halteres)',
          'Supino Inclinado Barra Livre ou Smith',
          'Supino Inclinado Articulado (Máquina)',
          'Crucifixo Inclinado com Halteres'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Empurrar',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 2,
        note: 'Ref. calibrada: 30 kg halter (última 38 kg) • alimente seu peso na 1ª execução',
        sets: makeSets(4, '', 10, '2')
      },
      {
        id: 'supino_reto',
        name: 'Supino Reto (Barra ou Halteres)',
        selectedVariationIdx: 0,
        variations: [
          'Supino Reto (Barra ou Halteres)',
          'Supino Reto na Máquina Articulada',
          'Supino Reto no Smith',
          'Flexão de Braços com sobrecarga'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Empurrar',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 2.5,
        note: 'Ref. anterior: 90 kg barra / 40 kg halteres',
        sets: makeSets(4, '', 10, '2')
      },
      {
        id: 'parallel_dips',
        name: 'Paralelas (Parallel Dips)',
        selectedVariationIdx: 0,
        variations: [
          'Paralelas (Parallel Dips)',
          'Supino Declinado (Barra ou Halteres)',
          'Mergulho na Máquina',
          'Crossover de Cima para Baixo'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Empurrar',
        compound: true,
        rest: "1'45\"",
        targetReps: 10,
        stepKg: 2,
        note: 'Ref. anterior: Peso corporal + 3 kg (caneleira)',
        sets: makeSets(3, '', 10, '1')
      },
      {
        id: 'crossover_cima_baixo',
        name: 'Crossover (De cima para baixo)',
        selectedVariationIdx: 0,
        variations: [
          'Crossover (De cima para baixo)',
          'Crucifixo na Máquina (Peck Deck)',
          'Crucifixo Reto com Halteres',
          'Crossover de Baixo para Cima'
        ],
        unit: 'placas',
        warmupCount: 0,
        pattern: 'Empurrar',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 1,
        note: 'Polia em placas (5 kg/placa) • Ref. anterior: 40 kg (8 placas)',
        sets: makeSets(3, '', 12, '2')
      },
      {
        id: 'desenvolvimento_arnold',
        name: 'Desenvolvimento Arnold (Halter)',
        selectedVariationIdx: 0,
        variations: [
          'Desenvolvimento Arnold (Halter)',
          'Desenvolvimento Tradicional com Halteres',
          'Desenvolvimento na Máquina Articulada',
          'Desenvolvimento Militar com Barra'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Empurrar',
        compound: true,
        rest: "1'45\"",
        targetReps: 10,
        stepKg: 2,
        note: 'Ref. anterior: 20 kg cada halter',
        sets: makeSets(3, '', 10, '2')
      },
      {
        id: 'elevacao_lateral',
        name: 'Elevação Lateral na Polia',
        selectedVariationIdx: 0,
        variations: [
          'Elevação Lateral na Polia',
          'Elevação Lateral com Halteres',
          'Elevação Lateral na Máquina',
          'Elevação Lateral Unilateral inclinado'
        ],
        unit: 'placas',
        warmupCount: 0,
        pattern: 'Empurrar',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 1,
        note: 'Polia: 3 placas (5 kg/placa) • Halteres calibrado: 12 kg (troque unidade p/ kg)',
        sets: makeSets(4, '', 12, '1')
      },
      {
        id: 'triceps_testa_polia',
        name: 'Tríceps Testa na Polia',
        selectedVariationIdx: 0,
        variations: [
          'Tríceps Testa na Polia',
          'Tríceps Francês na Polia',
          'Tríceps Testa com Barra W ou Halteres',
          'Tríceps Francês Unilateral com Halter'
        ],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 2.5,
        note: 'Ref. anterior: 60 kg • cabeça longa do tríceps',
        sets: makeSets(3, '', 12, '1')
      },
      {
        id: 'triceps_pulley_v',
        name: 'Tríceps Pulley (Barra V)',
        selectedVariationIdx: 0,
        variations: [
          'Tríceps Pulley (Barra V)',
          'Tríceps Corda',
          'Tríceps Pulley Barra Reta',
          'Tríceps Coice na Polia'
        ],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'15\"",
        targetReps: 12,
        stepKg: 2.5,
        note: 'Ref. Barra V: 70 kg • Ref. Corda calibrado: 30 kg',
        sets: makeSets(3, '', 12, '1')
      },
      {
        id: 'core_treino_b',
        name: 'Core: Low to High Abdominal Cross + Prancha (45")',
        selectedVariationIdx: 0,
        variations: [
          'Core: Low to High Abdominal Cross + Prancha (45")',
          'Abdominal Supra',
          'Plank Toe Touch / Mountain Climber',
          'Roda Abdominal'
        ],
        unit: 'placas',
        warmupCount: 0,
        pattern: 'Core',
        compound: false,
        rest: "1'00\"",
        targetReps: 15,
        stepKg: 1,
        note: 'Use placas/kg na polia ou Peso Corp. na prancha/supra',
        sets: makeSets(3, '', 15, '2')
      }
    ]
  },

  TREINO_C: {
    id: 'TREINO_C',
    code: 'TREINO C',
    name: 'TREINO C • PERNAS COMPLETO',
    type: 'strength',
    goal: 'Quadríceps, Cadeia Posterior, Glúteos, Panturrilhas (em pé + sentado) e Core',
    estMinutes: 70,
    warmup: {
      title: 'Mobilidade & Strong Base • Inferiores',
      done: false,
      expanded: false,
      items: [
        'Mobilidade de tornozelo na parede (joelho ao pé) — 2×12/lado',
        'Mobilidade de quadril 90/90 + World’s Greatest Stretch — 2×8/lado',
        'Ponte glúteo + ativação de core (Dead Bug) — 2×12'
      ]
    },
    exercises: [
      {
        id: 'agachamento_livre',
        name: 'Agachamento Livre',
        selectedVariationIdx: 0,
        variations: [
          'Agachamento Livre',
          'Agachamento Hack (Máquina)',
          'Agachamento no Smith',
          'Agachamento Frontal'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Quadríceps',
        compound: true,
        rest: "2'15\"",
        targetReps: 10,
        stepKg: 5,
        note: 'Ref. anterior: 100 kg • profundidade e controle',
        sets: makeSets(4, '', 10, '2')
      },
      {
        id: 'leg_press_45',
        name: 'Leg Press 45°',
        selectedVariationIdx: 0,
        variations: [
          'Leg Press 45°',
          'Leg Press Horizontal ou Articulado',
          'Afundo / Passada com Halteres',
          'Agachamento Búlgaro'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Quadríceps',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 5,
        note: 'Ref. calibrada: 170 kg (última 240 kg)',
        sets: makeSets(4, '', 10, '2')
      },
      {
        id: 'stiff_rdl',
        name: 'Stiff com Barra',
        selectedVariationIdx: 0,
        variations: [
          'Stiff com Barra',
          'Levantamento Terra Romeno (RDL)',
          'Stiff com Halteres',
          'Good Morning'
        ],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Posterior',
        compound: true,
        rest: "2'00\"",
        targetReps: 12,
        stepKg: 2.5,
        note: 'Ref. calibrada: 80 kg × 12 RIR 1–2 (última 110 kg)',
        sets: makeSets(4, '', 12, '1')
      },
      {
        id: 'cadeira_extensora',
        name: 'Cadeira Extensora',
        selectedVariationIdx: 0,
        variations: [
          'Cadeira Extensora',
          'Cadeira Extensora Unilateral',
          'Sissy Squat'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Quadríceps',
        compound: false,
        rest: "1'30\"",
        targetReps: 12,
        stepKg: 5,
        note: 'Ref. anterior: 100 kg • pausa de 1s no pico',
        sets: makeSets(3, '', 12, '1')
      },
      {
        id: 'cadeira_flexora',
        name: 'Cadeira Flexora',
        selectedVariationIdx: 0,
        variations: [
          'Cadeira Flexora',
          'Mesa Flexora (bilateral ou unilateral)',
          'Flexora em Pé Unilateral',
          'Flexão Nórdica'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Posterior',
        compound: false,
        rest: "1'30\"",
        targetReps: 10,
        stepKg: 2.5,
        note: 'Ref. Cadeira: 78 kg • Mesa Flexora calibrada: 54 kg',
        sets: makeSets(3, '', 10, '1')
      },
      {
        id: 'elevacao_pelvica',
        name: 'Elevação Pélvica (Barra ou Máquina)',
        selectedVariationIdx: 0,
        variations: [
          'Elevação Pélvica (Barra ou Máquina)',
          'Elevação Pélvica Unilateral',
          'Cadeira Abdutora (124kg)',
          'Coice na Polia'
        ],
        unit: 'kg',
        warmupCount: 1,
        pattern: 'Posterior',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 5,
        note: 'Ref. anterior: 120 kg • pausa 1s na extensão',
        sets: makeSets(3, '', 10, '2')
      },
      {
        id: 'panturrilha_em_pe',
        name: 'Panturrilha em Pé (Smith ou Leg Press)',
        selectedVariationIdx: 0,
        variations: [
          'Panturrilha em Pé (Smith ou Leg Press)',
          'Panturrilha na Máquina em Pé',
          'Panturrilha Unilateral no Degrau'
        ],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'00\"",
        targetReps: 15,
        stepKg: 5,
        note: 'Ref. anterior: 240 kg • extensão completa',
        sets: makeSets(4, '', 15, '1')
      },
      {
        id: 'panturrilha_sentado',
        name: 'Panturrilha Sentado',
        selectedVariationIdx: 0,
        variations: [
          'Panturrilha Sentado',
          'Panturrilha no Leg Press (joelhos semiflexionados)',
          'Panturrilha Tibial'
        ],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'00\"",
        targetReps: 15,
        stepKg: 5,
        note: 'Ref. anterior: 110 kg • sóleo / amplitude máxima',
        sets: makeSets(3, '', 15, '1')
      },
      {
        id: 'core_treino_c',
        name: 'Core: Pallof Press (Abdominal Cross) + Prancha Lateral',
        selectedVariationIdx: 0,
        variations: [
          'Core: Pallof Press (Abdominal Cross) + Prancha Lateral',
          'Abdominal Polia Lateral',
          'Abdominal Oblíquo no Chão',
          'Woodchopper na polia média'
        ],
        unit: 'placas',
        warmupCount: 0,
        pattern: 'Core',
        compound: false,
        rest: "1'00\"",
        targetReps: 15,
        stepKg: 1,
        note: 'Polia em placas/kg ou Peso Corp. no chão (3×15)',
        sets: makeSets(3, '', 15, '2')
      }
    ]
  },

  CONSOLIDATED: {
    id: 'CONSOLIDATED',
    code: 'FULL BODY',
    name: 'FULL BODY CONSOLIDADO',
    type: 'strength',
    goal: 'Modo Consolidação: funde os compostos principais de A, B e C para semanas apertadas',
    estMinutes: 48,
    warmup: {
      title: 'Mobilidade & Strong Base • Geral',
      done: false,
      expanded: false,
      items: ['Mobilidade torácica + quadril — 5 min', 'Ativação escapular + ponte glúteo — 2×10']
    },
    exercises: [
      {
        id: 'stiff_rdl',
        name: 'Stiff com Barra',
        selectedVariationIdx: 0,
        variations: ['Stiff com Barra', 'Levantamento Terra Romeno (RDL)', 'Stiff com Halteres'],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Posterior',
        compound: true,
        rest: "2'00\"",
        targetReps: 12,
        stepKg: 2.5,
        note: 'Composto Posterior • Ref.: 80 kg × 12',
        sets: makeSets(3, '', 12, '2')
      },
      {
        id: 'supino_inclinado_halteres',
        name: 'Supino Inclinado (Halteres)',
        selectedVariationIdx: 0,
        variations: ['Supino Inclinado (Halteres)', 'Supino Inclinado Barra Livre ou Smith', 'Supino Inclinado Articulado (Máquina)'],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Empurrar',
        compound: true,
        rest: "1'45\"",
        targetReps: 10,
        stepKg: 2,
        note: 'Composto Empurrar • Ref.: 30 kg × 10',
        sets: makeSets(3, '', 10, '2')
      },
      {
        id: 'leg_press_45',
        name: 'Leg Press 45°',
        selectedVariationIdx: 0,
        variations: ['Leg Press 45°', 'Agachamento Livre', 'Agachamento Búlgaro'],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Quadríceps',
        compound: true,
        rest: "2'00\"",
        targetReps: 10,
        stepKg: 5,
        note: 'Composto Quadríceps • Ref.: 170 kg × 10',
        sets: makeSets(3, '', 10, '2')
      },
      {
        id: 'puxada_alta_neutra',
        name: 'Puxada Alta Neutra (Triângulo)',
        selectedVariationIdx: 0,
        variations: ['Puxada Alta Neutra (Triângulo)', 'Puxada Frontal Aberta (pronada)', 'Barra Fixa (neutra ou pronada)'],
        unit: 'kg',
        warmupCount: 2,
        pattern: 'Puxar',
        compound: true,
        rest: "1'45\"",
        targetReps: 10,
        stepKg: 2,
        note: 'Composto Puxar • Ref.: 68 kg × 10',
        sets: makeSets(3, '', 10, '2')
      },
      {
        id: 'panturrilha_sentado',
        name: 'Panturrilha Sentado',
        selectedVariationIdx: 0,
        variations: ['Panturrilha Sentado', 'Panturrilha em Pé (Smith ou Leg Press)'],
        unit: 'kg',
        warmupCount: 0,
        pattern: 'Acessórios',
        compound: false,
        rest: "1'00\"",
        targetReps: 15,
        stepKg: 5,
        note: 'Finalização • Ref.: 110 kg',
        sets: makeSets(3, '', 15, '2')
      }
    ]
  },

  CROSSFIT: {
    id: 'CROSSFIT',
    code: 'CROSSFIT',
    name: 'CROSSFIT • FAIXA PARALELA',
    type: 'crossfit',
    goal: 'Dia aberto para consultar o Quadro da Semana (ou WOD transcrito por IA) e registrar o treino realizado',
    estMinutes: 60,
    exercises: []
  },

  LPO: {
    id: 'LPO',
    code: 'LPO',
    name: 'LPO • TÉCNICA & POTÊNCIA',
    type: 'lpo',
    goal: 'Dia aberto de LPO — consulte seus PRs com tabela de %, prints da semana e registre o treino realizado',
    estMinutes: 60,
    exercises: []
  },

  TRAVEL_HOTEL: {
    id: 'TRAVEL_HOTEL',
    code: 'VIAGEM • HOTEL',
    name: 'VIAGEM • ACADEMIA DE HOTEL',
    type: 'travel',
    goal: 'Manutenção de estímulo com halteres/cabos enquanto a Fila Flutuante fica congelada',
    estMinutes: 35,
    exercises: [
      { id: 'hotel_rdl', name: 'RDL com Halteres (Hotel)', unit: 'kg', warmupCount: 1, pattern: 'Posterior', compound: true, rest: "1'30\"", targetReps: 12, stepKg: 2, note: 'Controle excêntrico de 3s', sets: makeSets(3, '', 12, '2') },
      { id: 'hotel_supino', name: 'Supino Inclinado Halteres (Hotel)', unit: 'kg', warmupCount: 1, pattern: 'Empurrar', compound: true, rest: "1'30\"", targetReps: 12, stepKg: 2, note: 'Carga adaptada ao rack do hotel', sets: makeSets(3, '', 12, '2') },
      { id: 'hotel_remada', name: 'Remada Unilateral Halter / Cabo', unit: 'kg', warmupCount: 0, pattern: 'Puxar', compound: true, rest: "1'15\"", targetReps: 12, stepKg: 2, note: '12 reps cada lado', sets: makeSets(3, '', 12, '2') },
      { id: 'hotel_bulgaro', name: 'Agachamento Goblet / Búlgaro', unit: 'kg', warmupCount: 1, pattern: 'Quadríceps', compound: true, rest: "1'30\"", targetReps: 12, stepKg: 2, note: 'Estímulo de quadríceps sem carga axial', sets: makeSets(3, '', 12, '2') }
    ]
  },

  TRAVEL_BODYWEIGHT: {
    id: 'TRAVEL_BODYWEIGHT',
    code: 'VIAGEM • LIVRE',
    name: 'VIAGEM • SEM ACADEMIA',
    type: 'travel',
    goal: 'Calistenia controlada e mobilidade articular — Fila Flutuante e PRs congelados',
    estMinutes: 28,
    exercises: [
      { id: 'bw_flexao', name: 'Flexão de Braço Tempo 3-1-1', unit: 'bw', warmupCount: 0, pattern: 'Empurrar', compound: true, rest: "1'15\"", targetReps: 15, stepKg: 0, note: 'Descida 3s, pausa 1s', sets: makeSets(4, '', 15, '2') },
      { id: 'bw_afundo', name: 'Afundo / Búlgaro no Quarto', unit: 'bw', warmupCount: 0, pattern: 'Quadríceps', compound: true, rest: "1'15\"", targetReps: 12, stepKg: 0, note: '12 reps por perna', sets: makeSets(4, '', 12, '2') },
      { id: 'bw_ponte', name: 'Ponte Glúteo Unilateral', unit: 'bw', warmupCount: 0, pattern: 'Posterior', compound: false, rest: "1'00\"", targetReps: 15, stepKg: 0, note: 'Isometria 2s no topo', sets: makeSets(3, '', 15, '2') },
      { id: 'bw_core', name: 'Abdominal Infra + Mobilidade Torácica', unit: 'bw', warmupCount: 0, pattern: 'Core', compound: false, rest: "0'45\"", targetReps: 15, stepKg: 0, note: 'Respiração nasal + descompressão lombar', sets: makeSets(3, '', 15, '3') }
    ]
  },

  EXTRA_STRENGTH: {
    id: 'EXTRA_STRENGTH',
    code: 'EXTRA FORÇA',
    name: 'TREINO EXTRA • FORÇA',
    type: 'extra',
    goal: 'Exercícios de força adicionados manualmente neste dia (sem alterar a Fila Flutuante)',
    estMinutes: 35,
    exercises: []
  }
};

export const BUILTIN_DOCS = [
  {
    id: 'doc_guia_completo_app',
    name: '📖 Guia Completo do App & Novidades (v2.2.0)',
    category: 'Resumo do App',
    isBuiltIn: true,
    sizeLabel: 'Atualizado',
    addedAt: '2026-12-18',
    content: `HYBRID LAB • 4X — GUIA COMPLETO & REGRAS ATIVAS (v2.2.0)

========================================
1. ABA HOJE (SEU TREINO DO DIA)
========================================
• Trocar / Antecipar Treino (🔀 / ⏩):
  - Em dias de força: troque A/B/C e o app remaneja o substituído automaticamente na fila.
  - No Sábado ou Domingo: antecipe a musculação de segunda-feira para sábado (mantendo o LPO 09h como 2ª sessão!) escolhendo deixar segunda livre ou seguir a fila.
• Ações Rápidas: ⏭️ Adiar, 🔄 Consolidar (Full Body) e 🔄 Trocar dia do CrossFit. (Modo Rápido removido — use "⏭️ Não fiz" nos exercícios!)
• Régua de Calendário: arraste para ver 7 dias passados e 14 dias futuros (sincronizado com a data real).
• Strong Base / Mobilidade (caixa amarela): separada dia por dia (SEG a SEX) via IA, com botões ✓ (feito) e "Não fiz".
• Cartões de Exercício:
  - Toque para abrir/recolher; setas ↑ ↓ reordenam o exercício na hora.
  - Principal ▾: escolha a variação manualmente (cada variação guarda seu próprio peso separado; se ainda não tiver carga, começa em branco).
  - ⚖ Unidade & Placas: escolha kg, Peso Corporal ou Placas com peso configurável por academia (1,25 kg / 2,5 kg / 5 kg / 7 kg / 7,5 kg / 10 kg ou livre) — o app converte para kg reais nos gráficos!
  - Aquecimento Flexível: escolha 0 (Direto), 1 (Reconh. ~65%) ou 2 (Aq1 ~50% + Aq2 ~75%) + botão ↻ %.
  - ⏭️ Não fiz: pula o exercício sem entrar no gráfico nem no Radar e sem travar os 100%.
• ＋ Adicionar Exercício (Força): escolha entre exercícios já existentes na sua ficha ou digite um novo — o Padrão de Movimento é detectado automaticamente!
• Concluir Treino: check-out 100% manual (ou ⌚ Puxar Garmin), Prontidão, PSE e dores articulares. Após concluir, todos os ✓ e cargas ficam salvos e visíveis no dia!

========================================
2. OUTRAS ABAS & PAINEL LM (ÍCONE LM ⚙)
========================================
• Fila Flutuante: sequência ABC 5x (SEG–SEX), LPO Fixo (TER 17h + SÁB 09h com calculadora de 60%–95% do PR) e CrossFit paralelo (sem penalizar o Radar).
• Evolução:
  - Geral: gráfico multi-linhas colorido (Verde = Musculação, Âmbar = LPO, Roxo = CrossFit, Azul = Cardio).
  - Por Exercício: Musculação, LPO e CrossFit entram automaticamente, cada um na sua cor!
• Radar: teia articular (Lombar, Joelho D, Cotovelo D, Tríceps E, Ombro D) + volume semanal.
• Acervo:
  - Quadro da Semana (Prints): limpeza automática após 8 dias + ✨ Ler Prints com IA.
  - Diário de CrossFit: busca permanente + 📄 Gerar PDF estilo planilha.
  - Planilhas & PDFs: Strong Base com ✨ IA (lê SEG–SEX e guarda no banco de 6 meses).
• Painel LM (ícone LM ⚙ no topo):
  - Ciclo 8 Semanas (virada auto segunda-feira, voltar p/ Sem. 1 ou reiniciar).
  - ✈️ Modo Viagem (congela fila e PRs; >5 dias fora ativa Readaptação -10%).
  - Exportar / Restaurar Backup (.json) + Garmin/Intervals.icu + Chave IA Gemini (tudo salvo apenas no seu iPhone).

========================================
3. ÚLTIMAS VERSÕES
========================================
• v2.2.0: Exercícios existentes + Padrão automático em ＋ Força, ⏩ Antecipar Treino (Sáb/Dom), remoção do Modo Rápido e Gráfico de Evolução colorido por modalidade.
• v2.1.1: Hospedagem definitiva gratuita no GitHub Pages + README e este Guia no Acervo.
• v2.1.0: Peso por placa configurável, botão "Não fiz" nos exercícios e Strong Base, manutenção dos ✓ após concluir treino e botão "🔀 Trocar Treino".`
  },
  {
    id: 'doc_fila_flutuante',
    name: 'Protocolo Fila Flutuante ABC 5x & Readaptação.pdf',
    category: 'Protocolo Oficial',
    isBuiltIn: true,
    sizeLabel: 'Guia Interno',
    addedAt: '2026-12-16',
    content: `HYBRID LAB — PROTOCOLO v2.1 (ABC 5X/SEMANA)

1. FILA FLUTUANTE ABC (5X/SEMANA)
TREINO A (Costas/Bíceps/Trapézio) → TREINO B (Peito/Ombro/Tríceps) → TREINO C (Pernas Completo).
Você pode trocar a ordem do dia em "🔀 Trocar Treino" (o treino substituído vai automaticamente para o próximo dia da fila).

2. CROSSFIT + LEITOR IA (GEMINI)
Suba os prints semanais no Quadro da Semana (expiram em 8 dias) e use "✨ Ler Prints com IA" para transcrever cada WOD automaticamente no respectivo dia da semana!

3. LPO FIXO & GARMIN
LPO fixo nas Terças 17h e Sábados 09h com PRs + tabela de 60%–95%. Garmin via Intervals.icu separa tempo de Força e tempo de Cardio (Core/Mobilidade).`
  },
  {
    id: 'doc_progressao_rir',
    name: 'Manual de Força — RIR, Placas & Progressão.pdf',
    category: 'Manual de Força',
    isBuiltIn: true,
    sizeLabel: 'Guia Interno',
    addedAt: '2026-12-16',
    content: `MANUAL DE PROGRESSÃO — HYBRID LAB v2.1

• Unidades & Placas Configuráveis: alterne entre kg, Peso Corporal e Placas (escolha 1,25 kg, 2,5 kg, 5 kg, 7 kg, 7,5 kg, 10 kg ou valor livre conforme a academia — a Evolução sempre calcula o kg real).
• Aquecimento Flexível: escolha 0 (Direto p/ válidas), 1 (Reconhecimento) ou 2 (Aq1 ~50% + Aq2 ~75%) em cada exercício.
• Memória por Variação: ao trocar para uma variação que ainda não tem carga salva, ela inicia em branco até você alimentar seu peso real.
• Exercícios Pulados: use "⏭️ Não fiz" para não sujar seu histórico nem o volume semanal.`
  }
];

export function getRealTodayKey(date = new Date()) {
  const map = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
  return map[date.getDay()];
}

export function createFreshWeekPlan(seq = STRENGTH_SEQUENCE, startIdx = 0) {
  const len = seq.length;
  return {
    SEG: { primary: seq[startIdx % len], status: 'planned', note: 'Fila Flutuante • Manhã' },
    TER: { primary: seq[(startIdx + 1) % len], secondary: 'LPO', status: 'planned', secondaryStatus: 'planned', note: 'Musculação Manhã + LPO Fixo 17h' },
    QUA: { primary: seq[(startIdx + 2) % len], secondary: 'CROSSFIT', status: 'planned', secondaryStatus: 'planned', note: 'Musculação Manhã + CrossFit Paralelo' },
    QUI: { primary: seq[(startIdx + 3) % len], status: 'planned', note: 'Fila Flutuante • Manhã' },
    SEX: { primary: seq[(startIdx + 4) % len], status: 'planned', note: 'Fila Flutuante • Manhã' },
    SAB: { primary: 'LPO', status: 'planned', note: 'LPO Fixo 09h' },
    DOM: { primary: 'REST', status: 'planned', note: 'Recuperação / Cardio leve' }
  };
}

export function createDefaultLpoPrs() {
  return [
    { id: 'lpo_snatch', name: 'Snatch', prKg: 0 },
    { id: 'lpo_cj', name: 'Clean & Jerk', prKg: 0 },
    { id: 'lpo_clean', name: 'Clean', prKg: 0 },
    { id: 'lpo_jerk', name: 'Jerk', prKg: 0 },
    { id: 'lpo_front_squat', name: 'Front Squat', prKg: 0 }
  ];
}

export function createDefaultExerciseCatalog() {
  const catalog = {};
  STRENGTH_SEQUENCE.forEach((tplKey) => {
    const tpl = WORKOUT_TEMPLATES[tplKey];
    if (!tpl) return;
    tpl.exercises.forEach((ex) => {
      if (!catalog[ex.id]) {
        catalog[ex.id] = { name: ex.name, category: 'strength' };
      }
    });
  });
  createDefaultLpoPrs().forEach((p) => {
    catalog[p.id] = { name: p.name, category: 'lpo' };
  });
  return catalog;
}

export function createEmptyExerciseHistory() {
  const hist = {};
  Object.keys(createDefaultExerciseCatalog()).forEach((id) => {
    hist[id] = [];
  });
  return hist;
}

export function toLocalISO(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getMondayISO(date = new Date()) {
  const jsDay = date.getDay();
  const diff = jsDay === 0 ? -6 : 1 - jsDay;
  const mon = new Date(date.getFullYear(), date.getMonth(), date.getDate() + diff);
  return toLocalISO(mon);
}

export function createInitialState() {
  const now = new Date();
  const todayISO = toLocalISO(now);

  return {
    version: 13,
    athlete: {
      initials: 'LM',
      name: 'Leandro',
      cycle: 1,
      week: 1,
      totalWeeks: 8,
      sleepText: '7h25',
      sleepHours: 7.42
    },
    activeTab: 'hoje',
    previousTab: 'hoje',
    selectedDayKey: todayISO,
    todayDayKey: todayISO,
    selectedSlot: 'primary',

    queue: {
      nextStrengthIndex: 0,
      completedStrengthThisWeek: [],
      crossfitDay: 'QUA',
      crossfitDoneThisWeek: false,
      lpoDays: ['TER', 'SAB'],
      lpoSchedule: { TER: '17h', SAB: '09h' },
      lpoDoneDays: [],
      postponedDay: null,
      quickMode: false,
      consolidateMode: false,
      readaptationActive: false,
      weekPlan: createFreshWeekPlan(STRENGTH_SEQUENCE, 0),
      datePlans: {}
    },

    travelMode: {
      active: false,
      style: 'hotel',
      startedAt: null,
      simulatedDaysAway: 0
    },

    activeDrafts: {},

    // Independent load, unit & warmup preference memory keyed by `${exerciseId}__v${variationIdx}`
    variationMemory: {},

    // Transcribed WODs from weekly prints via Gemini AI (consultation board, keyed by dateISO)
    weeklyBoxBoard: {},

    // Strong Base 6-month mobility archive (populated when reading Strong Base PDFs)
    strongBaseActive: null,
    strongBaseArchive: [],

    dailyCardios: {},
    dailyCrossfits: {},
    dailyLpos: {},
    lpoPrs: createDefaultLpoPrs(),
    selectedLpoPrId: 'lpo_snatch',

    crossfitArchive: [],
    lpoArchive: [],
    crossfitSearchQuery: '',
    cardioReference: {
      type: 'Esteira',
      distanceKm: '2,0',
      durationStr: "13'56\""
    },

    templates: structuredClone(WORKOUT_TEMPLATES),
    exerciseHistory: createEmptyExerciseHistory(),
    exerciseCatalog: createDefaultExerciseCatalog(),
    sessionLogs: [],

    backup: {
      lastBackupAt: null,
      cloudEmail: '',
      cloudReady: false
    },

    integrations: {
      intervalsAthleteId: '',
      intervalsApiKey: '',
      geminiApiKey: '',
      garminViaIntervals: false,
      lastSyncAt: null,
      lastSyncStatus: 'Aguardando configuração',
      lastActivityMinutes: 55,
      lastStrengthMinutes: null,
      lastCardioMinutes: null,
      recentActivities: []
    },

    selectedEvolutionExercise: 'stiff_rdl',
    evolutionViewMode: 'geral',
    lastUpdatedDate: todayISO,
    lastWeekMondayISO: getMondayISO(now),
    weekSnapshots: {}
  };
}
