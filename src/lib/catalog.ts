import type { CategoryId, LocalizedName, Unit } from './types';

export type CategoryDef = {
  id: CategoryId;
  emoji: string;
  colors: [string, string];
  /** Extra search words in many languages and scripts, including romanised forms. */
  keywords: string[];
};

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'grocery',
    emoji: '🛒',
    colors: ['#FF9A44', '#FC6076'],
    keywords: ['grocery', 'kirana', 'kirana store', 'किराना', 'राशन', 'କିରାଣା', 'ମୁଦି', 'মুদি', 'மளிகை', 'కిరాణా', 'supermarket', 'ultramarinos', 'épicerie', 'بقالة', '杂货', 'rice', 'dal', 'atta'],
  },
  {
    id: 'vegetables',
    emoji: '🥬',
    colors: ['#56AB2F', '#A8E063'],
    keywords: ['vegetable', 'vegetables', 'veggies', 'sabzi', 'sabji', 'सब्ज़ी', 'सब्जी', 'ପରିବା', 'pariba', 'সবজি', 'காய்கறி', 'కూరగాయలు', 'verduras', 'légumes', 'خضروات', '蔬菜'],
  },
  {
    id: 'fruits',
    emoji: '🍎',
    colors: ['#F7971E', '#FFD200'],
    keywords: ['fruit', 'fruits', 'phal', 'फल', 'ଫଳ', 'ଫଳମୂଳ', 'phala', 'ফল', 'பழம்', 'పండ్లు', 'frutas', 'fruits', 'فواكه', '水果'],
  },
  {
    id: 'fish',
    emoji: '🐟',
    colors: ['#00B4DB', '#0083B0'],
    keywords: ['fish', 'seafood', 'machli', 'machhli', 'मछली', 'ମାଛ', 'macha', 'machha', 'মাছ', 'maach', 'மீன்', 'meen', 'చేప', 'chepa', 'pescado', 'pescadería', 'poisson', 'سمك', '鱼', 'prawn', 'jhinga', 'ଚିଙ୍ଗୁଡ଼ି', 'chingudi'],
  },
  {
    id: 'meat',
    emoji: '🍗',
    colors: ['#CB356B', '#BD3F32'],
    keywords: ['meat', 'chicken', 'mutton', 'egg', 'मांस', 'चिकन', 'ମାଂସ', 'mansa', 'ଚିକେନ', 'মাংস', 'இறைச்சி', 'మాంసం', 'carne', 'viande', 'لحم', '肉'],
  },
  {
    id: 'dairy',
    emoji: '🥛',
    colors: ['#4facfe', '#00f2fe'],
    keywords: ['dairy', 'milk', 'curd', 'paneer', 'doodh', 'दूध', 'दही', 'ଦୁଧ', 'dudha', 'ଦହି', 'dahi', 'দুধ', 'பால்', 'పాలు', 'leche', 'lait', 'حليب', '牛奶'],
  },
  {
    id: 'tea',
    emoji: '☕',
    colors: ['#8E5B3C', '#D39E6A'],
    keywords: ['tea', 'chai', 'chaha', 'coffee', 'tea stall', 'चाय', 'ଚା', 'cha', 'চা', 'டீ', 'தேநீர்', 'టీ', 'té', 'café', 'thé', 'شاي', '茶', 'snacks', 'samosa'],
  },
  {
    id: 'bakery',
    emoji: '🥐',
    colors: ['#F2994A', '#F2C94C'],
    keywords: ['bakery', 'bread', 'cake', 'biscuit', 'बेकरी', 'ब्रेड', 'ବେକେରି', 'ପାଉଁରୁଟି', 'pauruti', 'বেকারি', 'பேக்கரி', 'బేకరీ', 'panadería', 'pan', 'boulangerie', 'pain', 'مخبز', '面包'],
  },
  {
    id: 'sweets',
    emoji: '🍬',
    colors: ['#EC008C', '#FC6767'],
    keywords: ['sweets', 'mithai', 'मिठाई', 'ମିଠା', 'mitha', 'rasagola', 'ରସଗୋଲା', 'মিষ্টি', 'இனிப்பு', 'స్వీట్లు', 'dulces', 'confiserie', 'حلويات', '甜品', 'chhena poda'],
  },
  {
    id: 'pharmacy',
    emoji: '💊',
    colors: ['#11998E', '#38EF7D'],
    keywords: ['pharmacy', 'medical', 'medicine', 'chemist', 'दवा', 'दवाई', 'ଔଷଧ', 'aushadha', 'ମେଡିକାଲ', 'ওষুধ', 'மருந்து', 'మందులు', 'farmacia', 'pharmacie', 'صيدلية', '药'],
  },
  {
    id: 'general',
    emoji: '🏪',
    colors: ['#757F9A', '#D7DDE8'],
    keywords: ['general', 'store', 'shop', 'dukan', 'दुकान', 'ଦୋକାନ', 'dokana', 'দোকান', 'கடை', 'దుకాణం', 'tienda', 'magasin', 'متجر', '商店'],
  },
];

export function categoryDef(id: CategoryId): CategoryDef {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export type DictItem = {
  key: string;
  emoji: string;
  category: CategoryId;
  unit: Unit;
  unitQty: number;
  price: number;
  names: LocalizedName;
  /** Romanised / colloquial spellings. */
  aliases?: string[];
  /** English Wikipedia article whose lead (Wikimedia Commons) photo is used for the catalogue image. */
  wiki?: string;
  shelfDays?: number;
};

/** Built-in multilingual dictionary so a product typed in one language is found in all. */
export const DICTIONARY: DictItem[] = [
  { key: 'rice', wiki: 'Rice', emoji: '🍚', category: 'grocery', unit: 'kg', unitQty: 1, price: 52, names: { en: 'Rice', hi: 'चावल', or: 'ଚାଉଳ', bn: 'চাল', ta: 'அரிசி', te: 'బియ్యం', es: 'Arroz', fr: 'Riz', ar: 'أرز', zh: '大米' }, aliases: ['chawal', 'chaula', 'chal'] },
  { key: 'dal', wiki: 'Dal', emoji: '🫘', category: 'grocery', unit: 'kg', unitQty: 1, price: 140, names: { en: 'Toor dal', hi: 'अरहर दाल', or: 'ହରଡ଼ ଡାଲି', bn: 'অড়হর ডাল', ta: 'துவரம் பருப்பு', te: 'కంది పప్పు', es: 'Lentejas', fr: 'Lentilles', ar: 'عدس', zh: '扁豆' }, aliases: ['dal', 'dali', 'harada dali', 'arhar'] },
  { key: 'atta', wiki: 'Atta flour', emoji: '🌾', category: 'grocery', unit: 'kg', unitQty: 5, price: 260, names: { en: 'Wheat flour', hi: 'आटा', or: 'ଅଟା', bn: 'আটা', ta: 'கோதுமை மாவு', te: 'గోధుమ పిండి', es: 'Harina de trigo', fr: 'Farine de blé', ar: 'دقيق القمح', zh: '面粉' }, aliases: ['atta', 'ata'] },
  { key: 'sugar', wiki: 'Sugar', emoji: '🧂', category: 'grocery', unit: 'kg', unitQty: 1, price: 46, names: { en: 'Sugar', hi: 'चीनी', or: 'ଚିନି', bn: 'চিনি', ta: 'சர்க்கரை', te: 'చక్కెర', es: 'Azúcar', fr: 'Sucre', ar: 'سكر', zh: '糖' }, aliases: ['chini', 'cheeni'] },
  { key: 'salt', wiki: 'Salt', emoji: '🧂', category: 'grocery', unit: 'kg', unitQty: 1, price: 28, names: { en: 'Salt', hi: 'नमक', or: 'ଲୁଣ', bn: 'লবণ', ta: 'உப்பு', te: 'ఉప్పు', es: 'Sal', fr: 'Sel', ar: 'ملح', zh: '盐' }, aliases: ['namak', 'luna'] },
  { key: 'oil', wiki: 'Cooking oil', emoji: '🫗', category: 'grocery', unit: 'l', unitQty: 1, price: 165, names: { en: 'Mustard oil', hi: 'सरसों का तेल', or: 'ସୋରିଷ ତେଲ', bn: 'সরষের তেল', ta: 'கடுகு எண்ணெய்', te: 'ఆవ నూనె', es: 'Aceite de mostaza', fr: 'Huile de moutarde', ar: 'زيت الخردل', zh: '芥末油' }, aliases: ['tel', 'teal', 'sorisa tela'] },
  { key: 'potato', wiki: 'Potato', emoji: '🥔', category: 'vegetables', unit: 'kg', unitQty: 1, price: 30, names: { en: 'Potato', hi: 'आलू', or: 'ଆଳୁ', bn: 'আলু', ta: 'உருளைக்கிழங்கு', te: 'బంగాళాదుంప', es: 'Patata', fr: 'Pomme de terre', ar: 'بطاطس', zh: '土豆' }, aliases: ['aloo', 'alu'], shelfDays: 14 },
  { key: 'onion', wiki: 'Onion', emoji: '🧅', category: 'vegetables', unit: 'kg', unitQty: 1, price: 40, names: { en: 'Onion', hi: 'प्याज़', or: 'ପିଆଜ', bn: 'পেঁয়াজ', ta: 'வெங்காயம்', te: 'ఉల్లిపాయ', es: 'Cebolla', fr: 'Oignon', ar: 'بصل', zh: '洋葱' }, aliases: ['pyaz', 'piaja', 'kanda'], shelfDays: 14 },
  { key: 'tomato', wiki: 'Tomato', emoji: '🍅', category: 'vegetables', unit: 'kg', unitQty: 1, price: 36, names: { en: 'Tomato', hi: 'टमाटर', or: 'ଟମାଟୋ', bn: 'টমেটো', ta: 'தக்காளி', te: 'టమాటా', es: 'Tomate', fr: 'Tomate', ar: 'طماطم', zh: '番茄' }, aliases: ['tamatar', 'bilati baigana'], shelfDays: 5 },
  { key: 'brinjal', wiki: 'Eggplant', emoji: '🍆', category: 'vegetables', unit: 'g', unitQty: 500, price: 25, names: { en: 'Brinjal', hi: 'बैंगन', or: 'ବାଇଗଣ', bn: 'বেগুন', ta: 'கத்தரிக்காய்', te: 'వంకాయ', es: 'Berenjena', fr: 'Aubergine', ar: 'باذنجان', zh: '茄子' }, aliases: ['baingan', 'baigana', 'eggplant'], shelfDays: 4 },
  { key: 'spinach', wiki: 'Spinach', emoji: '🥬', category: 'vegetables', unit: 'pack', unitQty: 1, price: 15, names: { en: 'Spinach', hi: 'पालक', or: 'ପାଳଙ୍ଗ ଶାଗ', bn: 'পালং শাক', ta: 'கீரை', te: 'పాలకూర', es: 'Espinaca', fr: 'Épinards', ar: 'سبانخ', zh: '菠菜' }, aliases: ['palak', 'saga', 'palanga'], shelfDays: 2 },
  { key: 'banana', wiki: 'Banana', emoji: '🍌', category: 'fruits', unit: 'dozen', unitQty: 1, price: 60, names: { en: 'Banana', hi: 'केला', or: 'କଦଳୀ', bn: 'কলা', ta: 'வாழைப்பழம்', te: 'అరటి', es: 'Plátano', fr: 'Banane', ar: 'موز', zh: '香蕉' }, aliases: ['kela', 'kadali'], shelfDays: 4 },
  { key: 'apple', wiki: 'Apple', emoji: '🍎', category: 'fruits', unit: 'kg', unitQty: 1, price: 180, names: { en: 'Apple', hi: 'सेब', or: 'ସେଓ', bn: 'আপেল', ta: 'ஆப்பிள்', te: 'ఆపిల్', es: 'Manzana', fr: 'Pomme', ar: 'تفاح', zh: '苹果' }, aliases: ['seb', 'seo'], shelfDays: 10 },
  { key: 'mango', wiki: 'Mango', emoji: '🥭', category: 'fruits', unit: 'kg', unitQty: 1, price: 120, names: { en: 'Mango', hi: 'आम', or: 'ଆମ୍ବ', bn: 'আম', ta: 'மாம்பழம்', te: 'మామిడి', es: 'Mango', fr: 'Mangue', ar: 'مانجو', zh: '芒果' }, aliases: ['aam', 'amba'], shelfDays: 5 },
  { key: 'rohu', wiki: 'Rohu', emoji: '🐟', category: 'fish', unit: 'kg', unitQty: 1, price: 260, names: { en: 'Rohu fish', hi: 'रोहू मछली', or: 'ରୋହି ମାଛ', bn: 'রুই মাছ', ta: 'ரோகு மீன்', te: 'రోహు చేప', es: 'Pescado rohu', fr: 'Poisson rohu', ar: 'سمك روهو', zh: '南亚野鲮' }, aliases: ['rohi', 'rui', 'rohu', 'fish'], shelfDays: 1 },
  { key: 'hilsa', wiki: 'Ilish', emoji: '🐠', category: 'fish', unit: 'kg', unitQty: 1, price: 1200, names: { en: 'Hilsa', hi: 'हिल्सा', or: 'ଇଲିଶି ମାଛ', bn: 'ইলিশ মাছ', ta: 'உல்லம் மீன்', te: 'పులస చేప', es: 'Sábalo hilsa', fr: 'Alose hilsa', ar: 'سمك هلسا', zh: '鲥鱼' }, aliases: ['ilish', 'ilishi'], shelfDays: 1 },
  { key: 'prawn', wiki: 'Prawn', emoji: '🦐', category: 'fish', unit: 'g', unitQty: 500, price: 300, names: { en: 'Prawns', hi: 'झींगा', or: 'ଚିଙ୍ଗୁଡ଼ି', bn: 'চিংড়ি', ta: 'இறால்', te: 'రొయ్యలు', es: 'Gambas', fr: 'Crevettes', ar: 'روبيان', zh: '虾' }, aliases: ['jhinga', 'chingudi', 'shrimp'], shelfDays: 1 },
  { key: 'chicken', wiki: 'Chicken as food', emoji: '🍗', category: 'meat', unit: 'kg', unitQty: 1, price: 240, names: { en: 'Chicken', hi: 'चिकन', or: 'ଚିକେନ', bn: 'মুরগি', ta: 'கோழி', te: 'కోడి మాంసం', es: 'Pollo', fr: 'Poulet', ar: 'دجاج', zh: '鸡肉' }, aliases: ['murga', 'murgi', 'kukuda'], shelfDays: 1 },
  { key: 'mutton', wiki: 'Lamb and mutton', emoji: '🥩', category: 'meat', unit: 'kg', unitQty: 1, price: 750, names: { en: 'Mutton', hi: 'मटन', or: 'ମଟନ', bn: 'খাসির মাংস', ta: 'ஆட்டிறைச்சி', te: 'మటన్', es: 'Cordero', fr: 'Mouton', ar: 'لحم ضأن', zh: '羊肉' }, aliases: ['khasi', 'goat'], shelfDays: 1 },
  { key: 'egg', wiki: 'Egg as food', emoji: '🥚', category: 'meat', unit: 'dozen', unitQty: 1, price: 84, names: { en: 'Eggs', hi: 'अंडा', or: 'ଅଣ୍ଡା', bn: 'ডিম', ta: 'முட்டை', te: 'గుడ్లు', es: 'Huevos', fr: 'Œufs', ar: 'بيض', zh: '鸡蛋' }, aliases: ['anda', 'handa', 'dim'], shelfDays: 10 },
  { key: 'milk', wiki: 'Milk', emoji: '🥛', category: 'dairy', unit: 'ml', unitQty: 500, price: 28, names: { en: 'Milk', hi: 'दूध', or: 'କ୍ଷୀର', bn: 'দুধ', ta: 'பால்', te: 'పాలు', es: 'Leche', fr: 'Lait', ar: 'حليب', zh: '牛奶' }, aliases: ['doodh', 'dudh', 'khira', 'dudha'], shelfDays: 2 },
  { key: 'curd', wiki: 'Dahi (curd)', emoji: '🥣', category: 'dairy', unit: 'g', unitQty: 400, price: 40, names: { en: 'Curd', hi: 'दही', or: 'ଦହି', bn: 'দই', ta: 'தயிர்', te: 'పెరుగు', es: 'Yogur', fr: 'Yaourt', ar: 'لبن زبادي', zh: '酸奶' }, aliases: ['dahi', 'doi', 'yogurt'], shelfDays: 3 },
  { key: 'paneer', wiki: 'Paneer', emoji: '🧀', category: 'dairy', unit: 'g', unitQty: 200, price: 90, names: { en: 'Paneer', hi: 'पनीर', or: 'ଛେନା', bn: 'ছানা', ta: 'பனீர்', te: 'పనీర్', es: 'Queso fresco', fr: 'Fromage frais', ar: 'جبن', zh: '奶酪' }, aliases: ['chhena', 'chena', 'cottage cheese'], shelfDays: 3 },
  { key: 'tea', wiki: 'Masala chai', emoji: '☕', category: 'tea', unit: 'pc', unitQty: 1, price: 10, names: { en: 'Tea (cup)', hi: 'चाय', or: 'ଚା', bn: 'চা', ta: 'டீ', te: 'టీ', es: 'Té', fr: 'Thé', ar: 'شاي', zh: '茶' }, aliases: ['chai', 'cha', 'chaha'] },
  { key: 'coffee', wiki: 'Coffee', emoji: '☕', category: 'tea', unit: 'pc', unitQty: 1, price: 20, names: { en: 'Coffee', hi: 'कॉफ़ी', or: 'କଫି', bn: 'কফি', ta: 'காபி', te: 'కాఫీ', es: 'Café', fr: 'Café', ar: 'قهوة', zh: '咖啡' }, aliases: ['kapi', 'kaapi'] },
  { key: 'tealeaf', wiki: 'Black tea', emoji: '🍃', category: 'grocery', unit: 'g', unitQty: 250, price: 130, names: { en: 'Tea leaves', hi: 'चाय पत्ती', or: 'ଚା ପତ୍ର', bn: 'চা পাতা', ta: 'டீ தூள்', te: 'టీ పొడి', es: 'Hojas de té', fr: 'Feuilles de thé', ar: 'أوراق الشاي', zh: '茶叶' }, aliases: ['chai patti', 'cha patra'] },
  { key: 'samosa', wiki: 'Samosa', emoji: '🥟', category: 'tea', unit: 'pc', unitQty: 1, price: 12, names: { en: 'Samosa', hi: 'समोसा', or: 'ସିଙ୍ଗଡ଼ା', bn: 'সিঙাড়া', ta: 'சமோசா', te: 'సమోసా', es: 'Samosa', fr: 'Samoussa', ar: 'سمبوسة', zh: '咖喱角' }, aliases: ['singada', 'singara'] },
  { key: 'bread', wiki: 'White bread', emoji: '🍞', category: 'bakery', unit: 'pack', unitQty: 1, price: 45, names: { en: 'Bread', hi: 'ब्रेड', or: 'ପାଉଁରୁଟି', bn: 'পাউরুটি', ta: 'ரொட்டி', te: 'బ్రెడ్', es: 'Pan', fr: 'Pain', ar: 'خبز', zh: '面包' }, aliases: ['pauruti', 'pav'], shelfDays: 4 },
  { key: 'biscuit', wiki: 'Biscuit', emoji: '🍪', category: 'bakery', unit: 'pack', unitQty: 1, price: 30, names: { en: 'Biscuits', hi: 'बिस्कुट', or: 'ବିସ୍କୁଟ', bn: 'বিস্কুট', ta: 'பிஸ்கட்', te: 'బిస్కెట్లు', es: 'Galletas', fr: 'Biscuits', ar: 'بسكويت', zh: '饼干' }, aliases: ['biskut', 'cookies'], shelfDays: 90 },
  { key: 'cake', wiki: 'Cake', emoji: '🎂', category: 'bakery', unit: 'g', unitQty: 500, price: 350, names: { en: 'Cake', hi: 'केक', or: 'କେକ୍', bn: 'কেক', ta: 'கேக்', te: 'కేక్', es: 'Pastel', fr: 'Gâteau', ar: 'كعكة', zh: '蛋糕' }, shelfDays: 3 },
  { key: 'rasagola', wiki: 'Rasgulla', emoji: '🍡', category: 'sweets', unit: 'pc', unitQty: 1, price: 15, names: { en: 'Rasagola', hi: 'रसगुल्ला', or: 'ରସଗୋଲା', bn: 'রসগোল্লা', ta: 'ரசகுல்லா', te: 'రసగుల్లా', es: 'Rasgulla', fr: 'Rasgulla', ar: 'رسغلا', zh: '奶球甜点' }, aliases: ['rasgulla', 'rasogolla', 'rosogolla'], shelfDays: 3 },
  { key: 'chhenapoda', wiki: 'Chhena poda', emoji: '🍰', category: 'sweets', unit: 'g', unitQty: 250, price: 110, names: { en: 'Chhena poda', hi: 'छेना पोड़ा', or: 'ଛେନାପୋଡ଼', bn: 'ছানা পোড়া', ta: 'சேனா போடா', te: 'ఛెనా పోడా', es: 'Chhena poda', fr: 'Chhena poda', ar: 'تشينا بودا', zh: '烤奶酪甜点' }, aliases: ['chenapoda'], shelfDays: 3 },
  { key: 'laddu', wiki: 'Laddu', emoji: '🟠', category: 'sweets', unit: 'g', unitQty: 500, price: 220, names: { en: 'Laddu', hi: 'लड्डू', or: 'ଲଡୁ', bn: 'লাড্ডু', ta: 'லட்டு', te: 'లడ్డూ', es: 'Laddu', fr: 'Laddu', ar: 'لادو', zh: '拉杜球' }, aliases: ['ladoo', 'ladu'], shelfDays: 7 },
  { key: 'paracetamol', wiki: 'Tablet (pharmacy)', emoji: '💊', category: 'pharmacy', unit: 'pack', unitQty: 1, price: 30, names: { en: 'Paracetamol 500mg', hi: 'पैरासिटामोल', or: 'ପାରାସିଟାମଲ', bn: 'প্যারাসিটামল', ta: 'பாராசிட்டமால்', te: 'పారాసిటమాల్', es: 'Paracetamol', fr: 'Paracétamol', ar: 'باراسيتامول', zh: '扑热息痛' }, aliases: ['fever', 'bukhar', 'jwara'], shelfDays: 540 },
  { key: 'bandage', wiki: 'Adhesive bandage', emoji: '🩹', category: 'pharmacy', unit: 'pack', unitQty: 1, price: 40, names: { en: 'Bandage', hi: 'पट्टी', or: 'ପଟି', bn: 'ব্যান্ডেজ', ta: 'கட்டு', te: 'కట్టు', es: 'Venda', fr: 'Pansement', ar: 'ضمادة', zh: '绷带' }, aliases: ['patti', 'band aid'] },
  { key: 'soap', wiki: 'Soap', emoji: '🧼', category: 'general', unit: 'pc', unitQty: 1, price: 35, names: { en: 'Soap', hi: 'साबुन', or: 'ସାବୁନ', bn: 'সাবান', ta: 'சோப்பு', te: 'సబ్బు', es: 'Jabón', fr: 'Savon', ar: 'صابون', zh: '肥皂' }, aliases: ['sabun', 'sabuna'] },
  { key: 'toothpaste', wiki: 'Toothpaste', emoji: '🪥', category: 'general', unit: 'pc', unitQty: 1, price: 95, names: { en: 'Toothpaste', hi: 'टूथपेस्ट', or: 'ଟୁଥପେଷ୍ଟ', bn: 'টুথপেস্ট', ta: 'பற்பசை', te: 'టూత్‌పేస్ట్', es: 'Pasta de dientes', fr: 'Dentifrice', ar: 'معجون أسنان', zh: '牙膏' }, aliases: ['manjan'] },
  { key: 'catla', wiki: 'Catla', emoji: '🐟', category: 'fish', unit: 'kg', unitQty: 1, price: 280, names: { en: 'Catla fish', hi: 'कतला मछली', or: 'ଭାକୁର ମାଛ', bn: 'কাতলা মাছ', ta: 'கட்லா மீன்', te: 'బొచ్చె చేప', es: 'Pescado catla', fr: 'Poisson catla', ar: 'سمك كاتلا', zh: '卡特拉鱼' }, aliases: ['katla', 'bhakura', 'bhakur'], shelfDays: 1 },
  { key: 'pomfret', wiki: 'Pampus argenteus', emoji: '🐟', category: 'fish', unit: 'kg', unitQty: 1, price: 650, names: { en: 'Pomfret', hi: 'पॉम्फ्रेट', or: 'ଚାନ୍ଦି ମାଛ', bn: 'পমফ্রেট মাছ', ta: 'வவ்வால் மீன்', te: 'చందువా చేప', es: 'Palometa', fr: 'Castagnole', ar: 'سمك الزبيدي', zh: '鲳鱼' }, aliases: ['chandi', 'paplet', 'pomphret'], shelfDays: 1 },
  { key: 'crab', wiki: 'Scylla serrata', emoji: '🦀', category: 'fish', unit: 'kg', unitQty: 1, price: 500, names: { en: 'Mud crab', hi: 'केकड़ा', or: 'କଙ୍କଡ଼ା', bn: 'কাঁকড়া', ta: 'நண்டு', te: 'పీత', es: 'Cangrejo', fr: 'Crabe', ar: 'سلطعون', zh: '螃蟹' }, aliases: ['kekda', 'kankada', 'crab'], shelfDays: 1 },
  { key: 'cauliflower', wiki: 'Cauliflower', emoji: '🥦', category: 'vegetables', unit: 'pc', unitQty: 1, price: 40, names: { en: 'Cauliflower', hi: 'फूलगोभी', or: 'ଫୁଲକୋବି', bn: 'ফুলকপি', ta: 'காலிஃபிளவர்', te: 'కాలీఫ్లవర్', es: 'Coliflor', fr: 'Chou-fleur', ar: 'قرنبيط', zh: '花椰菜' }, aliases: ['gobi', 'phulkobi', 'fulkobi'], shelfDays: 5 },
  { key: 'cabbage', wiki: 'Red cabbage', emoji: '🥬', category: 'vegetables', unit: 'pc', unitQty: 1, price: 30, names: { en: 'Cabbage', hi: 'पत्ता गोभी', or: 'ବନ୍ଧାକୋବି', bn: 'বাঁধাকপি', ta: 'முட்டைக்கோஸ்', te: 'క్యాబేజీ', es: 'Repollo', fr: 'Chou', ar: 'ملفوف', zh: '卷心菜' }, aliases: ['patta gobi', 'bandhakobi'], shelfDays: 7 },
  { key: 'okra', wiki: 'Okra', emoji: '🫛', category: 'vegetables', unit: 'g', unitQty: 500, price: 30, names: { en: 'Lady finger', hi: 'भिंडी', or: 'ଭେଣ୍ଡି', bn: 'ঢেঁড়স', ta: 'வெண்டைக்காய்', te: 'బెండకాయ', es: 'Okra', fr: 'Gombo', ar: 'بامية', zh: '秋葵' }, aliases: ['bhindi', 'bhendi', 'okra'], shelfDays: 3 },
  { key: 'chilli', wiki: 'Chili pepper', emoji: '🌶️', category: 'vegetables', unit: 'g', unitQty: 250, price: 20, names: { en: 'Green chilli', hi: 'हरी मिर्च', or: 'କଞ୍ଚା ଲଙ୍କା', bn: 'কাঁচা লঙ্কা', ta: 'பச்சை மிளகாய்', te: 'పచ్చి మిరపకాయ', es: 'Chile verde', fr: 'Piment vert', ar: 'فلفل أخضر', zh: '青辣椒' }, aliases: ['mirchi', 'lanka', 'kancha lanka'], shelfDays: 5 },
  { key: 'carrot', wiki: 'Carrot', emoji: '🥕', category: 'vegetables', unit: 'g', unitQty: 500, price: 30, names: { en: 'Carrot', hi: 'गाजर', or: 'ଗାଜର', bn: 'গাজর', ta: 'கேரட்', te: 'క్యారెట్', es: 'Zanahoria', fr: 'Carotte', ar: 'جزر', zh: '胡萝卜' }, aliases: ['gajar'], shelfDays: 10 },
  { key: 'garlic', wiki: 'Garlic', emoji: '🧄', category: 'vegetables', unit: 'g', unitQty: 250, price: 60, names: { en: 'Garlic', hi: 'लहसुन', or: 'ରସୁଣ', bn: 'রসুন', ta: 'பூண்டு', te: 'వెల్లుల్లి', es: 'Ajo', fr: 'Ail', ar: 'ثوم', zh: '大蒜' }, aliases: ['lahsun', 'rasuna'], shelfDays: 30 },
  { key: 'ginger', wiki: 'Ginger', emoji: '🫚', category: 'vegetables', unit: 'g', unitQty: 250, price: 40, names: { en: 'Ginger', hi: 'अदरक', or: 'ଅଦା', bn: 'আদা', ta: 'இஞ்சி', te: 'అల్లం', es: 'Jengibre', fr: 'Gingembre', ar: 'زنجبيل', zh: '姜' }, aliases: ['adrak', 'ada'], shelfDays: 20 },
  { key: 'orange', wiki: 'Orange (fruit)', emoji: '🍊', category: 'fruits', unit: 'kg', unitQty: 1, price: 90, names: { en: 'Orange', hi: 'संतरा', or: 'କମଳା', bn: 'কমলা', ta: 'ஆரஞ்சு', te: 'నారింజ', es: 'Naranja', fr: 'Orange', ar: 'برتقال', zh: '橙子' }, aliases: ['santra', 'kamala'], shelfDays: 10 },
  { key: 'grapes', wiki: 'Grape', emoji: '🍇', category: 'fruits', unit: 'g', unitQty: 500, price: 70, names: { en: 'Grapes', hi: 'अंगूर', or: 'ଅଙ୍ଗୁର', bn: 'আঙুর', ta: 'திராட்சை', te: 'ద్రాక్ష', es: 'Uvas', fr: 'Raisins', ar: 'عنب', zh: '葡萄' }, aliases: ['angoor', 'angur'], shelfDays: 5 },
  { key: 'papaya', wiki: 'Papaya', emoji: '🥭', category: 'fruits', unit: 'kg', unitQty: 1, price: 50, names: { en: 'Papaya', hi: 'पपीता', or: 'ଅମୃତଭଣ୍ଡା', bn: 'পেঁপে', ta: 'பப்பாளி', te: 'బొప్పాయి', es: 'Papaya', fr: 'Papaye', ar: 'بابايا', zh: '木瓜' }, aliases: ['papita', 'amruta bhanda'], shelfDays: 4 },
  { key: 'watermelon', wiki: 'Watermelon', emoji: '🍉', category: 'fruits', unit: 'kg', unitQty: 1, price: 25, names: { en: 'Watermelon', hi: 'तरबूज़', or: 'ତରଭୁଜ', bn: 'তরমুজ', ta: 'தர்பூசணி', te: 'పుచ్చకాయ', es: 'Sandía', fr: 'Pastèque', ar: 'بطيخ', zh: '西瓜' }, aliases: ['tarbooj', 'tarbuja'], shelfDays: 7 },
  { key: 'coconut', wiki: 'Coconut water', emoji: '🥥', category: 'fruits', unit: 'pc', unitQty: 1, price: 35, names: { en: 'Coconut', hi: 'नारियल', or: 'ନଡ଼ିଆ', bn: 'নারকেল', ta: 'தேங்காய்', te: 'కొబ్బరి', es: 'Coco', fr: 'Noix de coco', ar: 'جوز الهند', zh: '椰子' }, aliases: ['nariyal', 'nadia'], shelfDays: 20 },
  { key: 'ghee', wiki: 'Ghee', emoji: '🧈', category: 'dairy', unit: 'ml', unitQty: 500, price: 320, names: { en: 'Ghee', hi: 'घी', or: 'ଘିଅ', bn: 'ঘি', ta: 'நெய்', te: 'నెయ్యి', es: 'Ghee', fr: 'Ghee', ar: 'سمن', zh: '酥油' }, aliases: ['ghiu', 'ghi'], shelfDays: 180 },
  { key: 'butter', wiki: 'Butter', emoji: '🧈', category: 'dairy', unit: 'g', unitQty: 100, price: 58, names: { en: 'Butter', hi: 'मक्खन', or: 'ଲହୁଣୀ', bn: 'মাখন', ta: 'வெண்ணெய்', te: 'వెన్న', es: 'Mantequilla', fr: 'Beurre', ar: 'زبدة', zh: '黄油' }, aliases: ['makhan', 'lahuni'], shelfDays: 60 },
  { key: 'poha', wiki: 'Flattened rice', emoji: '🍚', category: 'grocery', unit: 'g', unitQty: 500, price: 45, names: { en: 'Flattened rice (Poha)', hi: 'पोहा', or: 'ଚୁଡ଼ା', bn: 'চিঁড়ে', ta: 'அவல்', te: 'అటుకులు', es: 'Arroz aplanado', fr: 'Riz aplati', ar: 'أرز مفلطح', zh: '米片' }, aliases: ['poha', 'chuda', 'chida'], shelfDays: 120 },
  { key: 'moong', wiki: 'Mung bean', emoji: '🫘', category: 'grocery', unit: 'kg', unitQty: 1, price: 120, names: { en: 'Moong dal', hi: 'मूंग दाल', or: 'ମୁଗ ଡାଲି', bn: 'মুগ ডাল', ta: 'பாசிப் பருப்பு', te: 'పెసర పప్పు', es: 'Frijol mungo', fr: 'Haricot mungo', ar: 'فاصوليا مونج', zh: '绿豆' }, aliases: ['mung', 'muga dali'], shelfDays: 270 },
];

export function dictItem(key?: string): DictItem | undefined {
  return key ? DICTIONARY.find((d) => d.key === key) : undefined;
}
