export type LifeStage =
  | "Prenatal y perinatal"
  | "Bebés y primera infancia"
  | "Infancia"
  | "Adolescencia"
  | "Clínica con adultos"
  | "Pareja y familia"
  | "Envejecimiento y vejez";

export type ClinicalTopic =
  | "Autismo y psicosis infantil"
  | "Psicosis"
  | "Neurosis"
  | "Personalidad, narcisismo y estados límite"
  | "Trauma"
  | "Adicciones y toxicomanías"
  | "Trastornos de la alimentación"
  | "Cuerpo y psicosomática"
  | "Sexualidad y género"
  | "Duelo y pérdida"
  | "Suicidio y autolesiones"
  | "TDAH y problemáticas escolares"
  | "Pareja y familia";

export type TheoreticalOrientation =
  | "Freud y tradición freudiana"
  | "Melanie Klein y postkleinianos"
  | "Bion y desarrollos bionianos"
  | "Winnicott"
  | "Lacan y orientación lacaniana"
  | "Meltzer"
  | "Psicoanálisis contemporáneo"
  | "Psicoanálisis vincular"
  | "Psicoanálisis francés";

export type Book = {
  id: string;
  slug: string;

  title: string;
  author: string;
  publisher: string;

  description: string;

  price: number;
  year: number;

  /** Ficha técnica opcional. */
  pages?: number;
  isbn?: string;
  language?: string;

  available: boolean;
  stock: number;
  isNew: boolean;
  /** Hasta cuándo se muestra como novedad (se pone sola al marcarla; ver lib/novelty.ts). */
  newUntil?: string;
  /** Fecha de alta en la tienda. */
  createdAt?: string;
  featured?: boolean;
  /** Categoría «Autores mexicanos» (la muestra la página /valores-mexicanos). Se marca en el editor o con la columna autor_mexicano del CSV. */
  mexicanAuthor?: boolean;
  /** Enlace original de la portada importada por CSV (evita volver a descargarla al repetir la importación). */
  coverSource?: string;
  coverImage?: string;
  productImages?: string[];

  /** Peso y medidas del libro (opcionales). Si faltan, el envío usa valores estimados por libro. */
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  /** Grosor (lomo) en cm. */
  heightCm?: number;

  /** ID del producto de catálogo de Mercado Libre (…/p/MLM…) del que salió el libro en la importación masiva.
   *  No es una publicación propia: no sincroniza nada. Las portadas importadas se llaman /libros/<este id>.webp. */
  mlProductId?: string;
  /** «Bajo pedido»: se puede comprar aunque no haya existencias; el pedido no descuenta ni devuelve stock.
   *  No depende del número de existencias: mientras esté activo, el libro se vende bajo pedido. */
  onDemand?: boolean;
  /** Avisos de la importación masiva (scripts/import-catalog.mjs): datos por confirmar o completar. */
  importNotes?: string[];
  /** ID de la publicación en Mercado Libre (MLM…). Cuando existe, el stock se sincroniza. */
  mlItemId?: string;
  /** Último stock/precio que sabemos que tiene Mercado Libre. Lo usa la sincronización para detectar diferencias. */
  mlSynced?: { stock: number; price?: number; at: string };
  /** true = la publicación sigue vinculada pero sus existencias son independientes (no se sincronizan en ningún sentido). */
  mlNoSync?: boolean;
  /** Último precio visto en la publicación de Mercado Libre (solo lectura; ML no se modifica desde aquí). */
  mlPrice?: number;
  /** Regla de precio de este libro: ausente = general, null = manual, número = % menos que ML. Ver lib/ml-pricing.ts. */
  mlDiscountPct?: number | null;

  /** Calificación de las reseñas aprobadas. Se calcula al leer (getStorefrontBooks); nunca se guarda en el libro. */
  rating?: { average: number; count: number };

  lifeStages: LifeStage[];
  clinicalTopics: ClinicalTopic[];
  theoreticalOrientations: TheoreticalOrientation[];
};
