/**
 * Textos de la página /nosotros, tomados de la presentación institucional de El Diván.
 * Se editan aquí sin tocar los componentes.
 *
 * Nota de marca: el sitio no usa las palabras «psicología» ni «filosofía» (regla de la dueña).
 * Por eso tres frases de la presentación se ajustaron mínimamente; están marcadas con «Ajuste».
 */

export type TitledText = { title: string; text: string };

export type NosotrosContent = {
  seo: { title: string; description: string };
  about: { eyebrow: string; title: string; paragraphs: string[] };
  mission: { title: string; items: string[] };
  vision: { title: string; text: string; quote: string };
  values: { title: string; items: TitledText[] };
  physicalBook: { title: string; intro: string; items: TitledText[] };
  community: { title: string; paragraphs: string[] };
  publishers: { title: string; intro: string; names: string[]; closing: string };
  team: {
    title: string;
    members: { name: string; role: string; bio: string; photo?: { src: string; alt: string; width: number; height: number } }[];
  };
  cta: { text: string; label: string; href: string };
};

export const nosotros: NosotrosContent = {
  seo: {
    title: "Nosotros",
    description:
      "Somos una librería especializada en psicoanálisis y humanidades. Conoce nuestra misión, visión, valores y las editoriales con las que trabajamos.",
  },
  about: {
    eyebrow: "Nosotros",
    title: "Sobre nosotros",
    paragraphs: [
      // Ajuste: la presentación dice «psicoanálisis, psicología y humanidades».
      "Somos una librería especializada en psicoanálisis y humanidades.",
      "Nos dedicamos a acercar obras de editoriales reconocidas y autores destacados en el campo del pensamiento psicoanalítico.",
      "Creemos que la lectura es una puerta para descubrir nuevas perspectivas sobre la mente, el cuerpo y la sociedad.",
    ],
  },
  mission: {
    title: "Misión",
    items: [
      "Difundir el pensamiento psicoanalítico como herramienta de comprensión del ser humano.",
      "Facilitar el acceso a textos especializados, tanto clásicos como contemporáneos.",
      "Promover la formación y actualización constante de estudiantes, profesionales y personas interesadas en la salud mental.",
    ],
  },
  vision: {
    title: "Visión",
    text: "Ser un referente en la difusión y acceso a la literatura psicoanalítica en México, fortaleciendo el interés y el conocimiento en esta disciplina.",
    quote:
      "Más que vender libros, buscamos crear un puente entre el lector y la teoría, entre la palabra escrita y el pensamiento vivo. Queremos ser un punto de encuentro para quienes estudian, practican o simplemente sienten curiosidad por el psicoanálisis.",
  },
  values: {
    title: "Nuestros valores",
    items: [
      { title: "Compromiso", text: "Brindar materiales confiables y de calidad." },
      { title: "Pasión por el conocimiento", text: "Fomentar la lectura y el aprendizaje constante." },
      { title: "Cuidado del detalle", text: "Valoramos cada aspecto de nuestra labor, desde la selección de títulos hasta la experiencia del cliente." },
      { title: "Respaldo a los autores", text: "Promovemos y apoyamos a autores que enriquecen la literatura psicoanalítica." },
      { title: "Transparencia", text: "Actuamos con honestidad y claridad en todas nuestras operaciones." },
      { title: "Preservación cultural", text: "Fomentamos prácticas responsables y promovemos la adquisición de libros físicos como legado cultural." },
    ],
  },
  physicalBook: {
    // Ajuste: la presentación dice «Nuestra filosofía: El valor de un libro físico».
    title: "Lo que creemos: el valor de un libro físico",
    intro: "Creemos firmemente que un libro es más que papel y tinta:",
    items: [
      { title: "Es un vínculo emocional", text: "Conexión más profunda y personal con el autor y su conocimiento, con una experiencia sensorial que no se encuentra en lo digital." },
      { title: "Es una herramienta de estudio confiable", text: "Permite tomar notas, subrayar ideas y volver a ellas fácilmente." },
      { title: "Tiene permanencia", text: "A diferencia de los recursos digitales, no depende de dispositivos electrónicos para su lectura." },
      { title: "Crea una colección de valor y legado", text: "Una biblioteca personal refleja compromiso con tu profesión y puede heredarse a futuras generaciones." },
      { title: "Comparte tradiciones", text: "Leer y regalar libros físicos transmite saberes y mantiene vivas las tradiciones culturales." },
      { title: "Promueve una lectura sin límites", text: "Funciona en cualquier lugar y momento, sin cargadores ni conexión." },
    ],
  },
  community: {
    title: "Nuestro compromiso con la comunidad psicoanalítica mexicana",
    paragraphs: [
      "En El Diván, más allá de ser una tienda en línea, tenemos un compromiso genuino con la promoción y reconocimiento de autores psicoanalistas mexicanos, a quienes consideramos verdaderos «Valores Mexicanos». Creemos que sus obras son fundamentales para enriquecer y fortalecer la práctica psicoanalítica en nuestro país y más allá.",
      "Por eso, impulsamos activamente la difusión de sus escritos, brindándoles un espacio donde sus voces y conocimientos puedan llegar a más profesionales, estudiantes y público interesado. Con esta labor, buscamos apoyar el desarrollo cultural y científico de la comunidad psicoanalítica nacional, contribuyendo a que el legado y las ideas de nuestros autores trasciendan y se valoren en su justa medida.",
    ],
  },
  publishers: {
    title: "Alianzas editoriales",
    intro:
      "Contamos con una cuidada selección de títulos provenientes de las editoriales más reconocidas en el ámbito psicoanalítico y literario. Trabajamos en colaboración con casas editoriales como:",
    names: ["Letra Viva", "Amorrortu", "Asociación Psicoanalítica Argentina", "Grama", "Paradiso", "Gedisa", "Herder", "Siglo XXI", "Ediciones Biebel", "Lugar Editorial"],
    closing:
      "Entre otras. Estas alianzas nos permiten ofrecer a nuestros clientes un catálogo diverso y de calidad, que abarca desde obras clásicas hasta las más actuales, apoyando siempre la difusión del conocimiento y la cultura psicoanalítica.",
  },
  team: {
    title: "El equipo",
    members: [
      {
        name: "Agustín Zafra",
        role: "Fundador y Director",
        // Ajuste: la presentación dice «Psicólogo y psicoanalista con amplia formación».
        bio: "Psicoanalista con amplia formación, motor detrás de El Diván, mundo psicoanalítico. Su visión es ofrecer un espacio especializado que impulse la difusión de obras clave para estudiantes y profesionales del psicoanálisis, defendiendo el valor único del libro físico como medio de conexión y goce intelectual. Además de su práctica clínica, dirige y coordina la selección editorial y las alianzas con autores y editoriales, asegurando la calidad y relevancia del catálogo. Asimismo, busca apoyar a los autores a través de participaciones en eventos, presentaciones de libros y la creación de nuevos vínculos con editoriales, fortaleciendo así la comunidad psicoanalítica.",
        // TODO(foto): guarda el retrato en public/nosotros/agustin-zafra.jpg y descomenta esta línea
        // (ajusta width/height a las medidas reales del archivo). Mientras tanto se muestra un monograma.
        // photo: { src: "/nosotros/agustin-zafra.jpg", alt: "Retrato de Agustín Zafra, fundador de El Diván", width: 800, height: 1000 },
      },
    ],
  },
  cta: { text: "Conoce los títulos que hemos seleccionado para ti.", label: "Explorar el catálogo", href: "/catalogo" },
};
