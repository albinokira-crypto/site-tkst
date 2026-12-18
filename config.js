/**
 * Configuracao ativa do Site TKST.
 * Preencha as 4 chaves abaixo (Supabase + Cloudinary) antes de publicar na Vercel ou Cloudflare Pages.
 * Depois de conectar o Supabase, tudo em DOJO_INFO tambem pode ser editado pelo Painel do Mestre (/admin).
 */

export const CONFIG = {
  // 1. Supabase (Project Settings -> API)
  SUPABASE_URL: "https://iqigfocjlcnppfibtvat.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_XUqZCZOC_Cgy-6Lf0uRuGA_ztDLuEWi",

  // 2. Cloudinary (Settings -> Upload -> Upload presets -> Signing Mode: Unsigned)
  CLOUDINARY_CLOUD_NAME: "s6mc4gow",
  CLOUDINARY_UPLOAD_PRESET: "grmvdyv5",

  // Pasta opcional dentro do Cloudinary para manter suas midias organizadas
  CLOUDINARY_FOLDER: "tkst-dojo",

  // 3. Valores iniciais (tambem editaveis em tempo real pela aba "Personalizar Site" no /admin)
  DOJO_INFO: {
    logoUrl: "./assets/images/logo-tkst.png",
    heroImagemUrl: "./assets/images/hero-dojo.jpg",
    eventosBgUrl: "",
    fotosBgUrl: "",
    videosBgUrl: "",
    patrocinadorBgUrl: "",
    contatoBgUrl: "",
    tabBgConfig: {
      inicio: { fit: "cover", pos: "center center", opacity: 45 },
      eventos: { fit: "cover", pos: "center center", opacity: 32 },
      fotos: { fit: "cover", pos: "center center", opacity: 32 },
      videos: { fit: "cover", pos: "center center", opacity: 32 },
      patrocinador: { fit: "cover", pos: "center center", opacity: 32 },
      contato: { fit: "cover", pos: "center center", opacity: 32 }
    },
    nomeCurto: "TKST",
    nomeCompleto: "Tradicional Karatê-Dô Shotokan Tsuyoi",
    subtitulo: "Filiado à LBLA",
    cnpj: "48.028.952/0001-40",
    senseiResponsavel: "Sensei Diego de Brito Albino",
    heroEyebrow: "Tradição Shotokan · Excelência no Tatame",
    heroTitulo: "Tradicional Karatê-Dô Shotokan Tsuyoi",
    fraseKarate: "Karate ni sente nashi: no Karatê não existe primeiro ataque. Formação técnica, disciplina e caráter para atletas, famílias e parceiros.",
    heroCtaTexto: "Fale Conosco no WhatsApp",
    sobreTitulo: "Tradição, Disciplina e Credibilidade",
    sobreTexto: "A Associação Tradicional Karatê-Dô Shotokan Tsuyoi (TKST) atua na formação técnica e humana de crianças, jovens e adultos, representando o Karatê Shotokan com seriedade em exames, seminários e competições oficiais.",
    eventosTitulo: "Calendário de Eventos",
    eventosSubtitulo: "Exames de graduação, seminários técnicos e campeonatos oficiais do Dojo TKST.",
    fotosTitulo: "Galeria de Fotos",
    fotosSubtitulo: "Registros dos treinos, exames de faixa e conquistas da equipe TKST.",
    videosTitulo: "Galeria de Vídeos",
    videosSubtitulo: "Execuções de Kata, Kihon, Kumite e momentos especiais carregados sob demanda.",
    patrocinadorTitulo: "Área do Patrocinador",
    patrocinadorSubtitulo: "Parcerias institucionais, incentivo ao esporte e visibilidade junto aos eventos e atletas da TKST.",
    patrocinadorSubabas: [
      {
        id: "sub-porque",
        nome: "Por que Patrocinar",
        titulo: "Impacto Social, Disciplina e Credibilidade",
        exibirConteudo: true,
        conteudo: "A Associação Tradicional Karatê-Dô Shotokan Tsuyoi (TKST) mantém três núcleos ativos de treinamento, formando crianças, jovens e adultos com foco em disciplina, respeito, saúde e alto rendimento.\n\nAo associar sua marca à TKST (CNPJ 48.028.952/0001-40, filiada à LBLA), sua empresa apoia diretamente a formação de novos atletas, a participação em campeonatos oficiais e a realização de exames de graduação abertos à comunidade.",
        imagemUrl: "./assets/images/dojo-training.jpg",
        ctaTexto: "Conversar sobre Parceria",
        ctaUrl: "",
        logos: [],
        necessidades: [],
        alunos: []
      },
      {
        id: "sub-cotas",
        nome: "Cotas e Benefícios",
        titulo: "Formas de Apoio e Visibilidade",
        exibirConteudo: true,
        conteudo: "Oferecemos formatos flexíveis de patrocínio e apoio institucional para empresas e parceiros locais:\n\n- Exposição da marca em banners durante exames de faixa, seminários e eventos do calendário oficial.\n- Presença institucional neste portal oficial, nas galerias e divulgações digitais do Dojo.\n- Apoio direto a atletas de competição, kits de viagem, tatames e uniformes oficiais.",
        imagemUrl: "",
        ctaTexto: "Solicitar Proposta no WhatsApp",
        ctaUrl: "",
        logos: [],
        necessidades: [],
        alunos: []
      },
      {
        id: "sub-parceiros",
        nome: "Patrocinadores",
        titulo: "Empresas que acreditam no nosso tatame",
        exibirConteudo: true,
        conteudo: "",
        imagemUrl: "",
        ctaTexto: "",
        ctaUrl: "",
        logos: [],
        necessidades: [],
        alunos: []
      },
      {
        id: "sub-necessidades",
        nome: "Do que precisamos",
        titulo: "Itens e Apoios Necessários para o Dojo",
        exibirConteudo: true,
        conteudo: "Abaixo listamos materiais, equipamentos e apoios pontuais que fortalecem diretamente nossos treinos e a participação dos atletas em campeonatos.\n\nEscolha qualquer item da lista e clique em \"Ajude com este Item\" para falar conosco no WhatsApp.",
        imagemUrl: "",
        ctaTexto: "",
        ctaUrl: "",
        logos: [],
        necessidades: [],
        alunos: []
      },
      {
        id: "sub-adote",
        nome: "Adote um Aluno",
        titulo: "Adote um Aluno do Nosso Dojo",
        exibirConteudo: true,
        conteudo: "Conheça atletas da TKST que buscam apoio para uniformes, exames de graduação, equipamentos ou competições.\n\nEscolha um aluno e clique para apoiar diretamente pelo WhatsApp.",
        imagemUrl: "",
        ctaTexto: "",
        ctaUrl: "",
        logos: [],
        necessidades: [],
        alunos: []
      }
    ],
    contatoTitulo: "Unidades, Horários e Contato",
    contatoSubtitulo: "Venha conhecer nossos núcleos de treinamento ou conversar sobre parcerias e patrocínios.",
    whatsappNumero: "5521972114672",
    whatsappMensagem: "Oss! Gostaria de falar com a equipe do Dojo TKST.",
    facebookUrl: "https://facebook.com/",
    instagramUrl: "https://instagram.com/",
    matriculaUrl: "https://dojobook-five.vercel.app/matricula",
    unidades: [
      {
        nome: "QG TKST (Capela)",
        professor: "Sensei Diego de Brito Albino",
        endereco: "",
        telefone: ""
      },
      {
        nome: "Rio do Ouro",
        professor: "Sensei Diego de Brito Albino",
        endereco: "",
        telefone: ""
      },
      {
        nome: "Santo Aleixo",
        professor: "Sensei Drielle Do Nascimento Correa",
        endereco: "",
        telefone: ""
      }
    ],
    horarios: [
      {
        unidade: "QG TKST (Capela)",
        linhas: [
          "Seg e Qua: 18h00 às 19h30 (Branca a Laranja)",
          "Seg e Qua: 19h30 às 21h00 (Verde a Preta)",
          "Sábados: 09h00 às 11h00 (Marrom e Preta)"
        ]
      },
      {
        unidade: "Rio do Ouro",
        linhas: [
          "Ter e Qui: 18h30 às 20h00"
        ]
      },
      {
        unidade: "Santo Aleixo",
        linhas: [
          "Seg e Sex: 08h30 às 10h00 e 15h00 às 17h00",
          "Quarta: 09h00 às 10h00 e 15h00 às 17h00"
        ]
      }
    ]
  }
};
