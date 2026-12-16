/**
 * Modelo de configuracao do Site TKST.
 * Copie/edite o arquivo `config.js` na raiz do projeto com suas chaves reais.
 */

export const CONFIG = {
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_ANON_KEY: "SUA_CHAVE_ANON_PUBLICA_DO_SUPABASE",
  CLOUDINARY_CLOUD_NAME: "SEU_CLOUD_NAME_CLOUDINARY",
  CLOUDINARY_UPLOAD_PRESET: "SEU_UPLOAD_PRESET_UNSIGNED",
  CLOUDINARY_FOLDER: "tkst-dojo",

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
        conteudo: "A Associação Tradicional Karatê-Dô Shotokan Tsuyoi (TKST) mantém três núcleos ativos de treinamento, formando crianças, jovens e adultos com foco em disciplina, respeito, saúde e alto rendimento.",
        imagemUrl: "./assets/images/dojo-training.jpg",
        ctaTexto: "Conversar sobre Parceria",
        ctaUrl: ""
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
      { nome: "QG TKST (Capela)", professor: "Sensei Diego de Brito Albino", endereco: "" },
      { nome: "Rio do Ouro", professor: "Sensei Diego de Brito Albino", endereco: "" },
      { nome: "Santo Aleixo", professor: "Sensei Drielle Do Nascimento Correa", endereco: "" }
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
      { unidade: "Rio do Ouro", linhas: ["Ter e Qui: 18h30 às 20h00"] },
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
