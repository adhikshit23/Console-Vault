export const categories = [
  "Games",
  "Consoles",
  "Accessories",
  "PC Components",
  "Laptops",
  "Mobiles",
  "Tablets",
  "Headphones & Audio",
  "Smartwatches",
  "TVs & Monitors",
  "Cameras",
  "Other Electronics",
];

export const references = [
  {
    name: "PlayStation 5 Controller",
    category: "Accessories",
    brand: "Sony",
    price: 5990,
  },
  {
    name: "PlayStation 5 Slim",
    category: "Consoles",
    brand: "Sony",
    price: 49990,
  },
  {
    name: "Xbox Series S",
    category: "Consoles",
    brand: "Microsoft",
    price: 34990,
  },
  {
    name: "Nintendo Switch OLED",
    category: "Consoles",
    brand: "Nintendo",
    price: 31990,
  },
  {
    name: "iPhone 15 128GB",
    category: "Mobiles",
    brand: "Apple",
    price: 59900,
  },
  {
    name: "Samsung Galaxy S24",
    category: "Mobiles",
    brand: "Samsung",
    price: 54999,
  },
  {
    name: "OnePlus Nord CE 4",
    category: "Mobiles",
    brand: "OnePlus",
    price: 24999,
  },
  {
    name: "HP Pavilion Laptop",
    category: "Laptops",
    brand: "HP",
    price: 65000,
  },
  {
    name: "MacBook Air M2",
    category: "Laptops",
    brand: "Apple",
    price: 89900,
  },
  {
    name: "Sony WH-1000XM5",
    category: "Headphones & Audio",
    brand: "Sony",
    price: 29990,
  },
  {
    name: "Apple AirPods Pro",
    category: "Headphones & Audio",
    brand: "Apple",
    price: 24900,
  },
  {
    name: "Samsung 43-inch Smart TV",
    category: "TVs & Monitors",
    brand: "Samsung",
    price: 32999,
  },
  {
    name: "LG 27-inch Monitor",
    category: "TVs & Monitors",
    brand: "LG",
    price: 15999,
  },
  {
    name: "Logitech G502 Mouse",
    category: "Accessories",
    brand: "Logitech",
    price: 7995,
  },
  {
    name: "Canon EOS 1500D",
    category: "Cameras",
    brand: "Canon",
    price: 39995,
  },
];

export const samples = [
  {
    id: "demo-1",
    name: "PlayStation 5 Console",
    category: "Consoles",
    condition: "Good",
    price: 32000,
    image: "/products/976.webp",
    description: "Pre-owned console in good working condition.",
    status: "Demo Listing",
    demo: true,
  },
  {
    id: "demo-2",
    name: "Gaming Controller",
    category: "Accessories",
    condition: "Like New",
    price: 2500,
    image: "/products/1086.webp",
    description: "Controller in excellent condition.",
    status: "Demo Listing",
    demo: true,
  },
];

const categoryBasePrices = {
  Games: 2500,
  Consoles: 30000,
  Accessories: 2000,
  "PC Components": 8000,
  Laptops: 40000,
};

const conditionMultipliers = {
  New: 1,
  "Like New": 0.85,
  Good: 0.7,
  Fair: 0.5,
};

export function getSuggestedPrice(category, condition) {
  const basePrice = categoryBasePrices[category] ?? 2000;
  const multiplier = conditionMultipliers[condition] ?? 0.7;

  return Math.round((basePrice * multiplier) / 100) * 100;
}
