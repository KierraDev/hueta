export const countries = {
  RU: { name: 'Россия', flag: '🇷🇺', code: 'RUS', region: ['77','99','197','777','50','23','96'], format: 'L DDD LL' },
  KZ: { name: 'Казахстан', flag: '🇰🇿', code: 'KZ', region: ['01','02','05','10','17'], format: 'DDD LLL' },
  BY: { name: 'Беларусь', flag: '🇧🇾', code: 'BY', region: ['1','2','3','4','5','6','7'], format: 'DDDD LL' },
  AM: { name: 'Армения', flag: '🇦🇲', code: 'AM', region: [], format: 'DD LL DDD' },
  GE: { name: 'Грузия', flag: '🇬🇪', code: 'GE', region: [], format: 'LL DDD LL' },
  KG: { name: 'Кыргызстан', flag: '🇰🇬', code: 'KG', region: ['01','02','04','06','08'], format: 'DDD LLL' },
  UZ: { name: 'Узбекистан', flag: '🇺🇿', code: 'UZ', region: ['01','10','30','50','80'], format: 'L DDD LL' },
  AZ: { name: 'Азербайджан', flag: '🇦🇿', code: 'AZ', region: ['10','77','90','99'], format: 'LL DDD' },
  DE: { name: 'Германия', flag: '🇩🇪', code: 'D', region: ['B','M','HH','K'], format: 'LL DDDD' },
  FR: { name: 'Франция', flag: '🇫🇷', code: 'F', region: [], format: 'LL DDD LL' },
  IT: { name: 'Италия', flag: '🇮🇹', code: 'I', region: [], format: 'LL DDD LL' },
  PL: { name: 'Польша', flag: '🇵🇱', code: 'PL', region: ['WA','KR','PO'], format: 'DDDDD' },
  GB: { name: 'Великобритания', flag: '🇬🇧', code: 'UK', region: [], format: 'LL DD LLL' },
  US: { name: 'США', flag: '🇺🇸', code: 'USA', region: [], format: 'D LLL DDD' },
  AE: { name: 'ОАЭ · Абу-Даби', flag: '🇦🇪', code: 'U.A.E A.D', region: ['1','2','5','7'], format: 'DDDDD' }
};

export const rarities = [
  { title: 'Ржавый', color: '#b98b6f', value: 100, chance: 3200 },
  { title: 'Обычный', color: '#c4c6c1', value: 300, chance: 4400 },
  { title: 'Редкий', color: '#62a9ff', value: 950, chance: 1700 },
  { title: 'Эпический', color: '#bd8bff', value: 3200, chance: 560 },
  { title: 'Легендарный', color: '#ffcb52', value: 9500, chance: 125 },
  { title: 'Мифический', color: '#ff707b', value: 30000, chance: 15 },
];
export const boosters = [
  { key: 'luck', title: 'Удача', description: '+5 п.п. к шансу редкого номера или выше', effect: 5, price: 3500, stars: 19 },
  { key: 'sale', title: 'Наценка', description: '+12% к выкупу номера игрой', effect: 12, price: 2400, stars: 15 },
  { key: 'speed', title: 'Скорость', description: '+25% к скорости прокрутки', effect: 25, price: 2000, stars: 12 },
];
export const packs = [
  { key: 'rub10', title: '10 000 ₽', amount: 10000, stars: 49 },
  { key: 'rub30', title: '30 000 ₽', amount: 30000, stars: 129 },
  { key: 'rub80', title: '80 000 ₽', amount: 80000, stars: 299 },
];
export const frames = [
  { key: 'steel', title: 'Сталь', color: '#747877', price: 0 },
  { key: 'green', title: 'Неон', color: '#7eed9a', price: 1800 },
  { key: 'blue', title: 'Кобальт', color: '#70b4ff', price: 3200 },
  { key: 'gold', title: 'Золото', color: '#f5cb5c', price: 6500 },
  { key: 'carbon', title: 'Карбон', color: '#b8c2ce', stars: 79 },
  { key: 'iridium', title: 'Иридий', color: '#ffa17f', stars: 149 },
];
export function rarityWeights(luck) {
  const shift = Math.min(3500, Math.max(0, luck * 100));
  const changes = [-Math.floor(shift / 2), -Math.ceil(shift / 2), Math.floor(shift * .7),
    Math.floor(shift * .25), Math.floor(shift * .045), 0];
  changes[5] = -changes.reduce((total, change) => total + change, 0);
  return rarities.map((rarity, tier) => rarity.chance + changes[tier]);
}
export const marketCatalog = [
  { key: 'street-505', stock: 20, limit: 2, price: 1600, plate: { country: 'RU', serial: 'М 505 КТ', region: '96', tier: 2 } },
  { key: 'night-888', stock: 8, limit: 1, price: 5400, plate: { country: 'RU', serial: 'А 888 МР', region: '77', tier: 3 } },
  { key: 'club-111', stock: 3, limit: 1, price: 15000, plate: { country: 'RU', serial: 'К 111 КК', region: '197', tier: 4 } },
];
export const boostDurationMs = 15 * 60 * 1000;
export const termsVersion = '2026-12-02';
export const spinPrice = 500;
const buybackRates = [75, 65, 35, 22, 15, 10];
export const buybackPrice = (plate, sale) => Math.floor(plate.value * buybackRates[plate.tier] * (100 + sale) / 10000);
export const money = n => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
export const garageBonus = plate => Math.min(5, Math.max(0, plate.tier));
export const bonuses = (player, plates, ends = {}, now = Date.now()) => {
  const garage = plates.filter(p => player.garage.includes(p.id)).reduce((sum, p) => sum + garageBonus(p), 0);
  const stats = Object.fromEntries(boosters.map(({ key, effect }) =>
    [key, (player.boosts[key] ?? 0) + (ends[key] > now ? effect : 0)]));
  return { luck: stats.luck + garage, speed: stats.speed + garage, sale: stats.sale };
};
