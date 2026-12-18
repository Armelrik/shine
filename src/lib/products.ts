export type Product = {
  id: string;
  name: string;
  category: string;
  size: string;
  description?: string;
  brand?: string;
  color?: string;
  price: number;
  condition: string;
  image: string;
  tag?: string;
};

export const products: Product[] = [
  {
    id: "blazer-sable",
    name: "Le blazer Sable",
    category: "Vestes",
    size: "M",
    description: "Un blazer structuré facile à porter, avec une coupe intemporelle qui accompagne vos journées comme vos soirées.",
    brand: "Atelier",
    color: "Sable",
    price: 12500,
    condition: "Excellent état",
    image: "photo-1591047139829-d91aecb6caea",
    tag: "Coup de cœur",
  },
  {
    id: "sac-caramel",
    name: "Le sac Caramel",
    category: "Accessoires",
    size: "Unique",
    description: "Un sac élégant au format pratique, prêt à apporter une touche chaleureuse à vos tenues.",
    color: "Caramel",
    price: 9000,
    condition: "Très bon état",
    image: "photo-1548036328-c9fa89d128fa",
    tag: "Pièce unique",
  },
  {
    id: "robe-lumiere",
    name: "La robe Lumière",
    category: "Robes",
    size: "S",
    description: "Une silhouette fluide et féminine, choisie pour sa jolie coupe et son tombé léger.",
    color: "Rose poudré",
    price: 15000,
    condition: "Excellent état",
    image: "photo-1515372039744-b8f02a3ae446",
  },
  {
    id: "chemise-nuage",
    name: "La chemise Nuage",
    category: "Hauts",
    size: "L",
    price: 7500,
    condition: "Comme neuf",
    image: "photo-1598554747436-c9293d6a588f",
    tag: "La sélection de Rabi",
  },
  {
    id: "maille-douce",
    name: "La maille Douce",
    category: "Hauts",
    size: "M",
    price: 8500,
    condition: "Très bon état",
    image: "photo-1434389677669-e08b4cac3105",
  },
  {
    id: "veste-atelier",
    name: "La veste Atelier",
    category: "Vestes",
    size: "S",
    price: 14000,
    condition: "Excellent état",
    image: "photo-1548126032-079a0fb0099d",
  },
];

export const money = (amount: number) => `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;

export const photo = (id: string, width = 800) => {
  const local = [
    ...products.map((product) => product.image),
    "photo-1483985988355-763728e1935b",
    "photo-1445205170230-053b83016050",
  ];
  if (local.includes(id)) return `/images/${id}.jpg`;
  if (id.startsWith("https://")) return id;
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
};
